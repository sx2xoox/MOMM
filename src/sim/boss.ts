/**
 * 우두머리: 등장 → 단계(체력 경계) → 무늬 고르기 → 쓰러지는 연출.
 * 무늬와 단계 진입 연출은 제너레이터 스크립트(Script)이고, 그 손잡이는 ctx.ts 의 BossCtxImpl 이다.
 *
 *  - 등장(introT)과 단계 진입(enter) 동안은 무적이다.
 *  - 한 방에 단계를 건너뛰지 못한다(피해가 경계에서 멈춘다).
 *  - 기절은 0.35초로 줄고, 밀리지 않는다.
 */
import { P } from '@/render/palette';
import { Bosses, Enemies } from './registry';
import { DT } from './types';
import type { BossCtx, BossDef, BossLookDelta, Enemy, EnemyDef, Script, SourceRef, WorldView } from './types';
import type { ChickenLook } from '@/render/look';
import type { SimEnemy } from './internal';
import { BossCtxImpl } from './ctx';
import { expireEnemy, killEnemy, SRC_ENV, vanishEnemy } from './damage';
import { endCrow, makeEnemy, presetMove, setAnim, stepScript, announceSpawn } from './enemies';
import { cancelAllPatterns, cancelPatterns } from './patterns';
import { clearEnemyShots } from './projectiles';
import { clearEnemyZones } from './zones';
import { devWarn } from './dev';
import { isEscort, scatterEscorts } from './director';
import { hasFlag } from './mods';
import type { World } from './world';

const INTRO_TIME = 2.2;
const BOSS_XP = 120;
/** 손수 짠 쓰러지는 연출이 이보다 길어지면 끊는다 (끝나지 않는 스크립트가 싸움을 붙잡지 못하게) */
const DEATH_MAX = 8;
/**
 * 쓰러진 몸이 걷힌 뒤에도 낟알을 적어도 이만큼(초) 더 붙잡아 둔다 (World.xpHoldUntil): 쓰러지는 연출이 끝나고 다 이룬 표시
 * (목표 쪽지 · 고리)가 먼저 선 다음, 한 박자 뒤에 단계 올림(고리 한 쌍 · 고르기)이 온다. 싸움이 이겨서 닫히는 중이면
 * 남은 낟알이 다 들어와 싸움이 닫히는 틱까지 붙잡는다 (World.holdingXp)
 */
export const XP_HOLD_AFTER = 0.45;
/** 휴전 끝에 물러나는 보통 닭의 달아나는 시간: 엔진이 걷기 전에 제풀에 사라지지 않을 만큼 넉넉히 (걷힐 때 처치로 센다) */
const TRUCE_FLEE = DEATH_MAX + 1;
/** 단계 진입 연출(enter)·무늬 하나가 이보다 길어지면 끊고 이어 간다 (개발판에서는 알린다) */
export const ENTER_MAX = 15;
export const PATTERN_MAX = 30;

/**
 * 첫닭 흉내(bossCrows, 깊이 15): 이만큼 울지 않은 우두머리는 무늬 하나를 마치고 숨을 고르기 전에 이 울음을 한 번 끼워 운다.
 * 시계는 싸움을 시작한 때(우두머리가 선 때)와, 그 우두머리가 울기 시작한 때 · 울음이 끝난 때(제 무늬의 울음도 센다)에 다시 잰다.
 */
export const BOSS_CROW_EVERY = 25;
export const BOSS_CROW = Object.freeze({ charge: 3, damage: 16, radius: 380 });
/** 끼워 울지 않는 우두머리: 첫닭(이미 울음으로 싸운다)과 어미 */
export const NO_FLAG_CROW: readonly string[] = ['cheotdak', 'eomi'];

const M_INTRO = 0;
const M_ENTER = 1;
const M_REST = 2;
const M_PATTERN = 3;
const M_DEATH = 4;

