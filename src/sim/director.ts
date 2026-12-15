/**
 * 길목 연출가 (방장): 무리를 짜서 내보내고, 목표(섬멸·버티기·울음 끊기·사냥·우두머리)의 진행을 잰다.
 * 목표를 이루면 남은 닭은 달아나 사라지고, 떨어진 것은 전부 밤손님에게 날아온 뒤 hooks.cleared 가 불린다.
 */
import { P } from '@/render/palette';
import { Biomes, Enemies } from './registry';
import { DT } from './types';
import type { CombatSpec, EnemyTier, SpawnEntry } from './types';
import type { Flock, SimEnemy } from './internal';
import { blockedAt, bossStart } from './arena';
import { dispatch } from './build';
import { hurtPlayer, vanishEnemy } from './damage';
import { announceSpawn, crowerCap, endCrow, spawnEnemy } from './enemies';
import { addRandomAffixes, joinFlock, newFlock } from './flocks';
import { collectAllNow, pullAllPickups } from './pickups';
import { clearEnemyShots } from './projectiles';
import { clearEnemyZones } from './zones';
import { spawnBoss } from './boss';
import { hasFlag } from './mods';
import { affixHpMul, chickenHpMul, flockBudget, specDepthHp } from './run/scaling';
import type { World } from './world';

const SPAWN_MIN_DIST = 420;
const MAX_FLOCK = 36;
const CLEAR_TIME = 1.2;
const FLEE_TIME = 0.9;
const PURGE_WAIT = 14;
/**
 * 섬멸 길목의 무리 수 (경마다. 끝없는 밤은 오경 값). 전에는 3 + 경(여덟에서 멈춤)이었다.
 * 조율 2차: 사경 · 오경의 구성은 무리를 나오는 대로 쓸어 체력을 올려도 길목이 짧았다(사람 손 63 · 44초). 무리 수로 늘인다.
 */
const PURGE_WAVES: readonly number[] = [4, 5, 6, 8, 10];
/**
 * 사냥 표적 · 정예 마실의 정예 체력에 더 곱하는 몫 (경마다. 끝없는 밤은 오경 값). 길목 닭의 경 배율(CHICKEN_HP)이
 * 가팔라진 만큼 정예 하나가 끝없이 버티지 않게 덜어 낸다(처음에는 0.5 하나: 공정한 구성이 사냥 하나를 90–170초에 걸었다).
 * 조율 2차: 초경 · 이경은 더 덜고(초심 손이 이장 사냥을 다섯에 하나 이겼다), 삼경부터는 덜 던다(사람 손이 사경 · 오경 사냥을
 * 12초에 끝냈다). 오경을 0.5 넘게 두면 끈질긴 수식어를 단 파루가 오래 돌리기 시험의 480초를 넘겼다.
 */
export const MARK_HP: readonly number[] = [0.4, 0.45, 0.6, 0.55, 0.4];

/**
 * 정예 마실의 정예 체력에 더 곱하는 몫 (경마다). 초경 · 이경은 사냥 표적과 같이 던다(마실 정예가 사냥 표적의 두 배로 서서
 * 깊은 판이 초경에서 졌다). 삼경부터 올린다: 늦은 깊이(13+)가 늦은 경에서 물게(130시간의 살림이면 늦은 경을 그냥 걸었다).
 * 조율 3차 [1, 1.5, 2] → [1.5, 3, 4.5]: 130시간 · 깊이 15 가 열여섯 판을 다 이겼고, 사경 · 오경에서 진 판이 없었다.
 */
export const RAID_HP: readonly number[] = [0.4, 0.45, 1.5, 3, 4.5];

/**
 * 정예가 타는 깊이 몫(scaling.ts specDepthHp = D)을 고른다. 정예는 무리로 태어날 때 다른 닭처럼 D 를 다 탔고, 체력 수식어는 D 에 더했다(affixHpMul).
 * 이것을 keep 만 탄 것으로 바로잡는다(수식어도 keep 에 더한 값으로).
 * - 사냥 표적은 제곱근만 탄다(ELITE_MARK_ROOT): 몫을 다 타면 깊이 20 의 오경 표적(121만)을 오래 돌리기 봇이 330초에 잡아, 몫이 더 오르면 한도(480초)에 닿는다.
 *   제곱근이면 깊이 20 에 ×2.2 라 사람 손의 오경 사냥(몫 없이 9초)도 물 만큼 길어진다.
 * - 마실 정예는 타지 않는다(keep 1). 그 경 배율 × RAID_HP × 깊이 걸음(질긴 살 ×2)을 이미 탄다: 몫 없이도 130시간 · 깊이 17 의 삼경 섬멸에서
 *   사람 손이 쌍난 하나에 600초 넘게 걸렸고, 몫까지 타면 깊이 20 의 사경 마실 정예(금궤지기 + 커다란)가 오래 돌리기 봇 앞에서 700초를 버텼다.
 */
