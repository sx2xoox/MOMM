/**
 * 투사체: 생성(풀), 움직임(MotionSpec 전부), 벽·소품·닭·밤손님과의 충돌.
 *
 * 권한: auth 가 아닌 밤손님 탄은 움직이고 사라질 뿐 피해도 콜백도 없다.
 * 닭의 탄은 어느 기기에서든 "이 기기의 밤손님"과의 충돌만 본다.
 */
import { angleDiff, distToSegment2, TAU } from '@/core/math';
import { Projectiles } from './registry';
import { DT } from './types';
import type { Element, EnemyShootSpec, HitSpec, ProjectileDef, ShootSpec, Team } from './types';
import { ELEMENT_STAT } from './stats';
import { MUZZLE_DIST } from './internal';
import type { SimEnemy, SimPlayer, SimProjectile, SimProp } from './internal';
import { calm, damageEnemy, F_PRESCALED, F_RAW, hurtPlayer, playerHit } from './damage';
import type { NetStatus } from './net';
import { propAt } from './arena';
import { dropFromProp } from './pickups';
import { createEnemyZone, endZone } from './zones';
import type { PlayerCtxImpl } from './ctx';
import type { World } from './world';

const REHIT_TIME = 0.25;
/**
 * 탄 하나가 기억하는 "이미 맞힌 닭"의 수. 넘치면 가장 오래된 기록부터 잊는다(그 닭은 다시 맞을 수 있다).
 * 큰 탄이 빽빽한 떼를 꿰뚫을 때도 넘치지 않을 만큼 넉넉히 둔다 — 모자라면 같은 닭을 틱마다 다시 친다.
 */
const MAX_HIT_IDS = 256;
/** 다시 칠 수 있는 탄(orbit · boomerang)은 기록이 이만큼 쌓이면 시효가 지난 것부터 솎아 낸다 */
const HIT_IDS_PRUNE = 24;
const HOMING_RETARGET = 0.2;
/** 가장 작은 닭의 반지름쯤. 탄이 한 틱에 (제 반지름 + 이 값)보다 멀리 가면 길을 나눠 본다 */
const SWEEP_MARGIN = 8;
const MAX_SWEEP_PARTS = 8;

const ENV_SOURCE = Object.freeze({ kind: 'env' as const, id: 'world' });
const scratchHit: HitSpec = { damage: 0 };

function fresh(): SimProjectile {
  return {
    id: 0,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
    radius: 4,
    defId: '',
    def: null as unknown as ProjectileDef,
    team: 0,
    ownerId: -1,
    auth: true,
    angle: 0,
    speed: 0,
    life: 0,
    age: 0,
    damage: 0,
    element: 'phys',
    knockback: 0,
    pierce: 0,
    bounce: 0,
    z: 0,
    status: null,
    source: ENV_SOURCE,
    args: [],
    seed: 0,
    hitIds: [],
    tx: 0,
    ty: 0,
    dead: false,
    sx: 0,
    sy: 0,
    bx: 0,
    by: 0,
    speed0: 0,
    airtime: 0,
    hitAt: [],
    ctx: null,
    noProc: false,
    homeId: -1,
    homeAt: 0,
    size: 1,
    flags: 0,
    scale: 1,
    muzzle: false,
    ox: 0,
    oy: 0,
    tell: null,
  };
}

/**
 * 투사체 하나를 만든다(풀에서 꺼낸다). 한도(maxProjectiles)를 넘으면 가장 오래된 닭의 탄부터 치운다.
 */
export function spawnProjectile(
  w: World,
  def: ProjectileDef,
  team: Team,
  ownerId: number,
  auth: boolean,
  x: number,
  y: number,
  angle: number,
  speed: number,
  life: number,
  damage: number,
  element: Element,
): SimProjectile {
  if (w.liveProjectiles >= w.maxProjectiles) dropOldest(w);
  const p = w.projPool.pop() ?? fresh();
  p.id = w.newId();
  p.x = p.px = p.sx = p.bx = x;
  p.y = p.py = p.sy = p.by = y;
  p.vx = Math.cos(angle) * speed;
  p.vy = Math.sin(angle) * speed;
  p.radius = def.radius;
  p.defId = def.id;
  p.def = def;
  p.team = team;
  p.ownerId = ownerId;
  p.auth = auth;
  p.angle = angle;
  p.speed = p.speed0 = speed;
  p.life = life;
  p.age = 0;
  p.damage = damage;
  p.element = element;
  p.knockback = 0;
  p.pierce = 0;
  p.bounce = 0;
  p.z = 0;
  p.status = null;
  p.source = ENV_SOURCE;
  p.args.length = 0;
  p.seed = 0;
  p.hitIds.length = 0;
  p.hitAt.length = 0;
  p.tx = x;
  p.ty = y;
  p.dead = false;
  p.airtime = 0;
  p.ctx = null;
  p.noProc = false;
  p.homeId = -1;
  p.homeAt = 0;
  p.size = 1;
  p.flags = 0;
  p.scale = 1;
  p.muzzle = false;
  p.tell = null;
  const m = def.motion;
  if (m !== undefined) {
    if (m.kind === 'lob') {
      p.airtime = m.airtime;
      p.life = m.airtime;
    } else if (m.kind === 'boomerang' && p.life < m.out * 4) {
      // 돌아올 시간은 준다 (주인에게 닿으면 그때 사라진다)
      p.life = m.out * 4;
    }
  }
  w.projectiles.push(p);
  w.liveProjectiles++;
  return p;
}