export interface BossRun {
  def: BossDef;
  ctx: BossCtxImpl;
  mode: number;
  script: Generator<number, unknown, void> | null;
  scriptWait: number;
  restT: number;
  /** 무늬별 재사용 시계 (단계가 바뀌면 다시 만든다) */
  cds: number[];
  /** 지금 도는 무늬 번호, 직전 무늬 번호 */
  current: number;
  last: number;
  /** 이 단계에서 체력이 내려갈 수 있는 바닥 */
  hpFloor: number;
  /** 울음을 모으는 동안 받은 피해 */
  crowDamage: number;
  lastSlot: number;
  dying: boolean;
  /** 쓰러지는 연출이 돈 시간 */
  deathT: number;
  /** 쓰러지는 연출까지 끝났다 */
  done: boolean;
  deathSlot: number;
  deathSrc: SourceRef;
  /** 지금 스크립트(enter·무늬)가 돈 시간. 감시용 */
  scriptT: number;
  /** 이 우두머리가 울음을 끝까지 운 횟수 */
  crowsDone: number;
  /** 마지막으로 울기 시작했거나 울음이 끝난 때(world.time). 처음에는 선 때 */
  lastCrowT: number;
}

const derived = new WeakMap<BossDef, EnemyDef>();
/** 우두머리 몸에 쓰이는 생김새(밑 · 단계별 · 표시 붙은 것). 리그가 맞은 번쩍임을 우두머리에게만 옅게 줄 때 읽는다 */
const bossLooks = new WeakSet<ChickenLook>();

/** 이 생김새가 우두머리의 몸인가(enemyDefOf 로 우두머리를 한 번이라도 세웠을 때) */
export function isBossLook(look: ChickenLook): boolean {
  return bossLooks.has(look);
}

/** 곁닭(xp 0: 짝 · 마디 · 곁알 · 뚜껑잡이 · 문하생 …)의 생김새 · 그 밖의 생김새. 처음 보는 생김새일 때만 닭 목록을 훑는다 */
const companionLooks = new WeakSet<ChickenLook>();
const otherLooks = new WeakSet<ChickenLook>();

/**
 * 이 생김새가 곁닭의 몸인가. 리그가 맞은 번쩍임을 우두머리처럼 옅게 준다(우두머리의 일부인 큰 몸이 먹선 없는 흰 오림이 되지 않게).
 * 휴전 동안의 'down' 표시 생김새도 밑 생김새를 따른다
 */
export function isCompanionLook(look: ChickenLook): boolean {
  if (companionLooks.has(look)) return true;
  if (otherLooks.has(look)) return false;
  for (const d of Enemies.all()) {
    if (isCompanion(d)) companionLooks.add(d.look);
    else otherLooks.add(d.look);
  }
  if (companionLooks.has(look)) return true;
  otherLooks.add(look);
  return false;
}

/**
 * 우두머리 정의에서 닭 정의를 만들어 낸다 (엔진 안에서 Enemy.def 로 쓴다).
 * 정의 객체 하나에 하나씩 둔다 — 같은 id 로 정의를 갈아 끼워도(개발 중 다시 읽기) 옛 값이 남지 않는다.
 * 방장과 손님의 복제본이 같은 정의를 쓴다.
 */
export function enemyDefOf(b: BossDef): EnemyDef {
  let d = derived.get(b);
  if (d === undefined) {
    d = {
      id: b.id,
      name: b.name,
      blurb: b.blurb,
      lore: b.lore,
      tier: 'elite',
      look: b.look,
      hp: b.hp,
      speed: b.speed,
      radius: b.radius,
      mass: 1e6,
      touch: b.touch,
      xp: BOSS_XP,
      move: { kind: 'chase' },
      resist: b.resist,
      noLeader: true,
    };
    derived.set(b, d);
    bossLooks.add(b.look);
  }
  return d;
}

export function spawnBoss(w: World, bossId: string, x: number, y: number): SimEnemy {
  const def = Bosses.get(bossId);
  const hp = def.hp * w.hpMul;
  const e = makeEnemy(w, enemyDefOf(def), x, y, hp, 0, false);
  e.anim = 'idle';
  e.boss = {
    defId: def.id,
    phase: 0,
    phaseT: 0,
    invuln: true,
    bark: null,
    barkT: 0,
    introT: INTRO_TIME,
    thresholds: def.phases.slice(0, -1).map((p) => p.until),
  };
  const ctx = new BossCtxImpl(w, e);
  e.bossRun = {
    def,
    ctx,
    mode: M_INTRO,
    script: null,
    scriptWait: 0,
    restT: 0,
    cds: [],
    current: -1,
    last: -1,
    hpFloor: def.phases.length > 1 ? def.phases[0].until * hp : 0,
    crowDamage: 0,
    lastSlot: -1,
    dying: false,
    deathT: 0,
    done: false,
    deathSlot: -1,
    deathSrc: SRC_ENV,
    scriptT: 0,
    crowsDone: 0,
    lastCrowT: w.time,
  };
  w.combat.bossId = e.id;
  w.emitShared('bossIntro', x, y, undefined, def.look.size / 30, undefined, e.id, undefined, def.id);
  announceSpawn(w, e);
  return e;
}