function settleEliteDepth(e: SimEnemy, spec: CombatSpec, raid: boolean): void {
  const depth = specDepthHp(spec);
  if (depth <= 1) return;
  const keep = raid ? 1 : Math.sqrt(depth);
  let k = keep / depth;
  for (const d of e.affixDefs) if (d.hpMul !== undefined) k *= affixHpMul(d.hpMul, keep) / affixHpMul(d.hpMul, depth);
  e.maxHp *= k;
  e.hp *= k;
}

/** 그 경 정예의 체력 몫 (MARK_HP, 마실이면 RAID_HP) */
export function markHp(act: number, raid = false): number {
  const t = raid ? RAID_HP : MARK_HP;
  return t[Math.max(1, Math.min(t.length, Math.floor(act))) - 1];
}
const DAWN_STEP = 1 / 3;
/** 이른 새벽(dawnQuick, 깊이 18): 울음 끊기 길목의 새벽이 다 운 울음 둘에 온다 */
const DAWN_STEP_QUICK = 1 / 2;
const DAWN_HURT = 0.25;
const DAWN_RUSH = 1.3;
const DAWN_RUSH_TIME = 10;
/**
 * 우두머리 호위(bossEscort, 깊이 10): 우두머리 싸움 15초에 첫 무리, 그 뒤 30초마다 무리 하나.
 * 무리는 그 경의 길목 3 기준 예산과 닭 체력 배율로 꾸린다(우두머리 싸움의 체력 배율을 쓰지 않는다). 어미 싸움에는 보내지 않는다.
 */
export const ESCORT_FIRST = 15;
export const ESCORT_EVERY = 30;
const ESCORT_NODE = 3;
const NO_ESCORT: readonly string[] = ['eomi'];
/**
 * 정예 마실(eliteRaid, 깊이 13): 여느 싸움(kind 'fight')에서 길목 번호가 이만큼 이상이면,
 * 목표 진행도가 처음 RAID_AT 을 넘는 때(버티기는 남은 시간 60%) 그 경의 정예 하나가 수식어 하나를 달고 무리를 끌고 온다.
 * 체력에는 RAID_HP 를 곱한다.
 */
export const RAID_FROM_NODE = 2;
export const RAID_AT = 0.4;
/** 두 대장(twoLeaders): 이만큼 이상으로 나온 무리는 서열 0 · 1 이 둘 다 대장이다 */
export const TWO_LEADERS_MIN = 4;
/** 뒤집힌 서열(lowestLeads): 급이 낮을수록 앞이다 */
const TIER_ORDER: Readonly<Record<EnemyTier, number>> = { fodder: 0, grunt: 1, heavy: 2, elite: 3 };
/**
 * 울음 끊기 길목에서 울음닭들의 첫 울음: 싸움 CRIER_FIRST 초에 첫째, 그 뒤 CRIER_GAP 초마다 하나씩 (경마다. 끝없는 밤은 오경 값).
 * 조율 3차: 초경은 늦추고 벌렸다(4초 · 3.5초, 전에는 모든 경 2.5초 · 2.2초). 처음 쥔 사람의 새총 1단계(초당 22)로는
 * 세 마리가 10초 안에 함께 울어, 첫 판 둘째 길목의 울음 끊기에서 체력 40% 를 잃었다(사람 손은 2%).
 */
const CRIER_FIRST: readonly number[] = [4, 2.5, 2.5, 2.5, 2.5];
const CRIER_GAP: readonly number[] = [3.5, 2.2, 2.2, 2.2, 2.2];
/** 울음 끊기 길목에서 울음닭이 없는 경(更)을 위한 기본 울음 */
const FALLBACK_CROW = Object.freeze({ kind: 'crow' as const, cooldown: 7, windup: 0.6, charge: 6, radius: 250, damage: 14, buff: 0.3, warmup: 3 });