function dropOldest(w: World): void {
  const arr = w.projectiles;
  for (let pass = 1; pass >= 0; pass--) {
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      if (!p.dead && p.team === pass) {
        p.dead = true;
        w.liveProjectiles--;
        dropTell(w, p);
        return;
      }
    }
  }
}

/** 떨어지기 전에 걷힌 탄: 낙하 전조 원도 걷는다(떨어지지 않을 자리에 전조가 남지 않게) */
function dropTell(w: World, p: SimProjectile): void {
  const z = p.tell;
  if (z === null) return;
  p.tell = null;
  endZone(w, z);
}

/** 총구 둘레로 보는 거리: 총구(MUZZLE_DIST)에 손에서 비킨 만큼(다듬이 방망이 12)을 더한다 */
const MUZZLE_REACH = MUZZLE_DIST + 12;

/**
 * 밤손님의 탄이 쏜 이(ox0, oy0) 바로 앞(총구 둘레)에서 나왔으면, 첫 틱에 쏜 이에게서 나온 자리까지의 길도 보게 적어 둔다.
 * 옆으로 비킨 탄, 부채꼴로 벌어진 탄, ev.x 를 직접 적은 탄이 다 같이 맞는다. 탄이 가는 쪽 앞만 본다(등 뒤는 아니다).
 * 총구보다 멀리서 나온 탄(일부러 앞에 내놓은 것), 도는 탄, 던지는 탄은 그대로 둔다.
 */
export function markMuzzle(p: SimProjectile, ox0: number, oy0: number): void {
  p.muzzle = false;
  if (p.team !== 0 || p.airtime > 0) return;
  const m = p.def.motion;
  if (m !== undefined && (m.kind === 'orbit' || m.kind === 'lob')) return;
  const dx = p.x - ox0;
  const dy = p.y - oy0;
  if (!(dx * Math.cos(p.angle) + dy * Math.sin(p.angle) > 0.5)) return;
  if (dx * dx + dy * dy > MUZZLE_REACH * MUZZLE_REACH) return;
  p.muzzle = true;
  p.ox = ox0;
  p.oy = oy0;
}

/** 밤손님의 발사 주문을 스탯에 곱해 탄으로 만든다. side = 총구에서 옆으로 비킨 거리 */
export function spawnPlayerShot(w: World, ctx: PlayerCtxImpl, s: ShootSpec, angle: number, side: number): SimProjectile | null {
  const pl = ctx.player;
  const st = pl.stats;
  const def = Projectiles.get(s.proj);
  const raw = s.raw === true;
  const el: Element = s.element ?? 'phys';
  let dmg = s.damage;
  let speed = s.speed;
  let pierce = s.pierce ?? 0;
  let bounce = s.bounce ?? 0;
  let kb = s.knockback ?? 0;
  let size = s.size ?? 1;
  let reach = 1;
  if (!raw) {
    dmg *= st.get('damage') * st.get(ELEMENT_STAT[el]);
    if (ctx.source.kind === 'skill') dmg *= st.get('skillPower');
    speed *= st.get('projSpeed');
    pierce += Math.round(st.get('pierce'));
    bounce += Math.round(st.get('bounce'));
    kb *= st.get('knockback');
    size *= Math.sqrt(Math.max(0.1, st.get('area')));
    reach = st.get('range');
  }
  const life = s.life !== undefined ? s.life * reach : ((s.range ?? 480) * reach) / Math.max(1, speed);
  let x = s.x;
  let y = s.y;
  if (x === undefined || y === undefined) {
    x = pl.x + Math.cos(pl.aim) * MUZZLE_DIST;
    y = pl.y + Math.sin(pl.aim) * MUZZLE_DIST;
  }
  if (side !== 0) {
    x -= Math.sin(angle) * side;
    y += Math.cos(angle) * side;
  }
  const p = spawnProjectile(w, def, 0, pl.slot, true, x, y, angle, speed, life, dmg, el);
  markMuzzle(p, pl.x, pl.y);
  p.pierce = pierce;
  p.bounce = bounce;
  p.knockback = kb;
  p.size = size;
  p.radius = def.radius * size;
  p.status = s.status ?? null;
  p.source = ctx.source;
  p.ctx = ctx;
  p.noProc = w.hookDepth > 0;
  p.flags = raw ? F_RAW : F_PRESCALED;
  p.seed = pl.rng.u32();
  if (s.args) for (let i = 0; i < s.args.length && i < 4; i++) p.args.push(s.args[i]);
  if (p.airtime > 0) {
    if (s.tx !== undefined && s.ty !== undefined) {
      p.tx = s.tx;
      p.ty = s.ty;
    } else {
      const d = (s.range ?? 480) * reach;
      p.tx = x + Math.cos(angle) * d;
      p.ty = y + Math.sin(angle) * d;
    }
  } else if (s.tx !== undefined && s.ty !== undefined) {
    p.tx = s.tx;
    p.ty = s.ty;
  }
  if (w.outbox.enabled) w.outbox.shots.push(netShot(p));
  return p;
}

