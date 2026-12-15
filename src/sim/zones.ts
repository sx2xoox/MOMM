/**
 * 장판. 전조(age < delay) 동안은 아무 일도 없고, 그 뒤 한 번 터지거나(duration 0) 주기적으로 피해를 준다.
 *  - 밤손님의 장판(team 0)은 만든 기기에서만 닭을 때린다. 피해는 맞는 순간의 스탯으로 셈한다.
 *  - 닭의 장판(team 1)은 어느 기기에서든 "이 기기의 밤손님"만 때린다. 전조는 최소 0.45초.
 *
 * 고리(ring)의 r 은 바깥 반지름이고, 띠는 안쪽으로 width 만큼이다.
 */
import { angleDiff, distToSegment2 } from '@/core/math';
import { DT } from './types';
import type { HitSpec, StatusApply, ZoneShape, ZoneSpec } from './types';
import type { SimEnemy, SimZone } from './internal';
import { damageEnemy, F_RAW, hurtPlayer, playerHit } from './damage';
import { hitProp } from './projectiles';
import type { NetZone } from './net';
import type { PlayerCtxImpl } from './ctx';
import type { World } from './world';

export const MIN_ENEMY_ZONE_DELAY = 0.45;
const FIELD_EVERY = 0.15;
const LINGER = 0.25;

const ENV_SOURCE = Object.freeze({ kind: 'env' as const, id: 'world' });
const zoneHit: HitSpec = { damage: 0 };
const fieldStatus: StatusApply[] = [{ id: 'slow', power: 0, duration: 0.4 }];
const fieldHit: HitSpec = { damage: 0 };

/**
 * 우두머리가 쓰러져도 제 수명대로 꺼지는 닭의 장판(ZoneSpec.outlive). 걷을 때(clearEnemyZones) 그림만 남기고 힘을 뺀다.
 * SimZone 의 모양은 그대로 두고 여기 따로 적는다
 */
const outliving = new WeakSet<SimZone>();

function copyShape(s: ZoneShape, scale: number): ZoneShape {
  switch (s.kind) {
    case 'circle':
      return { kind: 'circle', r: s.r * scale };
    case 'ring':
      return { kind: 'ring', r: s.r * scale, width: s.width };
    case 'rect':
      return { kind: 'rect', w: s.w * scale, h: s.h * scale };
    case 'cone':
      return { kind: 'cone', r: s.r * scale, arc: s.arc };
    case 'line':
      return { kind: 'line', len: s.len * scale, width: s.width * scale };
  }
}

function make(w: World, team: 0 | 1, ownerId: number, auth: boolean, spec: ZoneSpec, scale: number): SimZone {
  const z: SimZone = {
    id: w.newId(),
    team,
    ownerId,
    auth,
    x: spec.x,
    y: spec.y,
    angle: spec.angle ?? 0,
    shape: copyShape(spec.shape, scale),
    visual: spec.visual,
    color: spec.color ?? null,
    age: 0,
    delay: spec.delay ?? 0,
    duration: spec.duration,
    pulse: 0,
    dead: false,
    damage: spec.damage,
    element: spec.element ?? 'phys',
    status: spec.status ?? null,
    knockback: spec.knockback ?? 0,
    tickEvery: spec.tick ?? 0.5,
    tickAcc: 0,
    follow: spec.follow === true,
    grow: spec.grow ?? 0,
    pull: spec.pull ?? 0,
    slow: spec.slow ?? 0,
    source: ENV_SOURCE,
    ctx: null,
    noProc: false,
    burst: false,
    linger: 0,
    swept: 0,
    sweep: false,
    fieldAcc: 0,
    anchor: null,
    attacker: null,
    gauge: 0,
    gaugeSeen: false,
    lobTell: false,
    envDamage: 0,
    envSlot: -1,
    envSource: null,
  };
  w.zones.push(z);
  return z;
}