export interface DirectorState {
  /** 내보낼 무리 수 / 내보낸 수 / 다 쓰러뜨린 수 (섬멸) */
  total: number;
  spawned: number;
  beaten: number;
  /** 다음 무리까지 남은 시간 */
  nextT: number;
  /** 직전에 내보낸 무리의 머릿수 */
  lastWave: number;
  /** 버티기: 버텨야 하는 시간 */
  surviveT: number;
  /** 울음 끊기: 울음닭 수 / 쓰러뜨린 수 */
  criers: number;
  criersDown: number;
  /** 사냥감·우두머리 */
  markId: number;
  markDown: boolean;
  /** 사냥: 지원 무리를 부른 횟수 */
  backup: number;
  /** 목표 달성 뒤 정리 시간. 음수 = 아직 */
  clearT: number;
  done: boolean;
  /** 거짓 새벽에 닭이 내달리는 남은 시간 */
  rushT: number;
  /** 연출가가 낸 무리 (섬멸 진행도 계산용) */
  mine: Set<Flock>;
  /** 우두머리 호위: 다음 무리까지 남은 시간(0 = 보낼 수 있게 되면 곧바로) · 보낸 무리. -1 = 보내지 않는 싸움 */
  escortT: number;
  escorts: Set<Flock>;
  /** 정예 마실: 이 싸움에서 이미 왔는가. 오지 않는 싸움이면 처음부터 true */
  raided: boolean;
  /** 우두머리 둘(CombatSpec.bossNext): 첫 우두머리 뒤에 설 우두머리 · 서기까지 남은 시간(-1 = 아직 첫째가 서 있다) */
  nextBoss: string | null;
  nextBossT: number;
  /** 우두머리 둘: 이미 쓰러뜨린 앞의 우두머리 수 (목표 꼬리표가 1/2 로 센다) */
  bossesDown: number;
}

export function freshDirector(): DirectorState {
  return {
    total: 0,
    spawned: 0,
    beaten: 0,
    nextT: 0,
    lastWave: 0,
    surviveT: 0,
    criers: 0,
    criersDown: 0,
    markId: -1,
    markDown: false,
    backup: 0,
    clearT: -1,
    done: false,
    rushT: 0,
    mine: new Set(),
    escortT: -1,
    escorts: new Set(),
    raided: true,
    nextBoss: null,
    nextBossT: -1,
    bossesDown: 0,
  };
}

// ── 무리 짜기 ───────────────────────────────────────────────────────────────

function eligible(w: World): SpawnEntry[] {
  const biome = Biomes.get(w.arena.biomeId);
  const node = w.spec !== null ? w.spec.nodeIndex : 0;
  return biome.spawns.filter((s) => (s.nodes === undefined || (node >= s.nodes[0] && node <= s.nodes[1])) && Enemies.has(s.enemy));
}

/** 무리 한 줄: 어떤 닭을 몇 마리. heir = 졸개 가운데 첫 마리를 서열 1(다음 대장감)에 세운다 */
export interface FlockMember {
  enemy: string;
  count: number;
  heir?: boolean;
}

/**
 * 예산 안에서 무리 하나를 짠다. 첫 항목이 대장이다.
 * 대장 감 하나(가장 비싼 것이 예산의 6할을 넘지 않게)와 졸개 한두 종류로 채운다.
 */
export function composeFlock(w: World, budget: number, withLeader = true): FlockMember[] {
  const rng = w.rng;
  const all = eligible(w);
  const out: FlockMember[] = [];
  if (all.length === 0) return out;
  let left = Math.max(1, budget);
  if (withLeader) {
    let leaders = all.filter((s) => s.role !== 'minion' && Enemies.get(s.enemy).noLeader !== true);
    if (leaders.length > 0) {
      const afford = leaders.filter((s) => s.cost <= Math.max(1, left * 0.6));
      if (afford.length > 0) leaders = afford;
      else leaders = [leaders.reduce((a, b) => (b.cost < a.cost ? b : a))];
      const pick = rng.weighted(
        leaders,
        leaders.map((s) => s.weight),
      );
      out.push({ enemy: pick.enemy, count: 1 });
      left -= pick.cost;
    }
  }
  const minions = all.filter((s) => s.role !== 'leader');
  let room = MAX_FLOCK - out.length;
  const kinds = left >= 8 && minions.length > 1 ? 2 : 1;
  const used: SpawnEntry[] = [];
  for (let k = 0; k < kinds && left > 0 && room > 0; k++) {
    const pool = minions.filter((s) => s.cost <= left && used.indexOf(s) < 0);
    if (pool.length === 0) break;
    const pick = rng.weighted(
      pool,
      pool.map((s) => s.weight),
    );
    used.push(pick);
    const share = k === kinds - 1 ? left : left * rng.range(0.45, 0.7);
    const count = Math.min(room, Math.max(1, Math.floor(share / pick.cost)));
    const same = out.find((o) => o.enemy === pick.enemy);
    if (same) {
      same.count += count;
      if (pick.rank === 'heir') same.heir = true;
    } else out.push(pick.rank === 'heir' ? { enemy: pick.enemy, count, heir: true } : { enemy: pick.enemy, count });
    left -= count * pick.cost;
    room -= count;
  }
  if (hasFlag(w.mods, 'lowestLeads') && out.length > 1) reverseRanks(out);
  return out;
}

