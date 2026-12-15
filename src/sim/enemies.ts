/**
 * 닭: 생성, 걸음새, 무리 속 거리 두기, 공격 상태 기계(전조 → 실행 → 굳음 → 재사용), 울음, 닿는 피해.
 * 판단과 이동은 방장에서만 돈다. 닿는 피해는 어느 기기에서든 "이 기기의 밤손님"에 대해 돈다.
 */
import { TAU } from '@/core/math';
import type { Anim } from '@/render/look';
import { P } from '@/render/palette';
import { Enemies } from './registry';
import { DT } from './types';
import type { AttackSpec, EnemyDef, MoveSpec, SpawnOpts, StatusApply } from './types';
import { SB_FREEZE, SB_STUN, ST_CROW, ST_EXEC, ST_MOVE, ST_RECOVER, ST_WINDUP } from './internal';
import type { SimEnemy } from './internal';
import { clampToArena, pushOutOfProps } from './arena';
import { applyStatus, BY_SELF, calm, hurtPlayer, killEnemy, SRC_ENV, strikePlayers, tickStatuses, vanishEnemy } from './damage';
import { applyAffix, joinFlock } from './flocks';
import { Affixes } from './registry';
import { patternTime, startPattern } from './patterns';
import { hitProp } from './projectiles';
import { createEnemyZone, CROW_RING_MIN } from './zones';
import { isCompanion, syncTruceLook, truceMarked, updateBoss } from './boss';
import { directorOnCrow } from './director';
import { devWarn } from './dev';
import { hasFlag } from './mods';
import type { World } from './world';
import { crowerHpMul } from './run/scaling';

export const MIN_WINDUP = 0.35;
const KDECAY = Math.exp(-8 * DT);
const IDECAY = Math.exp(-5 * DT);
const SEP_SPEED = 120;
const HOP_TIME = 0.26;
const TAUNT_RANGE = 260;
const TOUCH_LOCKOUT = 0.5;
const DEFAULT_SPAWN_T = 0.6;
const CROW_BUFF_TIME = 4;
const DAWN_SWEEP_TIME = 0.5;
const COS60 = 0.5;
const SIN60 = 0.8660254;
/** 알: 깨기 직전 흔들리는 시간, 갓 낳은 알이 맞지 않는 시간, 기본 체력 몫 */
const EGG_WOBBLE = 0.5;
const EGG_SPAWN_T = 0.2;
const EGG_HP_SHARE = 0.3;
/** 직접 쓴 공격(script)이 이보다 오래 끝나지 않으면 엔진이 끊는다 */
export const SCRIPT_CAP = 30;
/**
 * 새벽 그을음(dawnLingers, 깊이 12): 울음이 끝까지 울린 자리에 남는 닭의 장판.
 * 원 110(우두머리 160) · 5초 · 초당 피해 12(싸움의 피해 배율을 곱한다) · 처음 0.45초는 피해 없는 전조(닭의 장판 하한). 맞는 쪽 kind 는 'zone'.
 * 피해는 1초에 한 번 12 다 — 맞은 뒤 무적(0.6초)보다 간격이 길어야 초당 12 가 그대로 든다.
 */
export const DAWN_LINGER = Object.freeze({ radius: 110, bossRadius: 160, duration: 5, damage: 12, tick: 1, delay: 0.45 });

export function setAnim(e: SimEnemy, anim: Anim): void {
  if (e.anim !== anim) {
    e.anim = anim;
    e.animT = 0;
  }
}

/** 닭 객체를 만들어 월드에 넣는다. 배율·무리·수식어는 부르는 쪽이 정한다 */
export function makeEnemy(w: World, def: EnemyDef, x: number, y: number, hp: number, spawnT: number, elite: boolean): SimEnemy {
  const attacks = def.attacks !== undefined && def.attacks.length > 0 ? def.attacks : null;
  const cds: number[] = [];
  if (attacks !== null) for (const a of attacks) cds.push(a.warmup ?? w.rng.range(0.8, 2.4));
  const e: SimEnemy = {
    id: w.newId(),
    x,
    y,
    px: x,
    py: y,
    vx: 0,
    vy: 0,
    radius: def.radius,
    defId: def.id,
    def,
    kx: 0,
    ky: 0,
    facing: x > 0 ? -1 : 1,
    hp,
    maxHp: hp,
    anim: 'spawn',
    animT: 0,
    flockId: -1,
    rank: 0,
    leader: false,
    promotions: 0,
    affixes: [],
    elite,
    boss: null,
    statuses: {},
    targetId: -1,
    spawnT,
    crow: 0,
    flashT: 0,
    dotT: 0,
    lockImmune: 0,
    scale: 1,
    flying: def.flying === true,
    dead: false,
    auth: w.isHost,
    data: {},
    mass: def.mass ?? 1,
    baseSpeed: def.speed * w.speedMul,
    dmgMul: 1,
    wantX: 0,
    wantY: 0,
    ix: 0,
    iy: 0,
    attacks,
    cds,
    state: ST_MOVE,
    stateT: 0,
    atk: 0,
    atkAngle: 0,
    atkX: 0,
    atkY: 0,
    atkHit: 0,
    fromX: x,
    fromY: y,
    script: null,
    scriptWait: 0,
    teleZone: null,
    touchCd: 0,
    afflicted: 0,
    burnAcc: 0,
    poisonAcc: 0,
    chillImmune: 0,
    buffT: 0,
    buffMul: 1,
    phase: w.rng.next() * TAU,
    moveT: 0,
    moveA: 0,
    moveS: 0,
    avoidT: 0,
    avoidDir: 1,
    sepX: 0,
    sepY: 0,
    crowing: false,
    crowRate: 0,
    crowRadius: 0,
    crowDamage: 0,
    crowBuff: 0,
    crier: false,
    fleeT: 0,
    affixDefs: [],
    bossRun: null,
    lastHitSlot: -1,
    flock: null,
    emitting: 0,
    summonerId: -1,
    hasAim: false,
    aimX: 0,
    aimY: 0,
    taunt: null,
    airborne: false,
    bumped: false,
    hatchId: null,
    hatchT: 0,
    resistT: 0,
    scriptT: 0,
    animHold: 'idle',
    animHoldT: 0,
    faceLockT: 0,
    leaderGen: 0,
  };
  w.enemies.push(e);
  w.enemyById.set(e.id, e);
  w.liveEnemies++;
  return e;
}