function netZone(z: SimZone): NetZone {
  return {
    id: z.id,
    team: z.team,
    ownerId: z.ownerId,
    x: z.x,
    y: z.y,
    angle: z.angle,
    shape: { ...z.shape },
    visual: z.visual,
    color: z.color,
    delay: z.delay,
    duration: z.duration,
    tick: z.tickEvery,
    damage: z.team === 1 ? z.damage : 0,
    status: z.team === 1 && z.status ? z.status.map((s) => ({ id: s.id, power: s.power, duration: s.duration, stacks: s.stacks ?? 0 })) : null,
    follow: z.follow,
    grow: z.grow,
    slow: z.team === 1 ? z.slow : 0,
    sweep: z.sweep,
    attacker: z.attacker,
    gauge: z.gauge > 0 ? z.gauge : undefined,
    outlive: outliving.has(z) || undefined,
  };
}

/** 울음의 전조 고리가 처음 나타날 때의 반지름 */
export const CROW_RING_MIN = 10;

/** 밤손님의 장판. 크기에 area, 지속에 duration 스탯이 곱해진다(raw 면 그대로) */
export function createPlayerZone(w: World, ctx: PlayerCtxImpl, spec: ZoneSpec): SimZone {
  const st = ctx.player.stats;
  const raw = spec.raw === true;
  const z = make(w, 0, ctx.player.slot, true, spec, raw ? 1 : st.get('area'));
  if (!raw && z.duration > 0) z.duration *= st.get('duration');
  z.source = ctx.source;
  z.ctx = ctx;
  z.noProc = w.hookDepth > 0;
  if (w.outbox.enabled) w.outbox.zones.push(netZone(z));
  return z;
}

/**
 * 닭의 장판 (방장). 피해에는 길목 위협 배율이 곱해진다.
 * engine = true 는 엔진이 스스로 까는 장판(전조 표시, 거짓 새벽)으로, 전조 최소 시간을 따로 강제하지 않는다.
 */
export function createEnemyZone(w: World, e: SimEnemy | null, spec: ZoneSpec, engine = false, gauge = 0, attacker: string | null = null): SimZone {
  const z = make(w, 1, e !== null ? e.id : -1, true, spec, 1);
  if (!engine && z.delay < MIN_ENEMY_ZONE_DELAY) z.delay = MIN_ENEMY_ZONE_DELAY;
  z.damage = spec.damage * w.threat * (e !== null ? e.dmgMul : 1);
  // 닭이 없는 장판(소품의 터짐)은 attacker 로 무엇에 맞았는지 남긴다(쓰러진 밤손님의 killedBy)
  if (attacker !== null) z.attacker = attacker;
  if (spec.outlive === true) outliving.add(z);
  if (e !== null) {
    z.attacker = e.defId;
    if (z.follow) z.anchor = e;
    // 울음의 전조 고리(gauge > 0)는 시간이 아니라 그 닭의 게이지를 따른다
    if (gauge > 0 && z.follow) z.gauge = gauge;
  }
  if (w.outbox.enabled) w.outbox.enemyZones.push(netZone(z));
  return z;
}

/** 다른 기기가 만든 장판의 복제본. 닭의 장판이면 이 기기의 밤손님을 때린다 */
export function createReplicaZone(w: World, n: NetZone): SimZone {
  const z = make(
    w,
    n.team,
    n.ownerId,
    false,
    {
      x: n.x,
      y: n.y,
      angle: n.angle,
      shape: n.shape,
      visual: n.visual,
      color: n.color ?? undefined,
      delay: n.delay,
      duration: n.duration,
      tick: n.tick,
      damage: n.damage,
      follow: n.follow,
      grow: n.grow,
      slow: n.slow,
    },
    1,
  );
  z.id = n.id;
  z.status = n.status;
  z.sweep = n.sweep;
  z.attacker = n.attacker;
  if (n.team === 1 && n.follow) z.anchor = w.enemyById.get(n.ownerId) ?? null;
  if (z.anchor !== null && n.gauge !== undefined && n.gauge > 0) z.gauge = n.gauge;
  return z;
}