function* pause(seconds: number): Script {
  yield seconds;
}

function* flagCrow(ctx: BossCtx): Script {
  yield* ctx.crow(BOSS_CROW);
}

/** 첫닭 흉내: 지금 무늬를 마친 우두머리가 울음 하나를 끼워 울 차례인가 */
function owesCrow(w: World, run: BossRun): boolean {
  return (
    hasFlag(w.mods, 'bossCrows') &&
    !w.combat.cleared &&
    !w.truce &&
    NO_FLAG_CROW.indexOf(run.def.id) < 0 &&
    w.time - run.lastCrowT >= BOSS_CROW_EVERY - 1e-9
  );
}

/** 콘텐츠의 스크립트를 연다. 여는 데서 던지면 개발판에서 알리고 없는 것으로 친다 */
function openScript(run: BossRun, what: string, make: () => Script): void {
  run.scriptWait = 0;
  run.scriptT = 0;
  try {
    run.script = make();
  } catch (err) {
    devWarn(`boss-${what}:${run.def.id}`, `[우두머리] ${run.def.id} 의 ${what} 이(가) 던졌다. 건너뛰고 이어 간다`, err);
    run.script = null;
  }
}

/** 스크립트를 한 틱 돌린다. 던지거나 max 초를 넘기면 개발판에서 알리고 끝난 것으로 친다 */
function stepGuarded(run: BossRun, what: string, max: number): boolean {
  let more: boolean;
  try {
    more = stepScript(run);
  } catch (err) {
    devWarn(`boss-${what}:${run.def.id}`, `[우두머리] ${run.def.id} 의 ${what} 이(가) 던졌다. 건너뛰고 이어 간다`, err);
    more = false;
  }
  if (more) {
    run.scriptT += DT;
    if (run.scriptT <= max) return true;
    devWarn(`boss-${what}-cap:${run.def.id}`, `[우두머리] ${run.def.id} 의 ${what} 이(가) ${max}초 넘게 끝나지 않아 끊었다`);
  }
  run.script = null;
  run.scriptWait = 0;
  return false;
}

/**
 * 무늬가 울음 도중에 끝났다(시간 넘김 · 던짐으로 끊겼다): 울음을 조용히 거둔다.
 * 끊기(crowCut) 연출 · 셈 · 동전은 없다 — 밤손님이 끊은 것이 아니다. 울음이 제대로 끝났으면 아무 일도 없다
 */
function dropCrow(w: World, e: SimEnemy): void {
  if (!e.crowing) return;
  endCrow(e);
  const run = e.bossRun!;
  run.lastCrowT = w.time;
  if (w.combat.bossId === e.id) w.combat.dawn = 0;
}

function enterPhase(w: World, e: SimEnemy, phase: number, first: boolean): void {
  const run = e.bossRun!;
  const b = e.boss!;
  const phases = run.def.phases;
  b.phase = phase;
  b.phaseT = 0;
  run.hpFloor = phase < phases.length - 1 ? phases[phase].until * e.maxHp : 0;
  run.cds = phases[phase].patterns.map(() => 0);
  run.current = -1;
  run.last = -1;
  if (!first) {
    cancelPatterns(w, e);
    if (e.crowing) {
      endCrow(e);
      w.combat.dawn = 0;
    }
    for (const z of w.zones) if (z.team === 1 && !z.lobTell && (z.anchor === e || z.ownerId === e.id)) z.dead = true;
    e.airborne = false;
    w.emitShared('bossPhase', e.x, e.y, phase, undefined, undefined, e.id);
  }
  const enter = phases[phase].enter;
  if (enter !== undefined) {
    b.invuln = true;
    openScript(run, 'enter', () => enter(run.ctx));
    run.mode = M_ENTER;
  } else if (first) {
    b.invuln = false;
    run.mode = M_REST;
    run.restT = 0.5;
  } else {
    b.invuln = true;
    setAnim(e, 'stun');
    run.script = pause(1);
    run.scriptWait = 0;
    run.scriptT = 0;
    run.mode = M_ENTER;
  }
}