/** 우는 닭: 울음 공격을 가진 정예 아닌 닭. 정예의 울음은 체력이 커서 쏘아 끊기보다 고리 밖으로 나가는 것이 기본이다 */
function isCrower(def: EnemyDef): boolean {
  if (def.tier === 'elite' || def.attacks === undefined) return false;
  for (const a of def.attacks) if (a.kind === 'crow') return true;
  return false;
}

/**
 * 그 싸움에서 이 닭의 체력 배율 상한. 우는 닭이면 crowerHpMul(scaling.ts CROWER_HP), 아니면 Infinity.
 * 울음 규칙: 우는 닭은 그 경의 공정한 구성이 울음 안에 잡아 끊을 수 있는 체력을 넘지 않는다.
 */
export function crowerCap(w: World, defId: string): number {
  const spec = w.spec;
  if (spec === null || !isCrower(Enemies.get(defId))) return Infinity;
  return crowerHpMul(spec.act, spec.nodeIndex, spec.mods, w.players.length);
}

/**
 * 닭 한 마리를 내보낸다 (방장). 한도(maxEnemies)를 넘으면 null.
 * 체력에는 길목 배율(우는 닭은 crowerCap 을 넘지 않게)과 opts.hpMul 이, 속도에는 속도 배율이 곱해진다.
 */
export function spawnEnemy(w: World, defId: string, x: number, y: number, opts?: SpawnOpts): SimEnemy | null {
  if (!w.isHost || w.liveEnemies >= w.maxEnemies) return null;
  const def = Enemies.get(defId);
  const hp = def.hp * Math.min(w.hpMul, crowerCap(w, defId)) * (opts?.hpMul ?? 1);
  const e = makeEnemy(w, def, x, y, hp, opts?.spawnT ?? DEFAULT_SPAWN_T, opts?.elite ?? def.tier === 'elite');
  if (!e.flying) pushOutOfProps(w, e, e.radius);
  clampToArena(w.arena, e, e.radius);
  e.px = e.x;
  e.py = e.y;
  if (opts?.flockId !== undefined) {
    const f = w.flocks.find((q) => q.id === opts.flockId);
    if (f) joinFlock(f, e);
  }
  if (opts?.affixes) {
    for (const id of opts.affixes) {
      const a = Affixes.find(id);
      if (a) applyAffix(w, e, a);
    }
  }
  w.emitShared('spawnPoof', e.x, e.y, undefined, def.look.size / 30, undefined, e.id);
  if (def.onSpawn !== undefined) def.onSpawn(e, w.ectx);
  announceSpawn(w, e);
  return e;
}

/**
 * 함께하기: 새로 나온 닭을 다른 기기에 알린다.
 * 내보낸 뒤 같은 틱 안에 무리·대장·수식어가 정해지는 닭은 그 뒤에 한 번 더 부른다 — 아직 보내지 않은 편지를 고쳐 쓴다.
 */
export function announceSpawn(w: World, e: SimEnemy): void {
  if (!w.outbox.enabled) return;
  const list = w.outbox.enemySpawns;
  const n = {
    id: e.id,
    defId: e.defId,
    boss: e.boss !== null,
    x: e.x,
    y: e.y,
    maxHp: e.maxHp,
    flockId: e.flockId,
    rank: e.rank,
    leader: e.leader,
    elite: e.elite,
    affixes: e.affixes.slice(),
    scale: e.scale,
    spawnT: e.spawnT,
    ...(e.hatchId !== null ? { egg: e.hatchId } : null),
  };
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].id === e.id) {
      list[i] = n;
      return;
    }
  }
  list.push(n);
}

/**
 * 닭의 근접 판정. 피해에 길목 위협 배율과 수식어 배율을 곱해 이 기기의 밤손님을 때리고,
 * 함께하기라면 다른 기기도 같은 판정을 하도록 알린다. 맞은 슬롯 비트를 돌려준다.
 */
export function strike(
  w: World,
  e: SimEnemy | null,
  x: number,
  y: number,
  r: number,
  damage: number,
  status: readonly StatusApply[] | null,
  skip = 0,
  announce = true,
  touchOff = false,
): number {
  const dmg = damage * w.threat * (e !== null ? e.dmgMul : 1);
  const id = e !== null ? e.id : -1;
  const defId = e !== null ? e.defId : null;
  if (announce && w.outbox.enabled) {
    w.outbox.strikes.push({
      x,
      y,
      r,
      damage: dmg,
      status: status ? status.map((s) => ({ id: s.id, power: s.power, duration: s.duration, stacks: s.stacks ?? 0 })) : null,
      attackerId: id,
      attacker: defId,
      ...(touchOff ? { touchOff: true } : null),
    });
  }
  return strikePlayers(w, x, y, r, dmg, status, id, defId, skip);
}

// ── 표적 ────────────────────────────────────────────────────────────────────

function acquire(w: World, e: SimEnemy): void {
  let best = -1;
  let bd = Infinity;
  const ps = w.players;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (!p.alive || p.downed) continue;
    const d = (p.x - e.x) * (p.x - e.x) + (p.y - e.y) * (p.y - e.y);
    if (d < bd) {
      bd = d;
      best = p.slot;
    }
  }
  e.targetId = best;
  e.taunt = null;
  const taunts = w.taunts;
  if (taunts.length > 0) {
    let td = Infinity;
    for (let i = 0; i < taunts.length; i++) {
      const a = taunts[i];
      if (a.dead) continue;
      const range = a.def.tauntRange ?? TAUNT_RANGE;
      const d = (a.x - e.x) * (a.x - e.x) + (a.y - e.y) * (a.y - e.y);
      if (d >= td || d >= range * range) continue;
      if (a.def.tauntFilter !== undefined && !a.def.tauntFilter(e)) continue;
      td = d;
      e.taunt = a;
    }
  }
}