/** 반지름 r 인 원이 장판 모양과 겹치는가 */
export function inZone(z: SimZone, x: number, y: number, r: number): boolean {
  const s = z.shape;
  const dx = x - z.x;
  const dy = y - z.y;
  switch (s.kind) {
    case 'circle': {
      const rr = s.r + r;
      return dx * dx + dy * dy <= rr * rr;
    }
    case 'ring': {
      const d = Math.sqrt(dx * dx + dy * dy);
      return d - r <= s.r && d + r >= s.r - s.width;
    }
    case 'rect': {
      const c = Math.cos(z.angle);
      const sn = Math.sin(z.angle);
      const lx = dx * c + dy * sn;
      const ly = -dx * sn + dy * c;
      return Math.abs(lx) <= s.w / 2 + r && Math.abs(ly) <= s.h / 2 + r;
    }
    case 'cone': {
      const d2 = dx * dx + dy * dy;
      const rr = s.r + r;
      if (d2 > rr * rr) return false;
      const d = Math.sqrt(d2);
      if (d <= r) return true;
      const off = Math.abs(angleDiff(z.angle, Math.atan2(dy, dx)));
      return off <= s.arc / 2 + Math.asin(Math.min(1, r / d));
    }
    case 'line': {
      const ex = z.x + Math.cos(z.angle) * s.len;
      const ey = z.y + Math.sin(z.angle) * s.len;
      const rr = s.width / 2 + r;
      return distToSegment2(x, y, z.x, z.y, ex, ey) <= rr * rr;
    }
  }
}

function applyToEnemies(w: World, z: SimZone, field: boolean): void {
  const ctx = z.ctx;
  if (ctx === null) return;
  const s = z.shape;
  let cx = z.x;
  let cy = z.y;
  let reach: number;
  switch (s.kind) {
    case 'circle':
    case 'ring':
    case 'cone':
      reach = s.r;
      break;
    case 'rect':
      reach = Math.hypot(s.w, s.h) / 2;
      break;
    case 'line':
      cx += Math.cos(z.angle) * s.len * 0.5;
      cy += Math.sin(z.angle) * s.len * 0.5;
      reach = s.len / 2 + s.width / 2;
      break;
  }
  const list = w.acquireList();
  const n = w.grid.query(cx, cy, reach, list);
  const pl = ctx.player;
  for (let i = 0; i < n; i++) {
    const e = list[i];
    if (e.dead || e.spawnT > 0 || e.fleeT > 0) continue;
    if (!inZone(z, e.x, e.y, e.radius)) continue;
    if (field) {
      // 당김·둔화: 피해 없는 타격으로 보낸다(손님 기기에서도 같은 길)
      fieldHit.status = undefined;
      fieldHit.knockback = 0;
      if (z.slow > 0) {
        fieldStatus[0].power = z.slow;
        fieldHit.status = fieldStatus;
      }
      if (z.pull !== 0) {
        const dx = z.x - e.x;
        const dy = z.y - e.y;
        const d = Math.hypot(dx, dy);
        if (d > 6) {
          fieldHit.knockback = Math.abs(z.pull) * 8 * FIELD_EVERY;
          const sign = z.pull > 0 ? 1 : -1;
          fieldHit.dirX = (dx / d) * sign;
          fieldHit.dirY = (dy / d) * sign;
        }
      }
      playerHit(w, pl, z.source, e, fieldHit, z.x, z.y, F_RAW, true);
    } else {
      zoneHit.damage = z.damage;
      zoneHit.element = z.element;
      zoneHit.knockback = z.knockback;
      zoneHit.status = z.status ?? undefined;
      playerHit(w, pl, z.source, e, zoneHit, z.x, z.y, 0, z.noProc);
    }
  }
  w.releaseList();
  if (!field && w.isHost && z.damage > 0 && w.breakables > 0) {
    const props = w.props;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (p.destructible && !p.dead && inZone(z, p.x, p.y, p.r)) hitProp(w, p, z.damage, pl.slot);
    }
  }
}