/**
 * 닭의 탄 한 발 (방장).
 * p.damage 에는 적은 그대로의 기본 피해가 남고, 길목 위협·수식어 배율은 p.scale 에 따로 둔다 —
 * 그래서 onExpireEnemy 에서 ctx.hurtPlayersIn(…, p.damage) 처럼 그대로 넘겨도 배율이 두 번 곱해지지 않는다.
 */
export function spawnEnemyShot(w: World, e: SimEnemy | null, s: EnemyShootSpec, x: number, y: number): SimProjectile {
  const def = Projectiles.get(s.proj);
  const life = s.life ?? (s.range ?? 900) / Math.max(1, s.speed);
  const p = spawnProjectile(w, def, 1, e !== null ? e.id : -1, true, x, y, s.angle, s.speed, life, s.damage, 'phys');
  p.scale = w.threat * (e !== null ? e.dmgMul : 1);
  if (p.airtime > 0 && s.airtime !== undefined && s.airtime > 0) {
    // 한 발만의 체공 시간. 손님 기기의 복제본은 NetShot.life 에서 같은 값을 읽는다
    p.airtime = s.airtime;
    p.life = s.airtime;
  }
  if (s.size !== undefined) {
    p.size = s.size;
    p.radius = def.radius * s.size;
  }
  p.status = s.status ?? null;
  p.seed = w.rng.u32();
  if (s.args) for (let i = 0; i < s.args.length && i < 4; i++) p.args.push(s.args[i]);
  if (p.airtime > 0) {
    if (s.tx !== undefined && s.ty !== undefined) {
      p.tx = s.tx;
      p.ty = s.ty;
    } else {
      const d = s.range ?? 300;
      p.tx = x + Math.cos(s.angle) * d;
      p.ty = y + Math.sin(s.angle) * d;
    }
    const tell = s.tell ?? def.lobTell ?? 0;
    if (tell > 0) {
      // 쏜 닭이 쓰러지거나 우두머리의 단계가 바뀌어도 날아가는 탄은 떨어진다: 전조도 남긴다(lobTell)
      const z = createEnemyZone(
        w,
        e,
        { x: p.tx, y: p.ty, shape: { kind: 'circle', r: tell }, visual: 'telegraph', delay: p.airtime, duration: 0, damage: 0 },
        true,
      );
      z.lobTell = true;
      p.tell = z;
    }
  }
  if (w.outbox.enabled) w.outbox.enemyShots.push(netShot(p));
  return p;
}

function netShot(p: SimProjectile) {
  return {
    id: p.id,
    ownerId: p.ownerId,
    proj: p.defId,
    x: p.x,
    y: p.y,
    angle: p.angle,
    speed: p.speed,
    life: p.life,
    damage: p.team === 1 ? p.damage * p.scale : 0,
    element: p.element,
    size: p.size,
    pierce: p.pierce,
    bounce: p.bounce,
    args: p.args.slice(),
    tx: p.tx,
    ty: p.ty,
    seed: p.seed,
    status: p.team === 1 && p.status ? p.status.map((s) => ({ id: s.id, power: s.power, duration: s.duration, stacks: s.stacks ?? 0 })) : null,
  };
}

/** 탄을 치운다. callbacks = true 면 주인 기기에서 onExpire / onExpireEnemy 를 부른다 */
export function expireProjectile(w: World, p: SimProjectile, callbacks: boolean): void {
  if (p.dead) return;
  p.dead = true;
  w.liveProjectiles--;
  if (!callbacks || !p.auth) return;
  const def = p.def;
  if (p.team === 0) {
    if (def.onExpire !== undefined && p.ctx !== null) {
      if (p.noProc) w.hookDepth++;
      def.onExpire(p, p.ctx);
      if (p.noProc) w.hookDepth--;
    }
  } else if (def.onExpireEnemy !== undefined && w.isHost) {
    def.onExpireEnemy(p, w.ectx);
  }
}

function damageProp(w: World, prop: SimProp, dmg: number, slot: number): void {
  if (!prop.destructible || prop.dead) return;
  prop.shake = 1;
  if (!w.isHost) {
    if (w.outbox.enabled) {
      w.outbox.hits.push({ enemyId: prop.id, damage: dmg, element: 'phys', crit: false, kx: 0, ky: 0, statuses: null, slot, source: ENV_SOURCE });
    }
    return;
  }
  hitProp(w, prop, dmg, slot);
}