/**
 * 다음 무늬를 고른다. 재사용 대기 중이거나 거리가 맞지 않는 것은 빼고, 방금 쓴 것은 다른 것이 있는 한 다시 쓰지 않는다.
 * 남은 것 가운데 weight 에 비례해 뽑는다. 쓸 것이 없으면 -1.
 */
function pickPattern(w: World, e: SimEnemy): number {
  const run = e.bossRun!;
  const patterns = run.def.phases[e.boss!.phase].patterns;
  const d = e.hasAim ? Math.hypot(e.aimX - e.x, e.aimY - e.y) : 0;
  let total = 0;
  let first = -1;
  let lastUsable = false;
  for (let k = 0; k < patterns.length; k++) {
    const p = patterns[k];
    if (run.cds[k] > 0) continue;
    if (p.range !== undefined && (d < p.range[0] || d > p.range[1])) continue;
    if (first < 0) first = k;
    if (k === run.last) lastUsable = true;
    else total += Math.max(0, p.weight ?? 1);
  }
  if (first < 0) return -1;
  // 고를 것이 있든 없든 한 번 뽑는다: 난수의 자리가 무늬 사정에 따라 달라지지 않는다
  let r = w.rng.next() * total;
  // 쓸 수 있는 것이 방금 쓴 무늬뿐이면 그것을 다시 쓴다
  if (total <= 0) return lastUsable ? run.last : first;
  let pick = -1;
  for (let k = 0; k < patterns.length; k++) {
    const p = patterns[k];
    if (k === run.last || run.cds[k] > 0) continue;
    if (p.range !== undefined && (d < p.range[0] || d > p.range[1])) continue;
    const weight = Math.max(0, p.weight ?? 1);
    if (weight <= 0) continue;
    pick = k;
    r -= weight;
    if (r < 0) break;
  }
  return pick;
}

/**
 * 막기(BossDef.guard)가 지금 어떤 맞음이든 다 막는가. 들어서는 연출이 끝날 때 한 번 물어 그 뒤 쉼의 무적을 막기와 맞춘다:
 * 막는데 무적이 꺼져 있으면 체력 띠가 열렸다가 다시 닫혀 거짓 틈으로 읽힌다. 쉬는 동안 다시 묻지는 않는다
 * (막기는 맞을 때마다 도는 것이라, 틱마다 물으면 막기를 세는 쪽이 헷갈린다). 무늬 안의 무적은 스크립트가 맞춘다
 */
function guardShut(w: World, e: SimEnemy): boolean {
  const guard = e.bossRun!.def.guard;
  if (guard === undefined) return false;
  try {
    return guard(e, 1, null, 'phys', w) <= 0;
  } catch {
    return false;
  }
}

function aimBoss(w: World, e: SimEnemy): void {
  let best = -1;
  let bd = Infinity;
  const ps = w.players;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (!p.alive || p.downed) continue;
    const d = (p.x - e.x) * (p.x - e.x) + (p.y - e.y) * (p.y - e.y);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  if (best >= 0) {
    const p = ps[best];
    e.targetId = p.slot;
    e.aimX = p.x;
    e.aimY = p.y;
    e.hasAim = true;
  } else {
    e.targetId = -1;
    e.hasAim = false;
  }
}

// ── 단계별 몸 그림(BossPhase.look) ─────────────────────────────────────────

const phaseDefs = new WeakMap<BossDef, (EnemyDef | null)[]>();

function mergeLook(base: ChickenLook, d: BossLookDelta): ChickenLook {
  return { ...base, ...d, palette: { ...base.palette, ...d.palette } };
}

/** 단계 phase 의 닭 정의: 그 단계에 look 이 있으면 그것을 덮은 정의, 없으면 null(밑 정의를 쓴다). 우두머리 정의마다 한 벌 */
function phaseDefOf(b: BossDef, phase: number): EnemyDef | null {
  let arr = phaseDefs.get(b);
  if (arr === undefined) {
    const base = enemyDefOf(b);
    arr = b.phases.map((p) => (p.look === undefined ? null : { ...base, look: mergeLook(b.look, p.look) }));
    for (const d of arr) if (d !== null) bossLooks.add(d.look);
    phaseDefs.set(b, arr);
  }
  return arr[phase] ?? null;
}