function refreshAim(w: World, e: SimEnemy): void {
  const t = e.taunt;
  if (t !== null) {
    if (!t.dead) {
      e.aimX = t.x;
      e.aimY = t.y;
      e.hasAim = true;
      return;
    }
    e.taunt = null;
  }
  const p = e.targetId >= 0 ? w.bySlot[e.targetId] : null;
  if (p && p.alive && !p.downed) {
    e.aimX = p.x;
    e.aimY = p.y;
    e.hasAim = true;
  } else {
    e.hasAim = false;
    e.targetId = -1;
  }
}

// ── 걸음새 ──────────────────────────────────────────────────────────────────

function wander(w: World, e: SimEnemy, sp: number): void {
  e.moveT -= DT;
  if (e.moveT <= 0) {
    e.moveA = w.rng.angle();
    e.moveT = w.rng.range(0.9, 2.2);
  }
  e.wantX = Math.cos(e.moveA) * sp;
  e.wantY = Math.sin(e.moveA) * sp;
}

/** 걸음새 기본형대로 이번 틱의 이동 의도를 정한다 (닭·우두머리 공용) */
export function presetMove(w: World, e: SimEnemy, m: MoveSpec, mul: number): void {
  const sp = w.speedOf(e) * mul;
  if (m.kind === 'static') return;
  if (!e.hasAim || m.kind === 'wander') {
    wander(w, e, sp * 0.5);
    return;
  }
  const dx = e.aimX - e.x;
  const dy = e.aimY - e.y;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d;
  const uy = dy / d;
  switch (m.kind) {
    case 'chase':
      if (d > 6) {
        e.wantX = ux * sp;
        e.wantY = uy * sp;
      }
      break;
    case 'swarm': {
      const j = (m.jitter ?? 0.6) * Math.sin(w.time * 3.1 + e.phase);
      const vx = ux - uy * j;
      const vy = uy + ux * j;
      const l = Math.hypot(vx, vy) || 1;
      e.wantX = (vx / l) * sp;
      e.wantY = (vy / l) * sp;
      break;
    }
    case 'keepRange':
      if (d < m.min) {
        e.wantX = -ux * sp;
        e.wantY = -uy * sp;
      } else if (d > m.max) {
        e.wantX = ux * sp;
        e.wantY = uy * sp;
      } else if (m.strafe === true) {
        const dir = e.phase > Math.PI ? 1 : -1;
        e.wantX = -uy * dir * sp * 0.7;
        e.wantY = ux * dir * sp * 0.7;
      }
      break;
    case 'orbit': {
      const err = (d - m.radius) / 80;
      const k = err > 1 ? 1 : err < -1 ? -1 : err;
      const dir = e.phase > Math.PI ? 1 : -1;
      const t = 1 - Math.abs(k) * 0.6;
      const vx = -uy * dir * t + ux * k;
      const vy = ux * dir * t + uy * k;
      const l = Math.hypot(vx, vy) || 1;
      e.wantX = (vx / l) * sp;
      e.wantY = (vy / l) * sp;
      break;
    }
    case 'hop':
      if (e.moveS > 0) {
        e.moveS -= DT;
        const hs = (m.dist / HOP_TIME) * (sp / (e.baseSpeed || 1));
        e.wantX = Math.cos(e.moveA) * hs;
        e.wantY = Math.sin(e.moveA) * hs;
      } else {
        e.moveT -= DT;
        if (e.moveT <= 0) {
          e.moveA = Math.atan2(dy, dx) + w.rng.range(-0.25, 0.25);
          e.moveS = HOP_TIME;
          e.moveT = m.interval * w.rng.range(0.85, 1.15);
        }
      }
      break;
    case 'zigzag': {
      const side = Math.sin(((w.time + e.phase) / m.period) * TAU) >= 0 ? 1 : -1;
      const lat = m.width / (m.period * 0.5);
      const vx = ux * sp - uy * side * lat;
      const vy = uy * sp + ux * side * lat;
      const l = Math.hypot(vx, vy) || 1;
      e.wantX = (vx / l) * sp;
      e.wantY = (vy / l) * sp;
      break;
    }
    case 'flee':
      e.wantX = -ux * sp;
      e.wantY = -uy * sp;
      break;
    case 'ambush':
      if (e.moveS === 0) {
        if (d < m.wake) e.moveS = 1;
      } else if (d > 6) {
        e.wantX = ux * sp * 1.25;
        e.wantY = uy * sp * 1.25;
      }
      break;
  }
}

// ── 공격 ────────────────────────────────────────────────────────────────────

function summoned(w: World, e: SimEnemy): number {
  let n = 0;
  const arr = w.enemies;
  for (let i = 0; i < arr.length; i++) if (!arr[i].dead && arr[i].summonerId === e.id) n++;
  return n;
}

function fits(w: World, e: SimEnemy, a: AttackSpec, d: number): boolean {
  const r = a.range;
  if (r !== undefined && (d < r[0] || d > r[1])) return false;
  switch (a.kind) {
    case 'charge':
      return r !== undefined || (d > 70 && d <= a.dist * 0.9);
    case 'leap':
      return r !== undefined || (d > 80 && d <= (a.maxDist ?? 320));
    case 'slam':
      return r !== undefined || d <= a.radius * 0.8;
    case 'burst':
      return r !== undefined || d <= a.radius * 0.7;
    case 'shoot':
      return r !== undefined || d <= 640;
    case 'summon':
      return summoned(w, e) + a.count <= (a.max ?? 8);
    case 'lay':
      return summoned(w, e) < (a.max ?? 4);
    default:
      return true;
  }
}

function chooseAttack(w: World, e: SimEnemy): void {
  if (!e.hasAim) return;
  const attacks = e.attacks!;
  const cds = e.cds;
  const d = Math.hypot(e.aimX - e.x, e.aimY - e.y);
  let total = 0;
  for (let k = 0; k < attacks.length; k++) {
    if (cds[k] > 0) continue;
    if (fits(w, e, attacks[k], d)) total += attacks[k].weight ?? 1;
  }
  if (total <= 0) return;
  let r = w.rng.next() * total;
  for (let k = 0; k < attacks.length; k++) {
    if (cds[k] > 0) continue;
    const a = attacks[k];
    if (!fits(w, e, a, d)) continue;
    r -= a.weight ?? 1;
    if (r < 0) {
      startWindup(w, e, k);
      return;
    }
  }
}