/** 터지는 소품이 밤손님에게 주는 전조 시간 */
export const PROP_BURST_WARN = 0.45;
const PROP_BURST_PUSH = 160;
const propStatus: NetStatus[] = [];

/**
 * 부서지는 소품에 피해 (방장). 다 닳으면 부서지며 물건을 떨어뜨리고, burst 면 터지고, onBreak 를 부른다.
 * slot = 부순 밤손님(모르면 -1). 터져서 쓰러진 닭은 그 밤손님이 잡은 것으로 친다.
 */
export function hitProp(w: World, prop: SimProp, dmg: number, slot = -1): void {
  if (!prop.destructible || prop.dead) return;
  prop.shake = 1;
  prop.hp -= dmg;
  if (prop.hp > 0) return;
  prop.hp = 0;
  prop.dead = true;
  w.breakables--;
  w.emitShared('propBreak', prop.x, prop.y, undefined, prop.r / 16, undefined, prop.id);
  if (w.outbox.enabled) w.outbox.propBreaks.push(prop.id);
  dropFromProp(w, prop);
  const def = prop.def;
  if (def.burst !== undefined) burstProp(w, prop, slot);
  if (def.onBreak !== undefined) def.onBreak(prop, w.ectx);
}

/** 소품이 터진다: 닭은 곧바로, 밤손님은 전조 원 뒤에. 곁의 부서지는 소품도 함께 맞는다(연쇄) */
function burstProp(w: World, prop: SimProp, slot: number): void {
  const b = prop.def.burst!;
  const x = prop.x;
  const y = prop.y;
  const r = b.radius;
  w.emitShared('explode', x, y, undefined, r);
  w.emitShared('shake', x, y, undefined, Math.min(0.6, r / 240));
  // 밤손님: 0.45초 전조 원이 차오른 뒤 한 번 (길목 위협 배율은 createEnemyZone 이 곱한다)
  if (b.playerDamage > 0) {
    // 이 터짐에 쓰러진 밤손님의 판 기록(killedBy)에 소품의 id 가 남는다
    createEnemyZone(w, null, { x, y, shape: { kind: 'circle', r }, visual: 'telegraph', delay: PROP_BURST_WARN, duration: 0, damage: b.playerDamage }, true, 0, prop.defId);
  }
  // 닭: 곧바로. 스탯은 붙지 않고 길목의 닭 체력 배율만 곱한다
  const dmg = b.enemyDamage * w.hpMul;
  const list = b.status;
  let ns = 0;
  if (list !== undefined) {
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.chance !== undefined && a.chance < 1 && !w.rng.chance(a.chance)) continue;
      let o = propStatus[ns];
      if (o === undefined) o = propStatus[ns] = { id: a.id, power: 0, duration: 0, stacks: 0 };
      o.id = a.id;
      o.power = a.power;
      o.duration = a.duration;
      o.stacks = a.stacks ?? 0;
      ns++;
    }
  }
  if (dmg > 0 || ns > 0) {
    const src = { kind: 'env' as const, id: prop.defId };
    const from = w.fromScratch;
    const el = b.element ?? 'phys';
    const enemies = w.acquireList();
    const n = w.grid.query(x, y, r, enemies);
    for (let i = 0; i < n; i++) {
      const e = enemies[i];
      if (e.dead || e.spawnT > 0 || e.fleeT > 0) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d = Math.hypot(dx, dy);
      const kx = d > 1e-3 ? (dx / d) * PROP_BURST_PUSH : 0;
      const ky = d > 1e-3 ? (dy / d) * PROP_BURST_PUSH : 0;
      from.x = x;
      from.y = y;
      from.dir = d > 1e-3 ? Math.atan2(dy, dx) : 0;
      damageEnemy(w, e, dmg, slot, src, el, false, kx, ky, ns > 0 ? propStatus : null, ns, false, from);
    }
    w.releaseList();
  }
  // 곁의 부서지는 소품 (기름통 옆 기름통)
  if (b.enemyDamage > 0 && w.breakables > 0) {
    const props = w.props;
    for (let i = 0; i < props.length; i++) {
      const o = props[i];
      if (o === prop || !o.destructible || o.dead) continue;
      const dx = o.x - x;
      const dy = o.y - y;
      const rr = r + o.r;
      if (dx * dx + dy * dy <= rr * rr) hitProp(w, o, b.enemyDamage, slot);
    }
  }
  if (b.zone !== undefined) {
    const z = createEnemyZone(w, null, { ...b.zone, x, y }, false, 0, prop.defId);
    const ed = b.zone.enemyDamage ?? 0;
    if (ed > 0) {
      // 남은 불은 닭도 태운다: 길목의 닭 체력 배율만 곱하고, 소품을 부순 밤손님이 잡은 것으로 친다
      z.envDamage = ed * w.hpMul;
      z.envSlot = slot;
      z.envSource = { kind: 'env', id: prop.defId };
    }
  }
}