/**
 * 뒤집힌 서열: 급이 낮은 닭이 앞, 같은 급이면 최대 체력이 낮은 닭이 앞이다. 대장이 될 수 없는 닭은 맨 뒤.
 * 정렬은 안정적이라 같은 값끼리는 짠 차례 그대로다(씨앗이 같으면 같은 무리).
 */
function reverseRanks(out: FlockMember[]): void {
  const key = (m: FlockMember): number => {
    const d = Enemies.get(m.enemy);
    return (d.noLeader === true ? 1e12 : 0) + TIER_ORDER[d.tier] * 1e9 + d.hp;
  };
  out.sort((a, b) => key(a) - key(b));
}

/** 밤손님 모두에게서 minDist 이상 떨어진, 막히지 않은 자리. 못 찾으면 가장 먼 후보 */
export function findSpawnPoint(w: World, minDist = SPAWN_MIN_DIST, avoid?: ReadonlyArray<{ x: number; y: number }>, apart = 0): { x: number; y: number } {
  const a = w.arena;
  const rng = w.rng;
  const hw = a.w / 2 - 110;
  const hh = a.h / 2 - 110;
  let bx = 0;
  let by = 0;
  let best = -1;
  for (let i = 0; i < 32; i++) {
    const x = rng.range(-hw, hw);
    const y = rng.range(-hh, hh);
    if (blockedAt(w, x, y, 36)) continue;
    let near = Infinity;
    for (const p of w.players) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < near) near = d;
    }
    let score = near;
    let ok = near >= minDist;
    if (avoid) {
      for (const q of avoid) {
        const d = Math.hypot(q.x - x, q.y - y);
        if (d < apart) ok = false;
        if (d < score) score = d;
      }
    }
    if (ok) return { x, y };
    if (score > best) {
      best = score;
      bx = x;
      by = y;
    }
  }
  if (best >= 0) return { x: bx, y: by };
  // 서른두 번을 다 막힌 자리만 골랐다(소품이 빽빽한 싸움터): 밤손님에게서 가장 먼 구석을 쓴다.
  // 한가운데(밤손님이 서는 자리)로 떨어지는 일은 없어야 한다. 닭은 소품 밖으로 밀려나 제 자리를 찾는다.
  for (let i = 0; i < 4; i++) {
    const x = i % 2 === 0 ? -hw : hw;
    const y = i < 2 ? -hh : hh;
    let near = Infinity;
    for (const p of w.players) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < near) near = d;
    }
    if (near > best) {
      best = near;
      bx = x;
      by = y;
    }
  }
  return { x: bx, y: by };
}

/**
 * 호위처럼 다른 길목의 체력(w.hpMul × hpScale)으로 세울 때 그 닭에 넘길 몫. 우는 닭은 spawnEnemy 가 길목 배율을
 * 상한(crowerCap)으로 자르므로, 자른 뒤에도 바라는 체력이 상한을 넘지 않게 몫을 고쳐 준다.
 */
function scaleFor(w: World, enemyId: string, hpScale: number): number {
  if (hpScale === 1) return 1;
  const cap = crowerCap(w, enemyId);
  if (cap === Infinity) return hpScale;
  return Math.min(w.hpMul * hpScale, cap) / Math.min(w.hpMul, cap);
}

/**
 * 무리를 한 자리에 모아 내보낸다. members 의 첫 항목이 대장 감이다(대장이 될 수 없는 닭이면 대장 없는 무리).
 * tracked = true 면 연출가의 섬멸 진행도에 잡힌다.
 */
export function spawnFlock(
  w: World,
  members: ReadonlyArray<FlockMember>,
  cx: number,
  cy: number,
  tracked: boolean,
  /** 길목의 닭 체력 배율에 더 곱할 몫 (호위처럼 다른 길목의 체력으로 세울 때) */
  hpScale = 1,
): Flock | null {
  if (members.length === 0) return null;
  const f = newFlock(w);
  let i = 0;
  let heirAt = -1;
  const rng = w.rng;
  const turn = rng.angle();
  for (const m of members) {
    for (let k = 0; k < m.count; k++) {
      // 해바라기 씨처럼 둥글게 모아 놓는다
      const r = i === 0 ? 0 : 16 + 13 * Math.sqrt(i);
      const a = turn + i * 2.39996;
      const e = spawnEnemy(w, m.enemy, cx + Math.cos(a) * r, cy + Math.sin(a) * r, { spawnT: Math.min(1.4, 0.6 + i * 0.03), hpMul: scaleFor(w, m.enemy, hpScale) });
      if (e === null) break;
      joinFlock(f, e);
      if (m.heir === true && heirAt < 0 && i > 0) heirAt = i;
      i++;
    }
  }
  if (f.members.length === 0) {
    w.flocks.pop();
    return null;
  }
  if (heirAt > 1) raiseHeir(f, heirAt);
  const head = f.members[0];
  if (head.def.noLeader !== true) head.leader = true;
  if (head.leader && hasFlag(w.mods, 'twoLeaders') && f.members.length >= TWO_LEADERS_MIN) secondLeader(f);
  if (tracked && w.director !== null) w.director.mine.add(f);
  // 무리와 서열이 정해졌으니 다른 기기에 보낼 편지를 고쳐 쓴다
  if (w.outbox.enabled) for (const m of f.members) announceSpawn(w, m);
  return f;
}