function telegraph(w: World, e: SimEnemy, a: AttackSpec, windup: number): void {
  switch (a.kind) {
    case 'charge':
      e.teleZone = createEnemyZone(
        w,
        e,
        {
          x: e.x,
          y: e.y,
          angle: e.atkAngle,
          shape: { kind: 'line', len: a.dist, width: a.width ?? e.radius * 2 + 6 },
          visual: 'telegraph',
          delay: windup,
          duration: 0,
          damage: 0,
        },
        true,
      );
      break;
    case 'leap': {
      const max = a.maxDist ?? 320;
      let dx = e.aimX - e.x;
      let dy = e.aimY - e.y;
      const d = Math.hypot(dx, dy);
      if (d > max) {
        dx = (dx / d) * max;
        dy = (dy / d) * max;
      }
      e.atkX = e.x + dx;
      e.atkY = e.y + dy;
      const hw = w.arena.w / 2 - e.radius;
      const hh = w.arena.h / 2 - e.radius;
      e.atkX = e.atkX < -hw ? -hw : e.atkX > hw ? hw : e.atkX;
      e.atkY = e.atkY < -hh ? -hh : e.atkY > hh ? hh : e.atkY;
      e.teleZone = createEnemyZone(
        w,
        null,
        { x: e.atkX, y: e.atkY, shape: { kind: 'circle', r: a.radius }, visual: 'telegraph', delay: windup + a.airtime, duration: 0, damage: 0 },
        true,
      );
      break;
    }
    case 'slam':
      e.teleZone = createEnemyZone(
        w,
        e,
        { x: e.x, y: e.y, shape: { kind: 'circle', r: a.radius }, visual: 'telegraph', delay: windup, duration: 0, damage: 0, follow: true },
        true,
      );
      break;
    case 'burst':
      e.teleZone = createEnemyZone(
        w,
        e,
        { x: e.x, y: e.y, shape: { kind: 'circle', r: a.radius }, visual: 'telegraph', delay: windup + a.fuse, duration: 0, damage: 0, follow: true },
        true,
      );
      break;
    default:
      break;
  }
}

function startWindup(w: World, e: SimEnemy, k: number): void {
  const a = e.attacks![k];
  const windup = Math.max(MIN_WINDUP, a.windup);
  e.atk = k;
  e.state = ST_WINDUP;
  e.stateT = windup;
  e.atkHit = 0;
  e.atkAngle = Math.atan2(e.aimY - e.y, e.aimX - e.x);
  e.atkX = e.aimX;
  e.atkY = e.aimY;
  if (e.faceLockT <= 0) e.facing = e.aimX >= e.x ? 1 : -1;
  setAnim(e, 'windup');
  telegraph(w, e, a, windup);
}

function finishAttack(e: SimEnemy): void {
  const a = e.attacks !== null ? e.attacks[e.atk] : undefined;
  if (a !== undefined) {
    e.cds[e.atk] = a.cooldown;
    e.stateT = a.recover ?? 0.3;
  } else {
    e.stateT = 0.3;
  }
  e.state = ST_RECOVER;
  e.script = null;
  e.airborne = false;
  e.teleZone = null;
  setAnim(e, 'idle');
}

/** 울음을 모으기 시작한다: 머리 위 게이지(e.crow)와 바닥의 자라는 고리 */
export function beginCrow(w: World, e: SimEnemy, charge: number, radius: number, damage: number, buff: number): void {
  e.crowing = true;
  e.crow = 0.001;
  e.crowRate = w.mods.crowSpeed / Math.max(0.2, charge);
  e.crowRadius = radius;
  e.crowDamage = damage;
  e.crowBuff = buff;
  setAnim(e, 'crow');
  w.emitShared('crowCharge', e.x, e.y, undefined, radius, undefined, e.id);
  // 고리는 게이지만큼 자라고, 전조의 "차오름"도 게이지를 따른다 (zones.ts 가 e.crow 를 읽어 맞춘다)
  e.teleZone = createEnemyZone(
    w,
    e,
    {
      x: e.x,
      y: e.y,
      shape: { kind: 'ring', r: CROW_RING_MIN, width: 10 },
      visual: 'telegraph',
      delay: Math.max(0.2, charge),
      duration: 0,
      damage: 0,
      follow: true,
    },
    true,
    Math.max(CROW_RING_MIN, radius),
  );
}

/** 울음 게이지를 한 틱 올린다. 다 찼으면 true */
export function chargeCrow(e: SimEnemy): boolean {
  e.crow += e.crowRate * DT;
  return e.crow >= 1;
}

/** 울음이 끝났거나 끊겼다 */
export function endCrow(e: SimEnemy): void {
  e.crowing = false;
  e.crow = 0;
  if (e.teleZone !== null) {
    e.teleZone.dead = true;
    e.teleZone = null;
  }
}

/** 거짓 새벽: 퍼지는 고리가 훑고 간 밤손님을 태우고, 범위 안의 닭을 북돋운다 */
export function crowRelease(w: World, e: SimEnemy): void {
  const radius = e.crowRadius;
  w.emitShared('crowRelease', e.x, e.y, undefined, radius, undefined, e.id);
  const z = createEnemyZone(
    w,
    e,
    {
      x: e.x,
      y: e.y,
      shape: { kind: 'ring', r: 0, width: 30 },
      visual: 'dawn',
      color: P.dawn,
      delay: 0,
      duration: DAWN_SWEEP_TIME,
      damage: e.crowDamage,
      grow: radius / DAWN_SWEEP_TIME,
    },
    true,
  );
  z.sweep = true;
  if (e.crowBuff > 0) {
    const list = w.acquireList();
    const n = w.grid.query(e.x, e.y, radius, list);
    for (let i = 0; i < n; i++) {
      const o = list[i];
      if (o === e || o.bossRun !== null) continue;
      o.buffT = CROW_BUFF_TIME;
      o.buffMul = 1 + e.crowBuff;
    }
    w.releaseList();
  }
  endCrow(e);
  if (hasFlag(w.mods, 'dawnLingers')) {
    const L = DAWN_LINGER;
    createEnemyZone(
      w,
      e,
      {
        x: e.x,
        y: e.y,
        shape: { kind: 'circle', r: e.bossRun !== null ? L.bossRadius : L.radius },
        visual: 'fire',
        color: P.dawn,
        delay: L.delay,
        // 끝 경계(0.45 + 4초)에 다섯째 틱이 끼지 않게 한 틱 먼저 거둔다: 4초에 꼭 네 번
        duration: L.duration - DT,
        tick: L.tick,
        damage: L.damage * L.tick,
      },
      true,
    );
  }
  directorOnCrow(w, e);
}