function nearestPlayer(w: World, x: number, y: number, range: number): SimPlayer | null {
  let best: SimPlayer | null = null;
  let bd = range * range;
  const ps = w.players;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (!p.alive || p.downed) continue;
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

function move(w: World, p: SimProjectile): void {
  const m = p.def.motion;
  if (m === undefined || m.kind === 'linear') {
    p.x += p.vx * DT;
    p.y += p.vy * DT;
    return;
  }
  switch (m.kind) {
    case 'accel': {
      let s = p.speed + m.accel * DT;
      if (m.min !== undefined && s < m.min) s = m.min;
      if (m.max !== undefined && s > m.max) s = m.max;
      if (m.min === undefined && s < 0) s = 0;
      p.speed = s;
      break;
    }
    case 'curve':
      p.angle += (p.args.length > 0 ? p.args[0] : m.turn) * DT;
      break;
    case 'sine': {
      // 기준선을 따라가며 좌우로 흔든다
      const c = Math.cos(p.angle);
      const s = Math.sin(p.angle);
      p.bx += c * p.speed * DT;
      p.by += s * p.speed * DT;
      const off = Math.sin(p.age * m.freq * TAU + (p.args.length > 0 ? p.args[0] : 0)) * m.amp;
      p.x = p.bx - s * off;
      p.y = p.by + c * off;
      return;
    }
    case 'homing': {
      if (p.age >= (m.delay ?? 0)) {
        const range = m.range ?? 400;
        let tx = 0;
        let ty = 0;
        let has = false;
        if (p.team === 0) {
          let t = p.homeId >= 0 ? w.enemyById.get(p.homeId) : undefined;
          // 쓰러지는 중인 닭(휴전 · 체력이 다한 우두머리)은 쫓지 않는다: 쫓던 것이 그리 되면 다시 고른다
          if (t === undefined || t.dead || t.fleeT > 0 || calm(w, t) || p.age >= p.homeAt) {
            const n = w.nearestEnemy(p.x, p.y, range) as SimEnemy | null;
            p.homeId = n !== null ? n.id : -1;
            p.homeAt = p.age + HOMING_RETARGET;
            t = n ?? undefined;
          }
          if (t !== undefined) {
            tx = t.x;
            ty = t.y;
            has = true;
          }
        } else {
          const t = nearestPlayer(w, p.x, p.y, range);
          if (t !== null) {
            tx = t.x;
            ty = t.y;
            has = true;
          }
        }
        if (has) {
          const want = Math.atan2(ty - p.y, tx - p.x);
          const d = angleDiff(p.angle, want);
          const step = m.turn * DT;
          p.angle += d > step ? step : d < -step ? -step : d;
        }
      }
      break;
    }
    case 'lob': {
      const t = p.airtime > 0 ? Math.min(1, p.age / p.airtime) : 1;
      p.x = p.sx + (p.tx - p.sx) * t;
      p.y = p.sy + (p.ty - p.sy) * t;
      const dist = Math.hypot(p.tx - p.sx, p.ty - p.sy);
      p.z = 4 * t * (1 - t) * (40 + dist * 0.22);
      return;
    }
    case 'orbit': {
      let ox = 0;
      let oy = 0;
      if (p.team === 0) {
        const o = w.bySlot[p.ownerId];
        // 주인이 없거나 쓰러져 있으면 더 돌지 않는다
        if (!o || !o.alive || o.downed) {
          p.life = 0;
          return;
        }
        ox = o.x;
        oy = o.y;
      } else {
        const o = w.enemyById.get(p.ownerId);
        if (o === undefined) {
          p.life = 0;
          return;
        }
        ox = o.x;
        oy = o.y;
      }
      const a = (p.args.length > 0 ? p.args[0] : 0) + m.angVel * p.age;
      const r = m.radius * p.size;
      p.x = ox + Math.cos(a) * r;
      p.y = oy + Math.sin(a) * r;
      p.angle = a + (m.angVel >= 0 ? Math.PI / 2 : -Math.PI / 2);
      // 넉백은 도는 방향으로
      p.vx = Math.cos(p.angle) * Math.abs(m.angVel) * r;
      p.vy = Math.sin(p.angle) * Math.abs(m.angVel) * r;
      return;
    }
    case 'boomerang': {
      if (p.age < m.out) {
        p.speed = p.speed0 * (1 - (p.age / m.out) * 0.85);
      } else {
        let ox = p.sx;
        let oy = p.sy;
        if (p.team === 0) {
          const o = w.bySlot[p.ownerId];
          if (o) {
            ox = o.x;
            oy = o.y;
          }
        } else {
          const o = w.enemyById.get(p.ownerId);
          if (o !== undefined) {
            ox = o.x;
            oy = o.y;
          }
        }
        const dx = ox - p.x;
        const dy = oy - p.y;
        const back = (p.age - m.out) / m.out;
        p.speed = p.speed0 * Math.min(1.6, 0.2 + back * 1.6);
        p.angle = Math.atan2(dy, dx);
        if (dx * dx + dy * dy < 18 * 18 || dx * dx + dy * dy < (p.speed * DT) ** 2) {
          p.life = 0;
          return;
        }
      }
      break;
    }
    case 'hang': {
      if (p.age < m.hold) {
        const k = 1 - p.age / (m.hold * 0.5);
        p.speed = k > 0 ? p.speed0 * k : 0;
      } else {
        p.speed = m.then;
      }
      break;
    }
    case 'drag':
      p.speed *= Math.exp(-m.drag * DT);
      if (p.speed < 2) p.speed = 0;
      break;
  }
  p.vx = Math.cos(p.angle) * p.speed;
  p.vy = Math.sin(p.angle) * p.speed;
  p.x += p.vx * DT;
  p.y += p.vy * DT;
}

/** 벽·소품에 닿았을 때. 튕겼으면 true (탄은 살아 있다) */
function bounceOff(w: World, p: SimProjectile, nx: number, ny: number): boolean {
  if (p.bounce <= 0) return false;
  p.bounce--;
  const vx = Math.cos(p.angle);
  const vy = Math.sin(p.angle);
  const dot = vx * nx + vy * ny;
  if (dot < 0) {
    p.angle = Math.atan2(vy - 2 * dot * ny, vx - 2 * dot * nx);
    p.vx = Math.cos(p.angle) * p.speed;
    p.vy = Math.sin(p.angle) * p.speed;
  }
  p.bx = p.x;
  p.by = p.y;
  p.hitIds.length = 0;
  p.hitAt.length = 0;
  w.emit('wallHit', p.x, p.y, undefined, 0.5, p.angle);
  return true;
}

function hitWalls(w: World, p: SimProjectile, rehit: number): void {
  const a = w.arena;
  const hw = a.w / 2;
  const hh = a.h / 2;
  let nx = 0;
  let ny = 0;
  if (p.x < -hw) {
    nx = 1;
    p.x = -hw;
  } else if (p.x > hw) {
    nx = -1;
    p.x = hw;
  }
  if (p.y < -hh) {
    ny = 1;
    p.y = -hh;
  } else if (p.y > hh) {
    ny = -1;
    p.y = hh;
  }
  if (nx !== 0 || ny !== 0) {
    if (nx !== 0 && ny !== 0) {
      nx *= Math.SQRT1_2;
      ny *= Math.SQRT1_2;
    }
    if (!bounceOff(w, p, nx, ny)) {
      // 벽에 닿은 자리에서 마지막으로 한 번 본다: 벽에 붙어 선 닭을 빠른 탄이 건너뛰지 않게
      if (p.team === 0) {
        hitEnemies(w, p, rehit);
        if (p.dead) return;
      }
      w.emit('wallHit', p.x, p.y, undefined, 1, p.angle);
      expireProjectile(w, p, true);
    }
    return;
  }
  const prop = propAt(w, p.x, p.y, p.radius);
  if (prop === null) return;
  if (!prop.solid) {
    // 지나갈 수 있는 부서지는 물건: 한 번만 긁고 지나간다
    if (p.team === 0 && p.auth && p.hitIds.indexOf(prop.id) < 0) {
      p.hitIds.push(prop.id);
      p.hitAt.push(p.age);
      damageProp(w, prop, p.damage, p.ctx !== null ? p.ctx.player.slot : -1);
    }
    return;
  }
  if (p.team === 0 && p.auth) damageProp(w, prop, p.damage, p.ctx !== null ? p.ctx.player.slot : -1);
  let dx = p.x - prop.x;
  let dy = p.y - prop.y;
  if (prop.rect) {
    // 어느 변으로 들어왔는가: 직전 틱에 그 축으로 밖에 있었으면 그 변이다. 가릴 수 없으면 더 깊이 들어간 축의 반대쪽
    const outX = Math.abs(p.px - prop.x) > prop.w / 2 + p.radius;
    const outY = Math.abs(p.py - prop.y) > prop.h / 2 + p.radius;
    if (outX !== outY) {
      if (outX) dy = 0;
      else dx = 0;
    } else if (Math.abs(dx) / prop.w > Math.abs(dy) / prop.h) dy = 0;
    else dx = 0;
  }
  let d = Math.hypot(dx, dy);
  if (d < 1e-6) {
    // 한가운데: 온 길을 되짚는다
    dx = -Math.cos(p.angle);
    dy = -Math.sin(p.angle);
    d = 1;
  }
  nx = dx / d;
  ny = dy / d;
  if (!bounceOff(w, p, nx, ny)) {
    w.emit('wallHit', p.x, p.y, undefined, 1, p.angle);
    expireProjectile(w, p, true);
    return;
  }
  // 튕긴 탄을 소품 밖으로 내놓는다: 안에 남으면 다음 틱에 같은 소품에 또 닿아 튕김을 한 번 더 쓰고 한 번 더 때린다
  const out = p.radius + 0.5;
  if (!prop.rect) {
    p.x = prop.x + nx * (prop.r + out);
    p.y = prop.y + ny * (prop.r + out);
  } else if (nx !== 0) {
    p.x = prop.x + (nx > 0 ? 1 : -1) * (prop.w / 2 + out);
  } else {
    p.y = prop.y + (ny > 0 ? 1 : -1) * (prop.h / 2 + out);
  }
  p.bx = p.x;
  p.by = p.y;
}

/**
 * 탄이 지금 자리에서 닿은 닭을 친다.
 * front: 총구 길(첫 틱)을 볼 때 — 쏜 이(p.ox, p.oy)에게서 (fx, fy) 쪽 앞에 선 닭만. 등 뒤에서 몸이 걸친 닭은 아니다
 */
function hitEnemies(w: World, p: SimProjectile, rehit: number, front = false, fx = 0, fy = 0): void {
  const list = w.projScratch;
  const n = w.grid.query(p.x, p.y, p.radius, list);
  if (n === 0) return;
  const ids = p.hitIds;
  const at = p.hitAt;
  for (let k = 0; k < n; k++) {
    const e = list[k];
    // 쓰러지는 중인 닭은 탄이 소리 없이 지나간다(맞은 셈 · 꿰뚫기 · onHit 이 없다)
    if (e.dead || e.spawnT > 0 || e.fleeT > 0 || calm(w, e)) continue;
    if (front && (e.x - p.ox) * fx + (e.y - p.oy) * fy <= 0) continue;
    let slot = -1;
    for (let j = 0; j < ids.length; j++) {
      if (ids[j] === e.id) {
        slot = j;
        break;
      }
    }
    if (slot >= 0) {
      if (p.age - at[slot] < rehit) continue;
      at[slot] = p.age;
    } else {
      if (ids.length >= HIT_IDS_PRUNE && rehit !== Infinity) {
        // 시효가 지난 기록은 있으나 없으나 같다: 솎아 내 목록을 짧게 둔다
        let keep = 0;
        for (let j = 0; j < ids.length; j++) {
          if (p.age - at[j] < rehit) {
            ids[keep] = ids[j];
            at[keep] = at[j];
            keep++;
          }
        }
        ids.length = keep;
        at.length = keep;
      }
      if (ids.length >= MAX_HIT_IDS) {
        ids.shift();
        at.shift();
      }
      ids.push(e.id);
      at.push(p.age);
    }
    if (!p.auth || p.ctx === null) {
      // 남의 탄: 맞은 척만 한다
      if (p.pierce > 0) p.pierce--;
      else {
        expireProjectile(w, p, false);
        return;
      }
      continue;
    }
    const ctx = p.ctx;
    scratchHit.damage = p.damage;
    scratchHit.element = p.element;
    scratchHit.knockback = p.knockback;
    scratchHit.status = p.status ?? undefined;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > 1) {
      scratchHit.dirX = p.vx / sp;
      scratchHit.dirY = p.vy / sp;
    } else {
      scratchHit.dirX = undefined;
      scratchHit.dirY = undefined;
    }
    playerHit(w, ctx.player, p.source, e, scratchHit, p.x, p.y, p.flags, p.noProc);
    let consume = true;
    const onHit = p.def.onHit;
    if (onHit !== undefined) {
      if (p.noProc) w.hookDepth++;
      if (onHit(p, e, ctx) === false) consume = false;
      if (p.noProc) w.hookDepth--;
    }
    if (p.dead) return;
    if (consume) {
      if (p.pierce > 0) p.pierce--;
      else {
        expireProjectile(w, p, true);
        return;
      }
    }
  }
}