/** 터진 소품이 남긴 닭의 장판: 닭도 친다(방장). 스탯 없이, 소품을 부순 밤손님 몫으로 */
function applyEnv(w: World, z: SimZone): void {
  const s = z.shape;
  let cx = z.x;
  let cy = z.y;
  let reach = 0;
  switch (s.kind) {
    case 'circle':
    case 'ring':
    case 'cone':
      reach = s.r;
      break;
    case 'rect':
      reach = Math.hypot(s.w, s.h) / 2;
      break;
    case 'line':
      cx += Math.cos(z.angle) * s.len * 0.5;
      cy += Math.sin(z.angle) * s.len * 0.5;
      reach = s.len / 2 + s.width / 2;
      break;
  }
  const src = z.envSource ?? ENV_SOURCE;
  const from = w.fromScratch;
  const list = w.acquireList();
  const n = w.grid.query(cx, cy, reach, list);
  for (let i = 0; i < n; i++) {
    const e = list[i];
    if (e.dead || e.spawnT > 0 || e.fleeT > 0) continue;
    if (!inZone(z, e.x, e.y, e.radius)) continue;
    from.x = z.x;
    from.y = z.y;
    from.dir = Math.atan2(e.y - z.y, e.x - z.x);
    const got = damageEnemy(w, e, z.envDamage, z.envSlot, src, z.element, false, 0, 0, null, 0, false, from);
    if (got > 0) w.emitShared('hit', e.x, e.y, got, undefined, from.dir, e.id);
  }
  w.releaseList();
}

function applyToPlayers(w: World, z: SimZone, field: boolean): void {
  const ps = w.players;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (!p.local || !p.alive || p.downed) continue;
    if (!inZone(z, p.x, p.y, p.hurtRadius)) continue;
    if (field) {
      if (z.slow > p.zoneSlow) p.zoneSlow = z.slow;
      p.zoneSlowT = 0.25;
    } else if (z.sweep) {
      const bit = 1 << p.slot;
      if ((z.swept & bit) === 0 && hurtPlayer(w, p, z.damage, z.ownerId, z.attacker, z.x, z.y, z.status, false, z.visual === 'dawn' ? 'dawn' : 'zone')) z.swept |= bit;
    } else {
      hurtPlayer(w, p, z.damage, z.ownerId, z.attacker, z.x, z.y, z.status, false, z.visual === 'dawn' ? 'dawn' : 'zone');
    }
  }
}