function execute(w: World, e: SimEnemy): void {
  const a = e.attacks![e.atk];
  e.state = ST_EXEC;
  setAnim(e, 'attack');
  switch (a.kind) {
    case 'shoot':
      startPattern(w, e, a.pattern);
      e.stateT = patternTime(a.pattern) + 0.15;
      break;
    case 'charge':
      e.stateT = a.dist / Math.max(1, a.speed);
      w.emitShared('dust', e.x, e.y, undefined, 1, e.atkAngle);
      break;
    case 'leap':
      e.fromX = e.x;
      e.fromY = e.y;
      e.stateT = a.airtime;
      e.airborne = true;
      setAnim(e, 'fly');
      break;
    case 'slam':
      strike(w, e, e.x, e.y, a.radius, a.damage, a.status ?? null);
      slamFx(w, e.x, e.y, a.radius);
      e.stateT = 0.12;
      break;
    case 'summon':
      for (let i = 0; i < a.count; i++) {
        const ang = w.rng.angle();
        const r = e.radius + 26 + w.rng.range(0, 30);
        const s = spawnEnemy(w, a.enemy, e.x + Math.cos(ang) * r, e.y + Math.sin(ang) * r, e.flock !== null ? { flockId: e.flock.id } : undefined);
        if (s !== null) s.summonerId = e.id;
      }
      e.stateT = 0.2;
      break;
    case 'crow':
      e.state = ST_CROW;
      beginCrow(w, e, a.charge, a.radius, a.damage, a.buff ?? 0.3);
      break;
    case 'lay': {
      layEgg(w, e, a.enemy, e.x - e.facing * (e.radius + 10), e.y + 4, a.hatch, a.eggHp);
      e.stateT = 0.2;
      break;
    }
    case 'burst':
      e.stateT = a.fuse;
      setAnim(e, 'windup');
      break;
    case 'zone': {
      const at = a.at === 'target' ? { x: e.atkX, y: e.atkY } : { x: e.x, y: e.y };
      createEnemyZone(w, e, { ...a.zone, x: at.x, y: at.y, angle: a.zone.angle ?? e.atkAngle });
      e.stateT = 0.2;
      break;
    }
    case 'script':
      e.scriptWait = 0;
      e.scriptT = 0;
      e.stateT = Infinity;
      try {
        e.script = a.run(e, w.ectx);
      } catch (err) {
        devWarn(`script-throw:${e.defId}`, `[닭] ${e.defId} 의 script 공격이 던졌다. 공격을 끊고 이어 간다`, err);
        finishAttack(e);
      }
      break;
  }
}

// ── 알 ──────────────────────────────────────────────────────────────────────

const eggDefs = new WeakMap<EnemyDef, EnemyDef>();

/**
 * 낳은 알의 정의. 나올 닭의 정의에서 뽑는다(등록하지 않는다).
 * id 는 나올 닭과 같다 — 손님 기기가 같은 정의를 다시 뽑을 수 있게. 그리는 쪽은 look 만 본다.
 */
export function eggDefOf(chick: EnemyDef): EnemyDef {
  let d = eggDefs.get(chick);
  if (d === undefined) {
    const size = Math.max(10, Math.round(chick.look.size * 0.7));
    d = {
      id: chick.id,
      name: { ko: '알' },
      blurb: chick.blurb,
      tier: 'fodder',
      look: { body: 'egg', size, palette: chick.look.palette },
      hp: chick.hp * EGG_HP_SHARE,
      speed: 0,
      radius: Math.max(7, Math.round(size * 0.45)),
      mass: 4,
      touch: 0,
      xp: 0,
      move: { kind: 'static' },
      noLeader: true,
      quietDeath: true,
      onDeath: (e, ctx) => ctx.fx('shell', e.x, e.y, { n: 8, s: size / 22, c: chick.look.palette.body }),
    };
    eggDefs.set(chick, d);
  }
  return d;
}

/**
 * [방장] 알을 낳는다. 알은 맞고 깨지는 닭이다: 체력이 다 닳으면 깨지고(보상 없음), 버티면 hatch 초 뒤 닭이 나온다.
 * 기절·빙결 동안은 깨어나는 시계가 멈춘다.
 */
export function layEgg(w: World, layer: SimEnemy | null, chickId: string, x: number, y: number, hatch: number, eggHp?: number): SimEnemy | null {
  if (!w.isHost || w.liveEnemies >= w.maxEnemies) return null;
  const chick = Enemies.find(chickId);
  if (chick === undefined) {
    devWarn(`lay:${chickId}`, `[닭] 낳을 닭 '${chickId}' 이(가) 등록되어 있지 않다`);
    return null;
  }
  const def = eggDefOf(chick);
  const e = makeEnemy(w, def, x, y, (eggHp ?? chick.hp * EGG_HP_SHARE) * w.hpMul, EGG_SPAWN_T, false);
  pushOutOfProps(w, e, e.radius);
  clampToArena(w.arena, e, e.radius);
  e.px = e.x;
  e.py = e.y;
  e.hatchId = chick.id;
  e.hatchT = Math.max(DEFAULT_SPAWN_T, hatch);
  if (layer !== null) {
    e.summonerId = layer.id;
    e.facing = layer.facing;
  }
  w.emitShared('spawnPoof', e.x, e.y, undefined, def.look.size / 30, undefined, e.id);
  announceSpawn(w, e);
  return e;
}

/** 알이 깨어난다: 알은 보상 없이 비키고 그 자리에 닭이 나온다 (EnemyCtx.hatchNow 도 여기로) */
export function hatchEgg(w: World, e: SimEnemy): void {
  const x = e.x;
  const y = e.y;
  const layer = e.summonerId;
  e.dead = true;
  e.hp = 0;
  w.enemyById.delete(e.id);
  if (e.flock !== null) e.flock.alive--;
  if (w.outbox.enabled) w.outbox.enemyDeaths.push({ id: e.id, slot: -1, kill: null, crowCut: false });
  w.emitShared('shell', x, y, 5, e.def.look.size / 22, undefined, undefined, e.def.look.palette.body);
  const s = spawnEnemy(w, e.hatchId!, x, y, { spawnT: 0.15 });
  if (s !== null) s.summonerId = layer;
}