function hitPlayers(w: World, p: SimProjectile): void {
  const ps = w.players;
  for (let i = 0; i < ps.length; i++) {
    const pl = ps[i];
    if (!pl.local || !pl.alive || pl.downed) continue;
    // 한 틱에 지나온 길 전체로 본다 (빠른 탄이 작은 피격 원을 건너뛰지 않게)
    const rr = pl.hurtRadius + p.radius;
    if (distToSegment2(pl.x, pl.y, p.px, p.py, p.x, p.y) > rr * rr) continue;
    const owner = p.ownerId >= 0 ? w.enemyById.get(p.ownerId) : undefined;
    if (hurtPlayer(w, pl, p.damage * p.scale, p.ownerId, owner !== undefined ? owner.defId : null, p.x, p.y, p.status, false, 'bullet')) {
      if (w.outbox.enabled) w.outbox.eatenBullets.push(p.id);
      expireProjectile(w, p, false);
      return;
    }
  }
  // 체력이 있는 아군(허수아비)은 탄을 막아 준다
  const blockers = w.blockers;
  for (let i = 0; i < blockers.length; i++) {
    const a = blockers[i];
    if (a.dead) continue;
    const dx = a.x - p.x;
    const dy = a.y - p.y;
    const rr = a.radius + p.radius;
    if (dx * dx + dy * dy > rr * rr) continue;
    a.hp -= p.damage * p.scale;
    expireProjectile(w, p, false);
    return;
  }
}