/** 두 대장: 서열 1 도 대장으로 세운다. 서열 1 이 대장이 될 수 없는 닭이면 그 아래에서 될 수 있는 첫 닭을 서열 1 로 올린다 */
function secondLeader(f: Flock): void {
  const ms = f.members;
  for (let k = 1; k < ms.length; k++) {
    const m = ms[k];
    if (m.def.noLeader === true || m.bossRun !== null) continue;
    if (k > 1) raiseHeir(f, k);
    m.leader = true;
    return;
  }
}

/** 무리의 at 번째 닭을 서열 1(대장 바로 아래)로 올린다. 자리도 맞바꿔 대장 곁에 선다 */
function raiseHeir(f: Flock, at: number): void {
  const ms = f.members;
  const h = ms[at];
  const o = ms[1];
  const hx = h.x;
  const hy = h.y;
  h.x = h.px = o.x;
  h.y = h.py = o.y;
  o.x = o.px = hx;
  o.y = o.py = hy;
  ms.splice(at, 1);
  ms.splice(1, 0, h);
  for (let k = 0; k < ms.length; k++) ms[k].rank = k;
}

function sendFlock(w: World, budget: number, tracked: boolean, hpScale = 1): Flock | null {
  const members = composeFlock(w, budget);
  const at = findSpawnPoint(w);
  const f = spawnFlock(w, members, at.x, at.y, tracked, hpScale);
  if (f === null) return null;
  // 대장 기질(eliteChance): 대장마다 한 번씩 굴린다 (두 대장이면 둘 다)
  const n = Math.min(2, f.members.length);
  for (let k = 0; k < n; k++) {
    const m = f.members[k];
    if (m.leader && w.rng.chance(w.mods.eliteChance)) {
      addRandomAffixes(w, m, 1);
      announceSpawn(w, m);
    }
  }
  return f;
}

// ── 목표 ────────────────────────────────────────────────────────────────────

export function beginDirector(w: World, spec: CombatSpec): void {
  const d = freshDirector();
  w.director = d;
  const c = w.combat;
  c.objective = spec.objective;
  c.progress = 0;
  c.count = 0;
  c.goal = 0;
  c.time = 0;
  c.cleared = false;
  c.dawn = 0;
  c.bossId = -1;
  c.flocks = 0;
  if (!w.isHost) return;
  switch (spec.objective) {
    case 'purge':
      d.total = PURGE_WAVES[Math.max(1, Math.min(PURGE_WAVES.length, Math.floor(spec.act))) - 1];
      d.nextT = 1;
      c.goal = d.total;
      break;
    case 'survive':
      d.surviveT = Math.min(80, 50 + 5 * spec.act);
      d.nextT = 1;
      c.goal = d.surviveT;
      c.count = d.surviveT;
      break;
    case 'silence':
      placeCriers(w, spec);
      c.goal = d.criers;
      break;
    case 'hunt':
      placeMark(w, spec);
      c.goal = 1;
      d.nextT = 16;
      break;
    case 'boss': {
      const at = bossStart(w.arena);
      const id = spec.bossId ?? Biomes.get(spec.biomeId).bosses[0];
      const boss = spawnBoss(w, id, at.x, at.y);
      d.markId = boss.id;
      if (spec.kind === 'boss' && hasFlag(w.mods, 'bossEscort') && NO_ESCORT.indexOf(id) < 0) d.escortT = ESCORT_FIRST;
      if (spec.kind === 'boss' && spec.bossNext !== undefined && spec.bossNext !== id) d.nextBoss = spec.bossNext;
      // 우두머리 둘이면 꼬리표가 둘을 센다: 첫째가 쓰러진 사이에 "1/1" 로 다 끝난 싸움처럼 보이지 않게
      c.goal = d.nextBoss !== null ? 2 : 1;
      break;
    }
  }
  if (spec.kind === 'fight' && spec.nodeIndex >= RAID_FROM_NODE && hasFlag(w.mods, 'eliteRaid') && raidElite(w) !== null) d.raided = false;
}

/** 정예 마실에 올 수 있는 정예들 (그 경 biome 의 elites 가운데 등록된 것) */
function raidElite(w: World): string[] | null {
  const ids = Biomes.get(w.arena.biomeId).elites.filter((id) => Enemies.has(id));
  return ids.length > 0 ? ids : null;
}

