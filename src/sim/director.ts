/**
 * 길목 연출가 (방장): 무리를 짜서 내보내고, 목표(섬멸·버티기·울음 끊기·사냥·우두머리)의 진행을 잰다.
 * 목표를 이루면 남은 닭은 달아나 사라지고, 떨어진 것은 전부 밤손님에게 날아온 뒤 hooks.cleared 가 불린다.
 */
import { P } from '@/render/palette';
import { Biomes, Enemies } from './registry';
import { DT } from './types';
import type { CombatSpec, SpawnEntry } from './types';
import type { Flock, SimEnemy } from './internal';
import { blockedAt, bossStart } from './arena';
import { dispatch } from './build';
import { hurtPlayer, vanishEnemy } from './damage';
import { announceSpawn, endCrow, spawnEnemy } from './enemies';
import { addRandomAffixes, joinFlock, newFlock } from './flocks';
import { collectAllNow, pullAllPickups } from './pickups';
import { clearEnemyShots } from './projectiles';
import { clearEnemyZones } from './zones';
import { spawnBoss } from './boss';
import type { World } from './world';

const SPAWN_MIN_DIST = 420;
const MAX_FLOCK = 36;
const CLEAR_TIME = 1.2;
const FLEE_TIME = 0.9;
const PURGE_WAIT = 14;
const DAWN_STEP = 1 / 3;
const DAWN_HURT = 0.25;
const DAWN_RUSH = 1.3;
const DAWN_RUSH_TIME = 10;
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
  return out;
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
 * 무리를 한 자리에 모아 내보낸다. members 의 첫 항목이 대장 감이다(대장이 될 수 없는 닭이면 대장 없는 무리).
 * tracked = true 면 연출가의 섬멸 진행도에 잡힌다.
 */
export function spawnFlock(
  w: World,
  members: ReadonlyArray<FlockMember>,
  cx: number,
  cy: number,
  tracked: boolean,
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
      const e = spawnEnemy(w, m.enemy, cx + Math.cos(a) * r, cy + Math.sin(a) * r, { spawnT: Math.min(1.4, 0.6 + i * 0.03) });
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
  if (tracked && w.director !== null) w.director.mine.add(f);
  // 무리와 서열이 정해졌으니 다른 기기에 보낼 편지를 고쳐 쓴다
  if (w.outbox.enabled) for (const m of f.members) announceSpawn(w, m);
  return f;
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

function sendFlock(w: World, budget: number, tracked: boolean): number {
  const members = composeFlock(w, budget);
  const at = findSpawnPoint(w);
  const f = spawnFlock(w, members, at.x, at.y, tracked);
  if (f === null) return 0;
  const head = f.members[0];
  if (head.leader && w.rng.chance(w.mods.eliteChance)) {
    addRandomAffixes(w, head, 1);
    announceSpawn(w, head);
  }
  return f.members.length;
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
      d.total = Math.min(8, 3 + spec.act);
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
      c.goal = 1;
      break;
    }
  }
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
    if (k >= 0) crier.cds[k] = 2.5 + i * 2.2;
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
  addRandomAffixes(w, mark, 2);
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
  c.dawn += DAWN_STEP;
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
          d.lastWave = sendFlock(w, spec.budget, true);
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
      c.progress = boss !== undefined ? 1 - boss.hp / boss.maxHp : 1;
      c.count = d.markDown ? 1 : 0;
      if (d.markDown) clear(w);
      break;
    }
  }
}