export function updateProjectiles(w: World): void {
  const arr = w.projectiles;
  const n = arr.length;
  for (let i = 0; i < n; i++) {
    const p = arr[i];
    if (p.dead) continue;
    p.px = p.x;
    p.py = p.y;
    p.age += DT;
    move(w, p);
    const def = p.def;
    if (def.update !== undefined) {
      def.update(p, w, DT);
      // update 가 방향·속도를 고쳤을 수 있다. 곧게 가는 탄은 저장해 둔 속도를 쓰므로 맞춰 준다
      if (def.motion === undefined || def.motion.kind === 'linear') {
        p.vx = Math.cos(p.angle) * p.speed;
        p.vy = Math.sin(p.angle) * p.speed;
      }
    }
    p.life -= DT;
    if (p.life <= 0) {
      if (p.airtime > 0) {
        p.x = p.tx;
        p.y = p.ty;
        p.z = 0;
      }
      expireProjectile(w, p, true);
      continue;
    }
    // 던진 것은 떨어질 때까지 아무것도 맞지 않는다
    if (p.airtime > 0) continue;
    if (p.team === 0) {
      const m = def.motion;
      const rehit =
        def.rehit !== undefined && def.rehit > 0 ? def.rehit : m !== undefined && (m.kind === 'orbit' || m.kind === 'boomerang') ? REHIT_TIME : Infinity;
      if (p.muzzle) {
        // 첫 틱: 쏜 이 앞에서 총구까지. 바싹 붙은 닭은 총구 안쪽에 있다
        p.muzzle = false;
        const ex = p.x;
        const ey = p.y;
        const mx = p.px - p.ox;
        const my = p.py - p.oy;
        const parts = Math.max(1, Math.min(MAX_SWEEP_PARTS, Math.ceil(Math.hypot(mx, my) / (p.radius + SWEEP_MARGIN))));
        for (let k = 1; k <= parts && !p.dead; k++) {
          p.x = p.ox + (mx * k) / parts;
          p.y = p.oy + (my * k) / parts;
          hitEnemies(w, p, rehit, true, mx, my);
        }
        if (p.dead) continue;
        p.x = ex;
        p.y = ey;
      }
      // 빠른 탄이 작은 닭을 건너뛰지 않게, 한 틱에 지나온 길을 몇 토막으로 나눠 본다.
      // 벽·소품보다 먼저 본다: 끝점이 벽 너머여도 그 앞에 선 닭은 맞아야 한다
      const sx = p.x - p.px;
      const sy = p.y - p.py;
      const reach = p.radius + SWEEP_MARGIN;
      const step2 = sx * sx + sy * sy;
      if (step2 > reach * reach) {
        const ex = p.x;
        const ey = p.y;
        const parts = Math.min(MAX_SWEEP_PARTS, Math.ceil(Math.sqrt(step2) / reach));
        for (let k = 1; k < parts && !p.dead; k++) {
          p.x = p.px + (sx * k) / parts;
          p.y = p.py + (sy * k) / parts;
          hitEnemies(w, p, rehit);
        }
        if (p.dead) continue;
        p.x = ex;
        p.y = ey;
      }
      if (def.ghost !== true) {
        hitWalls(w, p, rehit);
        if (p.dead) continue;
      }
      hitEnemies(w, p, rehit);
    } else {
      if (def.ghost !== true) {
        hitWalls(w, p, Infinity);
        if (p.dead) continue;
      }
      hitPlayers(w, p);
    }
  }
}