/**
 * 그림은 밑 생김새와 똑같고 덧그림만 알아보는 생김새 둘(Enemy.def 를 갈아 끼워 실어 보낸다):
 *  charge  돌진(ctx.charge)의 전조 중. 새벽잡이 · 첫닭의 "세 번 긁기"는 이때만 그린다(날개를 드는 windup 과 가른다)
 *  down    쓰러지는 중(체력 0). 기절 그림의 도는 깃 같은, 살아 있는 동안의 덧그림을 거둔다
 */
export type BossLookMark = 'charge' | 'down';
const marked = new WeakMap<ChickenLook, BossLookMark>();
const markedDefs = new WeakMap<EnemyDef, Map<BossLookMark, EnemyDef>>();

function markedDefOf(d: EnemyDef, mark: BossLookMark): EnemyDef {
  let m = markedDefs.get(d);
  if (m === undefined) {
    m = new Map();
    markedDefs.set(d, m);
  }
  let c = m.get(mark);
  if (c === undefined) {
    // 'down' 은 자세가 다르다(리그가 눕는 자세를 쓴다): 그림 창고가 살아 있을 때의 장을 내주지 않게 이름표 칸(_mark)을 단다.
    // 씨앗은 이 칸을 읽지 않으므로 무늬는 흔들리지 않는다(render/rigs/chicken/key.ts)
    c = { ...d, look: mark === 'down' ? ({ ...d.look, _mark: mark } as ChickenLook) : { ...d.look } };
    marked.set(c.look, mark);
    if (bossLooks.has(d.look)) bossLooks.add(c.look);
    else if (isCompanionLook(d.look)) companionLooks.add(c.look);
    m.set(mark, c);
  }
  return c;
}

// ── 휴전 동안의 곁닭 ─────────────────────────────────────────────────────────

/** 'down' 표시를 단 곁닭 정의 → 밑 정의 */
const truceBase = new WeakMap<EnemyDef, EnemyDef>();
/** 'down' 표시 정의 → 같은 그림의 조용한 정의(가라앉은 뒤 엔진이 걷을 때 처치 연출을 내지 않는다) */
const sunkDefs = new WeakMap<EnemyDef, EnemyDef>();

/** 우두머리와 함께 가라앉는 곁닭의 정의: 그림(생김새)은 그대로, 걷힐 때 'kill' 연출만 없다. 처치 셈 · onDeath 는 그대로다 */
function sunkDefOf(d: EnemyDef): EnemyDef {
  let c = sunkDefs.get(d);
  if (c === undefined) {
    c = d.quietDeath === true ? d : { ...d, quietDeath: true };
    sunkDefs.set(d, c);
  }
  return c;
}

/**
 * 곁닭(우두머리가 데리고 나온 닭, xp 0)인가. 이 싸움의 우두머리가 쓰러지는 동안 곁닭은 넋을 놓지(X 눈) 않고 함께 엎드린다.
 * 물러나는 법(눕기 · 가라앉기 · 부스러지기 · 걷히기)은 그 우두머리의 death 스크립트가 정하고, 남은 것은 우두머리와 함께 가라앉는다
 */
export function isCompanion(def: EnemyDef): boolean {
  return def.xp === 0;
}

/** 이 정의가 휴전 동안의 곁닭 그림(표시 'down')인가 */
export function truceMarked(def: EnemyDef): boolean {
  return truceBase.has(def);
}

/**
 * 휴전 동안 곁닭의 몸 그림: 우두머리처럼 'down' 표시를 단 생김새를 쓴다. 리그가 stun 을 엎드리기(알은 주저앉기),
 * burrow 를 땅에 가라앉기로 그린다. 휴전이 끝나면(또는 달아나는 중이면) 밑 정의로 돌린다.
 * 방장은 닭 한 틱 끝에, 손님은 복제본의 시계를 돌릴 때 부른다(휴전은 우두머리 상태로 안다)
 */
export function syncTruceLook(w: World, e: SimEnemy): void {
  if (e.boss !== null) return;
  const base = truceBase.get(e.def) ?? e.def;
  let want = base;
  if (w.truce && isCompanion(base) && e.fleeT <= 0) {
    want = markedDefOf(base, 'down');
    // 땅에 가라앉는 중이면(burrow) 걷힐 때 깃이 터지지 않게 한다: 다 잠긴 몸 자리에서 처치 연출이 툭 나지 않는다
    if (e.anim === 'burrow') want = sunkDefOf(want);
    if (!truceBase.has(want)) truceBase.set(want, base);
  }
  if (e.def !== want) e.def = want;
}