/**
 * 정예 마실: 그 경의 정예 하나(씨앗으로 고른다)를 대장으로 세운 무리. 수식어는 하나다(사냥 길목은 둘).
 * 잡으면 판 진행 층이 eliteKills 를 올린다(KillEvent.elite). 따로 보상은 없다.
 */
function sendRaid(w: World, spec: CombatSpec): void {
  const ids = raidElite(w);
  if (ids === null) return;
  const id = w.rng.pick(ids);
  const at = findSpawnPoint(w);
  const escort = composeFlock(w, spec.budget, false);
  const f = spawnFlock(w, [{ enemy: id, count: 1 }, ...escort], at.x, at.y, false);
  if (f === null) return;
  const head = f.members[0];
  head.elite = true;
  head.leader = true;
  const raidHp = markHp(spec.act, true);
  head.maxHp *= raidHp;
  head.hp *= raidHp;
  addRandomAffixes(w, head, 1);
  settleEliteDepth(head, spec, true);
  announceSpawn(w, head);
}

/** 우두머리 호위로 온 닭인가 (그 무리에서 불려 나온 닭도 같은 무리다) */
export function isEscort(w: World, e: SimEnemy): boolean {
  const d = w.director;
  return d !== null && e.flock !== null && d.escorts.has(e.flock);
}

/**
 * 우두머리가 쓰러지기 시작했다: 남은 호위는 낟알 없이 흩어져 사라진다(달아나다 사라지는 닭은 맞지 않는다).
 * 아직 등장하는 중인 호위는 그 자리에서 걷는다. 더는 보내지 않는다.
 */
export function scatterEscorts(w: World): void {
  const d = w.director;
  if (d === null) return;
  d.escortT = -1;
  if (d.escorts.size === 0) return;
  for (const f of d.escorts) {
    for (const m of f.members) {
      if (m.dead) continue;
      if (m.crowing) endCrow(m);
      if (m.spawnT > 0 || m.hatchId !== null) vanishEnemy(w, m);
      else if (m.fleeT <= 0) m.fleeT = FLEE_TIME * w.rng.range(0.7, 1.1);
    }
  }
}

/** 우두머리 둘: 첫 우두머리가 쓰러진 뒤 둘째가 서기까지(초). 그동안은 첫째의 쓰러짐 연출처럼 밤손님이 다치지 않는다 */
export const NEXT_BOSS_WAIT = 2;

/** 우두머리 둘: 둘째 우두머리를 세운다. 첫째가 쓰러지며 건 휴전을 풀고, 호위 시계를 다시 건다 */
function raiseNextBoss(w: World, d: DirectorState): void {
  const id = d.nextBoss!;
  d.nextBoss = null;
  d.nextBossT = -1;
  w.truce = false;
  const at = bossStart(w.arena);
  const boss = spawnBoss(w, id, at.x, at.y);
  d.markId = boss.id;
  d.markDown = false;
  d.bossesDown++;
  d.escorts.clear();
  if (hasFlag(w.mods, 'bossEscort') && NO_ESCORT.indexOf(id) < 0) d.escortT = ESCORT_FIRST;
}

/** 우두머리 호위의 시계. 우두머리가 무적인 동안(등장 · 단계 들어서기 · 쓰러지는 연출)은 보내지 않고 기다린다 */
function updateEscort(w: World, d: DirectorState): void {
  if (d.escortT > 0) {
    d.escortT = Math.max(0, d.escortT - DT);
    if (d.escortT > 0) return;
  }
  const boss = w.enemyById.get(d.markId);
  if (boss === undefined || boss.boss === null || boss.boss.invuln || w.truce) return;
  const spec = w.spec!;
  // 호위는 그 경의 길목 3 무리다: 예산도 체력도 길목 3 의 것(우두머리 싸움의 배율 · bossHp 가 아니라)
  const hp = chickenHpMul(spec.act, ESCORT_NODE, w.mods, w.players.length);
  const f = sendFlock(w, flockBudget(spec.act, ESCORT_NODE, w.mods, w.players.length), false, w.hpMul > 0 ? hp / w.hpMul : 1);
  if (f !== null) d.escorts.add(f);
  d.escortT = ESCORT_EVERY;
}

function crierDef(w: World): string | null {
  const biome = Biomes.get(w.arena.biomeId);
  for (const s of biome.spawns) {
    const def = Enemies.find(s.enemy);
    if (def?.attacks?.some((a) => a.kind === 'crow')) return def.id;
  }
  for (const s of biome.spawns) {
    const def = Enemies.find(s.enemy);
    if (def && def.noLeader !== true && s.role !== 'minion') return def.id;
  }
  return biome.spawns.length > 0 ? biome.spawns[0].enemy : null;
}