export function updateZones(w: World): void {
  const zones = w.zones;
  const n = zones.length;
  for (let i = 0; i < n; i++) {
    const z = zones[i];
    if (z.dead) continue;
    if (z.gauge > 0 && z.anchor !== null) {
      // 울음의 전조 고리: 크기와 차오름이 우는 닭의 게이지를 그대로 따른다.
      // 닭이 굳어 게이지가 멈추면 고리도 멈추고, 맞아서 깎이면 고리도 줄어든다. 스스로 터지지 않는다.
      const a = z.anchor;
      const crow = a.crow;
      if (a.dead || (crow <= 0 && (z.gaugeSeen || z.auth))) {
        z.dead = true;
        continue;
      }
      if (crow > 0) {
        z.gaugeSeen = true;
        const k = crow < 1 ? crow : 1;
        if (z.shape.kind === 'ring') z.shape.r = CROW_RING_MIN + (z.gauge - CROW_RING_MIN) * k;
        z.age = (k < 0.98 ? k : 0.98) * z.delay;
      }
      z.x = a.x;
      z.y = a.y;
      continue;
    }
    z.age += DT;
    if (z.pulse > 0) z.pulse = Math.max(0, z.pulse - DT * 4);
    if (z.follow) {
      if (z.team === 0) {
        const o = w.bySlot[z.ownerId];
        if (o) {
          z.x = o.x;
          z.y = o.y;
        }
      } else if (z.anchor !== null) {
        if (z.anchor.dead) {
          z.dead = true;
          continue;
        }
        z.x = z.anchor.x;
        z.y = z.anchor.y;
      }
    }
    if (z.age < z.delay) continue;
    if (z.burst) {
      z.linger -= DT;
      if (z.linger <= 0) z.dead = true;
      continue;
    }
    if (z.grow !== 0) {
      const s = z.shape;
      if (s.kind === 'circle' || s.kind === 'ring') s.r = Math.max(0, s.r + z.grow * DT);
    }
    const hurts = z.damage > 0 || z.status !== null || z.knockback !== 0;
    const env = z.envDamage > 0 && z.auth;
    const harmful = hurts || env;
    if (z.duration <= 0) {
      if (harmful) {
        if (z.team === 0) {
          if (z.auth) applyToEnemies(w, z, false);
        } else {
          if (hurts) applyToPlayers(w, z, false);
          if (env) applyEnv(w, z);
        }
      }
      z.pulse = 1;
      z.burst = true;
      z.linger = LINGER;
      continue;
    }
    if (z.age >= z.delay + z.duration) {
      z.dead = true;
      continue;
    }
    if (z.pull !== 0 || z.slow > 0) {
      z.fieldAcc -= DT;
      if (z.fieldAcc <= 0) {
        z.fieldAcc += FIELD_EVERY;
        if (z.team === 0) {
          if (z.auth) applyToEnemies(w, z, true);
        } else applyToPlayers(w, z, true);
      }
    }
    if (z.sweep) {
      applyToPlayers(w, z, false);
      continue;
    }
    z.tickAcc -= DT;
    if (z.tickAcc <= 0) {
      z.tickAcc += z.tickEvery;
      if (harmful) {
        if (z.team === 0) {
          if (z.auth) applyToEnemies(w, z, false);
        } else {
          if (hurts) applyToPlayers(w, z, false);
          if (env) applyEnv(w, z);
        }
      }
      z.pulse = 1;
    }
  }
}

export function sweepZones(w: World): void {
  const arr = w.zones;
  let k = 0;
  for (let i = 0; i < arr.length; i++) {
    const z = arr[i];
    if (!z.dead) arr[k++] = z;
    else {
      z.ctx = null;
      z.anchor = null;
    }
  }
  arr.length = k;
}

/** 닭의 장판을 전부 걷는다 */
export function clearEnemyZones(w: World): void {
  for (const z of w.zones) {
    if (z.team !== 1 || z.dead) continue;
    // 제 수명대로 꺼지는 장판(outlive)은 이미 깔린 것만 남긴다: 그림은 그대로, 피해 · 둔화 · 밀기 · 당기기는 멎는다
    if (outliving.has(z) && z.duration > 0 && z.age >= z.delay) disarmZone(z);
    else z.dead = true;
  }
}

/** 장판의 힘을 뺀다(그림만 남는다). 주인을 따라다니던 것은 그 자리에 선다 */
function disarmZone(z: SimZone): void {
  z.damage = 0;
  z.status = null;
  z.knockback = 0;
  z.pull = 0;
  z.slow = 0;
  z.envDamage = 0;
  z.sweep = false;
  z.follow = false;
  z.anchor = null;
}

/** 장판 하나를 일찍 걷는다. 이 기기가 만든 것이면 다른 기기의 복제본도 걷히게 편지함에 싣는다 */
export function endZone(w: World, z: SimZone): void {
  if (z.dead) return;
  z.dead = true;
  if (z.auth && w.outbox.enabled) w.outbox.zoneEnds.push(z.id);
}

/** id 로 장판을 찾는다(산 것만). 없으면 null */
export function zoneById(w: World, id: number): SimZone | null {
  const arr = w.zones;
  for (let i = 0; i < arr.length; i++) {
    const z = arr[i];
    if (z.id === id && !z.dead) return z;
  }
  return null;
}