/** 곁닭이 우두머리를 따라 가라앉기 시작하는 늦음: 가까운 것부터, 이 거리(px)마다 1초. 아무리 멀어도 MAX 초 안 */
const SINK_FOLLOW_PX = 2400;
const SINK_FOLLOW_MAX = 0.25;

/**
 * 우두머리가 가라앉기 시작하면(쓰러지는 연출 끝의 burrow) 아직 엎드려 있는 곁닭도 가까운 것부터 차례로 함께 가라앉는다.
 * 연출이 끝나 엔진이 남은 닭을 걷을 때 곁닭이 툭 사라지지 않게. death 스크립트가 따로 물린 곁닭(이미 burrow · 걷힘 ·
 * 달아나는 호위)과 깨기 전의 알(공격 'lay')은 건드리지 않는다
 */
function sinkCompanions(w: World, e: SimEnemy): void {
  const t = e.animT;
  for (const o of w.enemies) {
    if (o === e || o.dead || o.boss !== null || o.anim === 'burrow' || o.fleeT > 0 || o.hatchId !== null) continue;
    if (!isCompanion(o.def) || o.crowing) continue;
    if (t + 1e-6 < Math.min(SINK_FOLLOW_MAX, Math.hypot(o.x - e.x, o.y - e.y) / SINK_FOLLOW_PX)) continue;
    o.wantX = 0;
    o.wantY = 0;
    setAnim(o, 'burrow');
    syncTruceLook(w, o);
  }
}

/**
 * 휴전이 시작될 때 남은 닭 하나를 세운다: 걸음을 멈추고 stun 에 든다. 보통 닭은 넋을 놓고(X 눈), 곁닭은 'down' 표시
 * 그림이라 우두머리와 함께 엎드린다(알은 주저앉는다). 그 뒤의 동작은 쓰러지는 연출이 바꾸는 대로 둔다
 * (enemies.ts 는 휴전 동안 동작을 덮지 않는다)
 */
function settleForTruce(o: SimEnemy): void {
  if (o.dead || o.bossRun !== null || o.fleeT > 0 || o.hatchId !== null) return;
  o.wantX = 0;
  o.wantY = 0;
  if (o.crowing) return;
  setAnim(o, 'stun');
}

/**
 * 우두머리가 가라앉기 시작하면 넋을 놓고 있던 보통 닭이 정신을 차리고 달아난다.
 * 곁닭(함께 가라앉는다) · 호위(이미 흩어졌다) · 알은 빼고. 달아나는 닭은 겨눌 수 없고, 쓰러지는 연출이 끝날 때
 * 엔진이 처치로 세며 조용히 걷는다(제풀에 사라지지 않게 달아나는 시간을 넉넉히 준다)
 */
function sendOff(w: World, boss: SimEnemy): void {
  for (const o of w.enemies) {
    if (o === boss || o.dead || o.boss !== null || o.fleeT > 0 || o.hatchId !== null || o.spawnT > 0) continue;
    if (isCompanion(truceBase.get(o.def) ?? o.def)) continue;
    if (o.crowing) endCrow(o);
    o.fleeT = TRUCE_FLEE;
  }
}

/** 덧그림이 읽는다: 이 생김새에 붙은 표시(돌진 전조 · 쓰러지는 중). 없으면 null */
export function bossLookMark(look: ChickenLook): BossLookMark | null {
  return marked.get(look) ?? null;
}

/** 돌진의 전조 중인가: windup 동작이고, 이 우두머리가 깐 돌진 선(선 모양 전조)이 아직 터지지 않았다 */
function charging(w: WorldView, e: Enemy): boolean {
  if (e.anim !== 'windup') return false;
  const zs = w.zones;
  for (let i = 0; i < zs.length; i++) {
    const z = zs[i];
    if (!z.dead && z.team === 1 && z.ownerId === e.id && z.visual === 'telegraph' && z.shape.kind === 'line' && z.age < z.delay) return true;
  }
  return false;
}