/** 죽은 탄을 걷어 풀에 돌려놓는다 (틱 끝) */
export function sweepProjectiles(w: World): void {
  const arr = w.projectiles;
  let k = 0;
  for (let i = 0; i < arr.length; i++) {
    const p = arr[i];
    if (p.dead) {
      p.ctx = null;
      p.status = null;
      p.tell = null;
      w.projPool.push(p);
    } else {
      arr[k++] = p;
    }
  }
  arr.length = k;
}

/**
 * 원 안에 있는 닭의 탄을 지운다(onExpireEnemy 없이). 지운 수를 돌려준다.
 * 지운 탄의 번호는 편지함의 eatenBullets 에 싣는다 — 다른 기기에 있는 같은 탄도 지워지게.
 */
export function clearEnemyShotsIn(w: World, x: number, y: number, r: number): number {
  const arr = w.projectiles;
  const tell = w.outbox.enabled;
  let n = 0;
  for (let i = 0; i < arr.length; i++) {
    const p = arr[i];
    if (p.dead || p.team !== 1) continue;
    const rr = r + p.radius;
    if ((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y) > rr * rr) continue;
    p.dead = true;
    w.liveProjectiles--;
    if (tell) w.outbox.eatenBullets.push(p.id);
    dropTell(w, p);
    n++;
  }
  return n;
}

/** 닭의 탄을 전부 치운다 (우두머리가 쓰러질 때, 길목 목표 달성 때) */
export function clearEnemyShots(w: World): void {
  const arr = w.projectiles;
  for (let i = 0; i < arr.length; i++) {
    const p = arr[i];
    if (!p.dead && p.team === 1) {
      p.dead = true;
      w.liveProjectiles--;
    }
  }
}