/** 알의 한 틱: 상태이상, 깨어나는 시계, 밀림 */
function updateEgg(w: World, e: SimEnemy): void {
  tickStatuses(w, e);
  if (e.dead) return;
  const held = (e.afflicted & (SB_STUN | SB_FREEZE)) !== 0;
  if (!held && !w.truce) e.hatchT -= DT;
  if (e.hatchT <= 0) {
    hatchEgg(w, e);
    return;
  }
  setAnim(e, e.hatchT <= EGG_WOBBLE ? 'windup' : 'idle');
  integrate(w, e, true);
}

function slamFx(w: World, x: number, y: number, r: number): void {
  createEnemyZone(w, null, { x, y, shape: { kind: 'circle', r }, visual: 'slam', delay: 0, duration: 0, damage: 0 }, true);
  w.emitShared('dust', x, y, undefined, r / 40);
  w.emitShared('shake', x, y, undefined, Math.min(0.5, r / 300));
}

/** 제너레이터 스크립트를 한 틱 돌린다. 아직 남았으면 true */
export function stepScript(holder: { script: Generator<number, unknown, void> | null; scriptWait: number }): boolean {
  if (holder.script === null) return false;
  if (holder.scriptWait > 0) {
    holder.scriptWait -= DT;
    if (holder.scriptWait > 1e-6) return true;
  }
  const r = holder.script.next();
  if (r.done === true) {
    holder.script = null;
    holder.scriptWait = 0;
    return false;
  }
  const v = r.value as number;
  holder.scriptWait = v > 0 ? v : 0;
  return true;
}

function exec(w: World, e: SimEnemy): void {
  const a = e.attacks![e.atk];
  switch (a.kind) {
    case 'charge': {
      if (e.bumped) {
        // 벽에 들이받으면 제풀에 어지럽다
        w.emitShared('dust', e.x, e.y, undefined, 1.2);
        finishAttack(e);
        applyStatus(w, e, 'stun', 1, 0.6, 0, BY_SELF);
        return;
      }
      e.wantX = Math.cos(e.atkAngle) * a.speed;
      e.wantY = Math.sin(e.atkAngle) * a.speed;
      // 돌진하는 동안 몸통 박치기는 쉰다: 몸이 곧 돌진의 판정이다(먼저 닿아 무적 시간을 주고 돌진을 삼키지 않게)
      bodyIsWeapon(w, e, false);
      const hr = (a.width ?? e.radius * 2) / 2 + 4;
      e.atkHit |= strike(w, e, e.x, e.y, hr, a.damage, null, e.atkHit, (w.tick & 3) === 0 || e.animT <= DT * 1.5, true);
      break;
    }
    case 'leap': {
      const t = 1 - e.stateT / a.airtime;
      const k = t < 0 ? 0 : t > 1 ? 1 : t;
      e.x = e.fromX + (e.atkX - e.fromX) * k;
      e.y = e.fromY + (e.atkY - e.fromY) * k;
      if (e.stateT - DT <= 0) {
        e.x = e.atkX;
        e.y = e.atkY;
        e.airborne = false;
        strike(w, e, e.x, e.y, a.radius, a.damage, null);
        slamFx(w, e.x, e.y, a.radius);
      }
      break;
    }
    case 'burst': {
      bodyIsWeapon(w, e, true);
      if (e.hasAim) {
        const dx = e.aimX - e.x;
        const dy = e.aimY - e.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = w.speedOf(e) * 0.7;
        e.wantX = (dx / d) * sp;
        e.wantY = (dy / d) * sp;
      }
      if (e.stateT - DT <= 0) {
        // quiet: 전조 원만 빌려 쓴 시계(알이 깨어남). 맞히지도 터지지도 않고 쓰러지기만 한다
        if (a.quiet !== true) {
          strike(w, e, e.x, e.y, a.radius, a.damage, a.status ?? null);
          w.emitShared('explode', e.x, e.y, undefined, a.radius);
        }
        e.teleZone = null;
        killEnemy(w, e, -1, SRC_ENV);
        return;
      }
      break;
    }
    case 'script': {
      let more: boolean;
      try {
        more = stepScript(e);
      } catch (err) {
        devWarn(`script-throw:${e.defId}`, `[닭] ${e.defId} 의 script 공격이 던졌다. 공격을 끊고 이어 간다`, err);
        more = false;
      }
      if (more) {
        e.scriptT += DT;
        if (e.scriptT > SCRIPT_CAP) {
          devWarn(`script-cap:${e.defId}`, `[닭] ${e.defId} 의 script 공격이 ${SCRIPT_CAP}초 넘게 끝나지 않아 끊었다`);
          more = false;
        }
      }
      if (!more) {
        finishAttack(e);
        return;
      }
      break;
    }
    default:
      break;
  }
  e.stateT -= DT;
  if (e.stateT <= 0) finishAttack(e);
}

/**
 * 이번 틱 이 닭의 몸통 박치기를 끈다 (touchPlayers 는 닭이 움직인 뒤에 돈다).
 * notify 면 손님 기기에도 판정 없는 알림(r = 0, touchOff)을 4틱마다 보낸다 — 돌진은 판정 알림이 그 몫을 한다.
 */
function bodyIsWeapon(w: World, e: SimEnemy, notify: boolean): void {
  if (e.touchCd < 2 * DT) e.touchCd = 2 * DT;
  if (notify && w.outbox.enabled && ((w.tick & 3) === 0 || e.animT <= DT * 1.5)) {
    w.outbox.strikes.push({ x: e.x, y: e.y, r: 0, damage: 0, status: null, attackerId: e.id, attacker: e.defId, touchOff: true });
  }
}