/**
 * 우두머리의 몸 그림을 지금 단계에 맞춘다: Enemy.def 를 그 단계의 정의로 갈아 끼운다(그림 말고는 밑 정의와 같다).
 * 그 단계에 look 이 있고 `spawn` 동작 중이면 앞 단계 모습이다(물려받기 · 쓰러짐 연출에서 떨어지는 것은 옛 모습이다).
 * 돌진의 전조 동안과 쓰러지는 동안은 같은 그림에 표시만 붙은 생김새를 쓴다(bossLookMark).
 * 방장은 우두머리 한 틱 끝에 부른다. 손님은 단계 · 동작 · 장판을 받은 뒤에 부르면 같은 그림이 된다
 */
export function syncBossLook(w: WorldView, e: Enemy): void {
  const b = e.boss;
  if (b === null) return;
  const def = Bosses.find(b.defId);
  if (def === undefined) return;
  let ph = Math.max(0, Math.min(def.phases.length - 1, b.phase));
  if (e.anim === 'spawn' && ph > 0 && def.phases[ph]?.look !== undefined) ph--;
  let want = phaseDefOf(def, ph) ?? enemyDefOf(def);
  if (e.hp <= 0) want = markedDefOf(want, 'down');
  else if (charging(w, e)) want = markedDefOf(want, 'charge');
  if (e.def !== want) e.def = want;
}

/** 우두머리 한 틱 (방장). held = 기절·빙결 중 */
export function updateBoss(w: World, e: SimEnemy, held: boolean): void {
  stepBoss(w, e, held);
  syncBossLook(w, e);
}

function stepBoss(w: World, e: SimEnemy, held: boolean): void {
  const run = e.bossRun!;
  const b = e.boss!;
  b.phaseT += DT;
  if (b.barkT > 0) {
    b.barkT -= DT;
    if (b.barkT <= 0) b.bark = null;
  }
  aimBoss(w, e);

  if (run.mode === M_INTRO) {
    b.introT -= DT;
    if (b.introT <= 0) {
      b.introT = 0;
      enterPhase(w, e, 0, true);
    }
    return;
  }
  if (run.dying) {
    run.deathT += DT;
    const mine = w.combat.bossId === e.id;
    if (e.anim === 'burrow' && w.truce && mine) {
      sinkCompanions(w, e);
      sendOff(w, e);
    }
    if (stepGuarded(run, 'death', DEATH_MAX) && run.deathT < DEATH_MAX) return;
    run.script = null;
    run.done = true;
    const slot = run.deathSlot;
    const src = run.deathSrc;
    // 몸은 이미 연출로 쓰러져 가라앉았다: 걷을 때 다시 터지지 않는다(자국은 그림 쪽이 남긴다). 처치 셈 · 낟알은 그대로
    killEnemy(w, e, slot, src, true);
    if (mine) {
      // 우두머리가 쓰러지면 남은 닭도 함께 쓰러진다(처치로 센다). 호위(bossEscort)는 낟알 없이 흩어져 사라진다
      const arr = w.enemies;
      for (let i = 0; i < arr.length; i++) {
        const o = arr[i];
        if (o.dead || o === e) continue;
        if (isEscort(w, o)) vanishEnemy(w, o);
        // 깨기 전의 알(공격 'lay')은 쓰러뜨린 닭이 아니다: 처치 · 낟알로 치지 않는다. 껍데기는 알의 onDeath 가 흩는다
        else if (o.hatchId !== null) expireEnemy(w, o);
        else {
          // 터지지 않고 걷힌다: 함께 가라앉은 곁닭은 소리 없이, 아직 땅 위에 있는 닭은 작은 연기 한 줌으로
          if (o.def.quietDeath !== true && o.anim !== 'burrow') {
            w.emitShared('spawnPoof', o.x, o.y, undefined, (o.def.look.size * o.scale) / 30, undefined, o.id);
          }
          killEnemy(w, o, slot, src, true);
        }
      }
      if (w.truce) w.xpHoldUntil = w.time + XP_HOLD_AFTER;
    }
    return;
  }

  const phases = run.def.phases;
  if (b.phase < phases.length - 1 && e.hp <= run.hpFloor + 1e-6 && run.mode !== M_ENTER) {
    run.script = null;
    enterPhase(w, e, b.phase + 1, false);
    return;
  }
  const cds = run.cds;
  for (let k = 0; k < cds.length; k++) if (cds[k] > 0) cds[k] -= DT;
  if (held) {
    if (!e.crowing) setAnim(e, 'stun');
    return;
  }
  if (e.hasAim && !e.airborne && run.mode !== M_PATTERN && e.faceLockT <= 0) e.facing = e.aimX >= e.x ? 1 : -1;

  switch (run.mode) {
    case M_ENTER:
      if (!stepGuarded(run, 'enter', ENTER_MAX)) {
        dropCrow(w, e);
        b.invuln = guardShut(w, e);
        run.mode = M_REST;
        run.restT = 0.6;
        setAnim(e, 'idle');
      }
      break;
    case M_REST: {
      const ph = phases[b.phase];
      presetMove(w, e, ph.move, ph.speedMul ?? 1);
      setAnim(e, e.animHoldT > 0 ? e.animHold : e.wantX !== 0 || e.wantY !== 0 ? 'walk' : 'idle');
      run.restT -= DT;
      if (run.restT <= 0) {
        const k = pickPattern(w, e);
        if (k < 0) {
          run.restT = 0.4;
          break;
        }
        run.current = k;
        const pat = ph.patterns[k];
        openScript(run, `pattern ${pat.id}`, () => pat.run(run.ctx));
        run.mode = M_PATTERN;
      }
      break;
    }
    case M_PATTERN:
      if (!stepGuarded(run, 'pattern', PATTERN_MAX)) {
        dropCrow(w, e);
        const ph = phases[b.phase];
        const k = run.current;
        // k < 0 은 무늬 사이에 끼워 운 울음(첫닭 흉내)이다: 무늬의 재사용 · "방금 쓴 무늬"를 건드리지 않는다
        if (k >= 0 && k < ph.patterns.length) run.cds[k] = ph.patterns[k].cooldown ?? 0;
        if (k >= 0) run.last = k;
        run.current = -1;
        e.airborne = false;
        if (k >= 0 && owesCrow(w, run)) {
          openScript(run, 'crow', () => flagCrow(run.ctx));
          break;
        }
        run.mode = M_REST;
        run.restT = w.rng.range(ph.rest[0], ph.rest[1]);
        setAnim(e, 'idle');
      }
      break;
  }
}