function placeCriers(w: World, spec: CombatSpec): void {
  const d = w.director!;
  const id = crierDef(w);
  if (id === null) return;
  const count = w.rng.int(3, Math.min(5, 3 + Math.floor(spec.act / 2)));
  const spots: Array<{ x: number; y: number }> = [];
  const escortBudget = Math.max(2, spec.budget * 0.45);
  for (let i = 0; i < count; i++) {
    const at = findSpawnPoint(w, SPAWN_MIN_DIST, spots, 460);
    spots.push(at);
    const escort = composeFlock(w, escortBudget, false);
    const f = spawnFlock(w, [{ enemy: id, count: 1 }, ...escort], at.x, at.y, false);
    if (f === null) continue;
    const crier = f.members[0];
    crier.crier = true;
    if (!crier.attacks || !crier.attacks.some((a) => a.kind === 'crow')) {
      crier.attacks = [...(crier.attacks ?? []), FALLBACK_CROW];
      crier.cds.push(FALLBACK_CROW.warmup);
    }
    // 울음닭들이 한꺼번에 울지 않게 첫 울음을 엇갈린다
    const k = crier.attacks.findIndex((a) => a.kind === 'crow');
    const a = Math.max(1, Math.min(CRIER_FIRST.length, Math.floor(spec.act))) - 1;
    if (k >= 0) crier.cds[k] = CRIER_FIRST[a] + i * CRIER_GAP[a];
    d.criers++;
  }
}

function placeMark(w: World, spec: CombatSpec): void {
  const d = w.director!;
  const biome = Biomes.get(spec.biomeId);
  const id = spec.eliteId ?? biome.elites[0];
  if (id === undefined) return;
  const at = findSpawnPoint(w);
  const escort = composeFlock(w, spec.budget, false);
  const f = spawnFlock(w, [{ enemy: id, count: 1 }, ...escort], at.x, at.y, false);
  if (f === null) return;
  const mark = f.members[0];
  mark.elite = true;
  mark.leader = true;
  const markCut = markHp(spec.act);
  mark.maxHp *= markCut;
  mark.hp *= markCut;
  addRandomAffixes(w, mark, 2);
  settleEliteDepth(mark, spec, false);
  announceSpawn(w, mark);
  d.markId = mark.id;
}

function clear(w: World): void {
  const d = w.director!;
  const c = w.combat;
  if (c.cleared) return;
  c.cleared = true;
  c.progress = 1;
  c.dawn = 0;
  d.clearT = CLEAR_TIME;
  w.rushMul = 1;
  clearEnemyShots(w);
  clearEnemyZones(w);
  for (const e of w.enemies) {
    if (e.dead || (e.bossRun !== null && e.bossRun.dying)) continue;
    // 울던 닭은 울음을 놓는다 (달아나는 닭 머리 위에 게이지가 남지 않게)
    if (e.crowing) endCrow(e);
    if (e.spawnT > 0 || e.hatchId !== null) {
      // 아직 등장하는 중(막 불려 온 닭)이거나 깨지 않은 알: 이긴 뒤에 뒤늦게 나오지 않게 그 자리에서 걷는다
      vanishEnemy(w, e);
      continue;
    }
    if (e.fleeT <= 0) e.fleeT = FLEE_TIME * w.rng.range(0.7, 1.1);
  }
  const lp = w.players.find((p) => p.local) ?? w.players[0];
  w.emitShared('objective', lp ? lp.x : 0, lp ? lp.y : 0);
}

/** 닭이 쓰러질 때마다 (방장) */
export function directorOnDeath(w: World, e: SimEnemy): void {
  const d = w.director;
  if (d === null) return;
  if (e.crier) d.criersDown++;
  if (e.id === d.markId) d.markDown = true;
  const f = e.flock;
  if (f !== null && f.alive <= 0 && d.mine.delete(f)) d.beaten++;
}

/** 울음이 끝까지 울렸을 때 (방장). 울음 끊기 길목이면 싸움터의 새벽 게이지가 오른다 */
export function directorOnCrow(w: World, _e: SimEnemy): void {
  const c = w.combat;
  if (c.objective !== 'silence' || c.cleared) return;
  c.dawn += hasFlag(w.mods, 'dawnQuick') ? DAWN_STEP_QUICK : DAWN_STEP;
  if (c.dawn < 0.999) return;
  c.dawn = 0;
  dawnBreaks(w);
  if (w.outbox.enabled) w.outbox.flockEvents.push({ type: 'dawn' });
}