function think(w: World, e: SimEnemy): void {
  // 표적이 없으면 바로 찾는다 (갓 나온 닭이 몇 틱씩 헤매지 않게). 있으면 가끔만 다시 고른다
  if (e.targetId < 0 || (w.tick + e.id) % 20 === 0) acquire(w, e);
  refreshAim(w, e);
  const cds = e.cds;
  for (let k = 0; k < cds.length; k++) if (cds[k] > 0) cds[k] -= DT;
  switch (e.state) {
    case ST_MOVE: {
      const f = e.flock;
      if (f !== null && f.promoteT > 0 && !e.leader) {
        // 대장을 잃은 무리는 갈 곳을 모른다
        wander(w, e, w.speedOf(e) * 0.45);
      } else {
        presetMove(w, e, e.def.move, 1);
        if (e.attacks !== null && (w.tick + e.id) % 6 === 0) chooseAttack(w, e);
      }
      if (e.state === ST_MOVE) setAnim(e, e.animHoldT > 0 ? e.animHold : e.wantX !== 0 || e.wantY !== 0 ? (e.flying ? 'fly' : 'walk') : 'idle');
      break;
    }
    case ST_WINDUP:
      e.stateT -= DT;
      if (e.stateT <= 0) execute(w, e);
      break;
    case ST_EXEC:
      exec(w, e);
      return;
    case ST_RECOVER:
      e.stateT -= DT;
      if (e.stateT <= 0) e.state = ST_MOVE;
      break;
    case ST_CROW:
      if (chargeCrow(e)) {
        crowRelease(w, e);
        finishAttack(e);
      }
      break;
  }
  if (e.hasAim && e.faceLockT <= 0) e.facing = e.aimX >= e.x ? 1 : -1;
}

// ── 이동 적분 ───────────────────────────────────────────────────────────────

function separate(w: World, e: SimEnemy): void {
  const list = w.sepScratch;
  const n = w.grid.query(e.x, e.y, e.radius * 0.8, list);
  let sx = 0;
  let sy = 0;
  let c = 0;
  for (let k = 0; k < n && c < 6; k++) {
    const o = list[k];
    if (o === e || o.spawnT > 0 || o.airborne) continue;
    let dx = e.x - o.x;
    let dy = e.y - o.y;
    let d2 = dx * dx + dy * dy;
    if (d2 < 0.01) {
      // 완전히 겹쳤으면 id 로 방향을 정한다 (결정적)
      dx = ((e.id * 7919) % 13) - 6;
      dy = ((e.id * 104729) % 11) - 5;
      d2 = dx * dx + dy * dy || 1;
    }
    const d = Math.sqrt(d2);
    const min = (e.radius + o.radius) * 0.9;
    if (d >= min) continue;
    const push = ((min - d) / min) * ((2 * o.mass) / (e.mass + o.mass));
    sx += (dx / d) * push;
    sy += (dy / d) * push;
    c++;
  }
  e.sepX = sx * SEP_SPEED;
  e.sepY = sy * SEP_SPEED;
}

function integrate(w: World, e: SimEnemy, held: boolean): void {
  if (e.airborne) {
    e.vx = (e.x - e.px) / DT;
    e.vy = (e.y - e.py) / DT;
    e.kx = 0;
    e.ky = 0;
    return;
  }
  let vx = e.kx + e.ix;
  let vy = e.ky + e.iy;
  if (!held) {
    let wx = e.wantX;
    let wy = e.wantY;
    if (e.avoidT > 0) {
      e.avoidT -= DT;
      const s = SIN60 * e.avoidDir;
      const rx = wx * COS60 - wy * s;
      wy = wx * s + wy * COS60;
      wx = rx;
    }
    vx += wx;
    vy += wy;
  }
  if (e.bossRun === null) {
    if (((w.tick + e.id) & 1) === 0) separate(w, e);
    vx += e.sepX;
    vy += e.sepY;
  }
  e.x += vx * DT;
  e.y += vy * DT;
  if (e.kx !== 0 || e.ky !== 0) {
    e.kx *= KDECAY;
    e.ky *= KDECAY;
    if (e.kx * e.kx + e.ky * e.ky < 9) {
      e.kx = 0;
      e.ky = 0;
    }
  }
  if (e.ix !== 0 || e.iy !== 0) {
    e.ix *= IDECAY;
    e.iy *= IDECAY;
    if (e.ix * e.ix + e.iy * e.iy < 9) {
      e.ix = 0;
      e.iy = 0;
    }
  }
  e.bumped = false;
  if (!e.flying) {
    const hit = pushOutOfProps(w, e, e.radius);
    if (hit !== null) {
      if (e.bossRun !== null && hit.destructible) {
        // 우두머리는 장독쯤은 밟고 지나간다
        hitProp(w, hit, Infinity);
      } else {
        e.bumped = true;
        if (e.avoidT <= 0 && (e.wantX !== 0 || e.wantY !== 0)) {
          const cross = e.wantX * (e.y - hit.y) - e.wantY * (e.x - hit.x);
          e.avoidDir = cross >= 0 ? 1 : -1;
          e.avoidT = 0.3;
        }
      }
    }
  }
  if (clampToArena(w.arena, e, e.radius)) e.bumped = true;
  e.vx = vx;
  e.vy = vy;
}

function fleeStep(w: World, e: SimEnemy): void {
  // 가장 가까운 밤손님 반대쪽으로 내뺀다
  let ax = 0;
  let ay = 0;
  let bd = Infinity;
  const ps = w.players;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    const d = (p.x - e.x) * (p.x - e.x) + (p.y - e.y) * (p.y - e.y);
    if (d < bd) {
      bd = d;
      ax = p.x;
      ay = p.y;
    }
  }
  const dx = e.x - ax;
  const dy = e.y - ay;
  const d = Math.hypot(dx, dy) || 1;
  const sp = Math.max(160, e.baseSpeed * 2);
  e.wantX = (dx / d) * sp;
  e.wantY = (dy / d) * sp;
  e.facing = dx >= 0 ? 1 : -1;
  setAnim(e, e.flying ? 'fly' : 'walk');
}