/** 우두머리의 체력이 다했다: 탄과 장판을 걷고 쓰러지는 연출을 시작한다 */
export function beginBossDeath(w: World, e: SimEnemy, slot: number, src: SourceRef): void {
  const run = e.bossRun!;
  if (run.dying) return;
  const b = e.boss!;
  run.dying = true;
  run.mode = M_DEATH;
  run.deathSlot = slot;
  run.deathSrc = { kind: src.kind, id: src.id };
  b.invuln = true;
  e.hp = 0;
  e.airborne = false;
  // 싸우던 중의 한마디(울타리가 왜 거기 있나 따위)는 쓰러지는 연출 위로 남지 않는다. 연출이 제 말을 하면 그때 다시 단다
  b.bark = null;
  b.barkT = 0;
  if (e.crowing) endCrow(e);
  w.combat.dawn = 0;
  cancelPatterns(w, e);
  if (w.combat.bossId === e.id) {
    // 이 싸움의 우두머리다: 이미 이긴 싸움이다. 연출이 도는 동안 밤손님은 다치지 않고 남은 닭은 굳는다
    w.truce = true;
    cancelAllPatterns(w);
    for (const o of w.enemies) if (o !== e && !o.dead && o.crowing) endCrow(o);
    scatterEscorts(w);
    for (const o of w.enemies) if (o !== e) settleForTruce(o);
  }
  clearEnemyShots(w);
  clearEnemyZones(w);
  // 체력 띠·소리·화면이 한결같이 반응하도록, 손수 짠 연출이 있어도 알림은 똑같이 낸다
  w.emitShared('bossDeath', e.x, e.y, undefined, run.def.look.size / 30, undefined, e.id, undefined, run.def.id);
  setAnim(e, 'stun');
  const custom = run.def.death;
  if (custom !== undefined) openScript(run, 'death', () => custom(run.ctx));
  else run.script = pause(1.5);
  run.scriptWait = 0;
  // 감시 시계를 새로 잰다: 긴 무늬 도중에 쓰러졌으면 그 무늬가 돈 시간이 남아 연출을 첫 틱에 끊는다
  run.scriptT = 0;
}