/** 거짓 새벽이 싸움터를 덮는다: 밤손님 모두가 최대 체력의 25%를 잃고, 닭은 10초 동안 내달린다 */
export function dawnBreaks(w: World): void {
  const lp = w.players.find((p) => p.local) ?? w.players[0];
  const x = lp ? lp.x : 0;
  const y = lp ? lp.y : 0;
  w.emit('flash', x, y, undefined, 1, undefined, undefined, P.dawn);
  w.emit('shake', x, y, undefined, 0.8);
  w.emit('sfx', x, y, undefined, undefined, undefined, undefined, undefined, 'crow_full');
  for (const p of w.players) {
    if (p.local && p.alive && !p.downed) hurtPlayer(w, p, p.maxHp * DAWN_HURT, -1, null, p.x, p.y - 1, null, true, 'dawn');
  }
  if (w.director !== null) w.director.rushT = DAWN_RUSH_TIME;
  w.rushMul = DAWN_RUSH;
}

export function updateDirector(w: World): void {
  const d = w.director;
  const spec = w.spec;
  if (d === null || spec === null || d.done) return;
  const c = w.combat;
  c.time += DT;
  if (d.rushT > 0) {
    d.rushT -= DT;
    if (d.rushT <= 0) w.rushMul = 1;
  }

  if (d.clearT >= 0) {
    pullAllPickups(w);
    d.clearT -= DT;
    if (d.clearT <= 0) {
      collectAllNow(w);
      d.done = true;
      w.inCombat = false;
      for (const p of w.players) if (p.local && p.alive) dispatch(w, p, 'onNodeClear');
      w.hooks.cleared();
    }
    return;
  }

  switch (c.objective) {
    case 'purge': {
      if (d.spawned < d.total) {
        d.nextT -= DT;
        const thin = d.spawned > 0 && w.liveEnemies < d.lastWave * 0.35;
        if (d.nextT <= 0 || thin) {
          const f = sendFlock(w, spec.budget, true);
          d.lastWave = f !== null ? f.members.length : 0;
          d.spawned++;
          d.nextT = PURGE_WAIT;
        }
      }
      c.count = d.beaten;
      c.progress = d.total > 0 ? d.beaten / d.total : 1;
      if (d.spawned >= d.total && w.liveEnemies === 0) {
        c.count = d.total;
        clear(w);
      }
      break;
    }
    case 'survive': {
      const left = d.surviveT - c.time;
      c.count = left > 0 ? Math.ceil(left) : 0;
      c.progress = Math.min(1, c.time / d.surviveT);
      if (left <= 0) {
        clear(w);
        break;
      }
      d.nextT -= DT;
      if (d.nextT <= 0) {
        sendFlock(w, spec.budget, false);
        d.spawned++;
        d.nextT = 7 - 3 * c.progress;
      }
      break;
    }
    case 'silence':
      c.count = d.criersDown;
      c.progress = d.criers > 0 ? d.criersDown / d.criers : 1;
      if (d.criersDown >= d.criers) clear(w);
      break;
    case 'hunt':
      c.count = d.markDown ? 1 : 0;
      if (d.markDown || d.markId < 0) {
        clear(w);
        break;
      }
      {
        const mark = w.enemyById.get(d.markId);
        c.progress = mark !== undefined ? 1 - mark.hp / mark.maxHp : 1;
      }
      // 사냥이 길어지면 졸개가 거든다
      d.nextT -= DT;
      if (d.nextT <= 0 && d.backup < 3) {
        d.backup++;
        d.nextT = 16;
        sendFlock(w, spec.budget * 0.6, false);
      }
      break;
    case 'boss': {
      const boss = w.enemyById.get(d.markId);
      const one = boss !== undefined ? 1 - boss.hp / boss.maxHp : 1;
      c.count = d.bossesDown + (d.markDown ? 1 : 0);
      c.progress = Math.min(1, (d.bossesDown + one) / Math.max(1, c.goal));
      if (d.markDown && d.nextBoss !== null) {
        // 우두머리 둘: 첫째가 쓰러지고 숨 한 번 돌린 뒤 둘째가 같은 싸움터에 선다 (사이에 회복 · 보상 없음)
        d.nextBossT = d.nextBossT < 0 ? NEXT_BOSS_WAIT : d.nextBossT - DT;
        if (d.nextBossT <= 0) raiseNextBoss(w, d);
        break;
      }
      if (d.markDown) {
        clear(w);
        break;
      }
      if (d.escortT >= 0) updateEscort(w, d);
      break;
    }
  }
  // 정예 마실: 목표 진행도가 처음 RAID_AT 을 넘는 때 (버티기의 진행도는 지난 시간의 몫이라 남은 시간 60% 와 같다)
  if (!d.raided && !c.cleared && c.progress >= RAID_AT) {
    d.raided = true;
    sendRaid(w, spec);
  }
}