/** 닭 전체를 한 틱 전진 (방장) */
export function updateEnemies(w: World): void {
  const arr = w.enemies;
  const n = arr.length;
  const ectx = w.ectx;
  for (let i = 0; i < n; i++) {
    const e = arr[i];
    if (e.dead) continue;
    e.px = e.x;
    e.py = e.y;
    e.animT += DT;
    if (e.flashT > 0) e.flashT -= DT;
    if (e.dotT > 0) e.dotT -= DT;
    if (e.touchCd > 0) e.touchCd -= DT;
    if (e.animHoldT > 0) e.animHoldT -= DT;
    if (e.faceLockT > 0) e.faceLockT -= DT;
    if (e.spawnT > 0) {
      e.spawnT -= DT;
      if (e.spawnT <= 0) {
        e.spawnT = 0;
        setAnim(e, 'idle');
      }
      continue;
    }
    // 이 싸움의 우두머리가 쓰러지는 중(휴전): 남은 닭은 제 생각대로 움직이지 않는다. 걸음은 쓰러지는 연출(death)이
    // 정해 준 것만 받는다 — 우두머리의 틱이 이 닭보다 먼저 돌든 나중에 돌든 한 번씩 걷도록 다 쓴 뒤에 비운다
    const truce = w.truce && e.bossRun === null && e.boss === null;
    if (!truce) {
      e.wantX = 0;
      e.wantY = 0;
    }
    if (e.fleeT > 0) {
      e.fleeT -= DT;
      if (e.fleeT <= 0) {
        vanishEnemy(w, e);
        continue;
      }
      fleeStep(w, e);
      integrate(w, e, false);
      continue;
    }
    if (e.hatchId !== null) {
      updateEgg(w, e);
      continue;
    }
    tickStatuses(w, e);
    if (e.dead) continue;
    if (e.buffT > 0) {
      e.buffT -= DT;
      if (e.buffT <= 0) e.buffMul = 1;
    }
    // 굳어 있는가: 기절·빙결, 또는 이 싸움의 우두머리가 쓰러지는 중(남은 닭은 넋을 놓는다)
    const held = ((e.afflicted & (SB_STUN | SB_FREEZE)) !== 0 || (w.truce && e.bossRun === null)) && !e.airborne;
    if (e.bossRun !== null) {
      updateBoss(w, e, held);
      if (e.dead) continue;
    } else if (held) {
      if (e.state === ST_EXEC && e.attacks !== null && e.attacks[e.atk].kind === 'charge') finishAttack(e);
      // 굳어 있는 동안에는 공격의 시계가 멈춘다. 전조도 함께 멈춰야 한다 —
      // 안 그러면 전조만 먼저 끝나고, 풀린 뒤에 표시 없이 터진다(자폭의 도화선)
      else if (e.state === ST_EXEC && e.teleZone !== null && !e.teleZone.dead) e.teleZone.age -= DT;
      // 휴전 동안 곁닭의 동작은 휴전이 시작될 때 한 번 정했다(settleForTruce). 그 뒤로는 쓰러지는 연출이 바꾼 동작을
      // 덮지 않는다. 보통 닭은 휴전이 끝날 때까지 넋을 놓고 있는다(기절이 풀려도 일어나지 않는다)
      if (!e.crowing && !(truce && isCompanion(e.def))) setAnim(e, 'stun');
    } else {
      think(w, e);
      if (e.dead) continue;
    }
    if (!held) {
      const def = e.def;
      if (def.onTick !== undefined) def.onTick(e, ectx);
      const affixes = e.affixDefs;
      for (let k = 0; k < affixes.length; k++) {
        const fn = affixes[k].onTick;
        if (fn !== undefined) fn(e, ectx);
      }
      if (e.dead) continue;
    }
    integrate(w, e, held && !truce);
    if (truce) {
      e.wantX = 0;
      e.wantY = 0;
      syncTruceLook(w, e);
    } else if (truceMarked(e.def)) syncTruceLook(w, e);
  }
}

/** 손님 기기: 복제본의 시계만 돌린다 (위치는 방장이 보내 준 값) */
export function updateReplicaEnemies(w: World): void {
  const arr = w.enemies;
  for (let i = 0; i < arr.length; i++) {
    const e = arr[i];
    if (e.dead) continue;
    e.animT += DT;
    if (e.flashT > 0) e.flashT -= DT;
    if (e.dotT > 0) e.dotT -= DT;
    if (e.touchCd > 0) e.touchCd -= DT;
    if (e.spawnT > 0) e.spawnT = Math.max(0, e.spawnT - DT);
    // 휴전 동안 곁닭의 몸 그림(눕기 · 가라앉기 · 절): 방장과 같은 규칙으로 이 기기에서 맞춘다 (휴전은 우두머리 상태로 안다)
    if (e.boss === null && (w.truce || truceMarked(e.def))) syncTruceLook(w, e);
  }
}

/** 닿는 피해. 닭의 몸이 이 기기 밤손님의 피격 원과 겹치면 들어간다 (닭마다 0.5초에 한 번) */
export function touchPlayers(w: World): void {
  const ps = w.players;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (!p.local || !p.alive || p.downed || p.iframes > 0) continue;
    const list = w.acquireList();
    const n = w.grid.query(p.x, p.y, p.hurtRadius, list);
    for (let k = 0; k < n; k++) {
      const e = list[k];
      if (e.spawnT > 0 || e.fleeT > 0 || e.touchCd > 0 || e.airborne || calm(w, e)) continue;
      if ((e.afflicted & (SB_STUN | SB_FREEZE)) !== 0) continue;
      const touch = e.def.touch;
      if (touch <= 0) continue;
      if (hurtPlayer(w, p, touch * w.threat * e.dmgMul, e.id, e.defId, e.x, e.y, null, false, 'touch')) {
        e.touchCd = TOUCH_LOCKOUT;
        break;
      }
    }
    w.releaseList();
  }
}

export function sweepEnemies(w: World): void {
  const arr = w.enemies;
  let k = 0;
  let targets = 0;
  for (let i = 0; i < arr.length; i++) {
    const e = arr[i];
    if (e.dead) {
      e.flock = null;
      e.taunt = null;
      e.teleZone = null;
      e.script = null;
      continue;
    }
    // 쓰러지는 중(휴전 · 체력이 다한 우두머리)인 닭은 겨눌 것이 아니다: 남은 것이 그뿐이면 재주가 나가지 않는다
    if (e.spawnT <= 0 && e.fleeT <= 0 && !calm(w, e)) targets++;
    arr[k++] = e;
  }
  arr.length = k;
  w.liveEnemies = k;
  w.targets = targets;
}
