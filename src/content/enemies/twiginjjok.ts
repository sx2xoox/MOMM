import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, StatusApply } from '@/sim/types';
import { bossOf } from '../bosses/_kit';

/**
 * 튀긴 쪽 — 반반의 곁닭 (docs/plan/bosses.md 4장). 체력이 곧 튀김옷이다. 띠는 없다.
 * 반반이 b.data 에 적은 명령을 onTick 이 읽는다(아래 BB). 반반이 없으면 혼자 쫓으며 돌진과 기름 털기를 번갈아 쓴다.
 *  guard  반반에서 표적 쪽으로 110 나간 자리에 서서 반반을 겨눈 탄을 받는다(단계 0).
 *  hunt   표적을 쫓고, 3.4–4.2초마다 돌진과 기름 털기를 번갈아 쓴다(단계 1–2).
 *  tend   적힌 자리로 가서 선다.
 *  ram    명령이 올 때마다 한 번. 전조 선(len 700 · width 84 · 0.9초) 뒤 560 으로 달린다. 막히면 1.2초 박힌다.
 *  clash  가위치기에서 반반과 부딪쳤다: 1.8초 비틀거린다.
 * 양념 길: 반반이 40 을 움직일 때마다 지나온 자리에 불 붙는 양념을 바른다. 바르는 것은 이 닭의 onTick 이다
 * (우두머리에게는 틱 훅이 없다). 이 닭이 없거나 얼었거나 박혀 있으면 길이 끊긴다.
 * 옷이 다 깨지면(쓰러지면) 그 자리에 벗은 쪽이 주저앉는다.
 * 기절에 들지 않으니 엔진이 걷는 동작을 정하지 않는 동안(전조 · 돌진 · 박힘)은 틱마다 동작을 적는다.
 */

/** 반반 ↔ 튀긴 쪽 · 벗은 쪽이 반반의 b.data 로 주고받는 칸 (숫자만 담는다) */
export const BB = Object.freeze({
  /** ORDER_* */
  order: 'bb_order',
  /** tend 자리 */
  tx: 'bb_tx',
  ty: 'bb_ty',
  /** 돌진 명령: 늘 때마다 한 번 달린다 */
  ramSeq: 'bb_ramSeq',
  /** 명령을 적은 때. 1초 넘게 묵은 명령은 버린다(달리는 중에 온 명령은 다 달리고 받는다) */
  ramT: 'bb_ramT',
  /** 1 = 떠날 때 제 표적을 겨눈다. 0 = ramA 각도로 */
  ramAim: 'bb_ramAim',
  ramA: 'bb_ramA',
  /** 달릴 거리(기본 700) · 전조 시간(기본 0.9) */
  ramLen: 'bb_ramLen',
  ramDelay: 'bb_ramDelay',
  /** 늘 때마다 1.8초 비틀거린다 */
  clash: 'bb_clash',
  /** 이때까지는 사냥 중에도 제 기술(돌진 · 기름 털기)을 쓰지 않는다: 바른 쪽이 돌진 때를 맞추는 무늬 동안 */
  calm: 'bb_calm',
  /** 양념 길 한 장이 가는 시간(기본 3) · 이때까지 +2 · 1 이면 바르지 않는다 */
  trail: 'bb_trail',
  boost: 'bb_boost',
  noTrail: 'bb_noTrail',
  /** 벗은 쪽이 앉아 있다(1) · 몇 번째로 벗었나 · 벗은 쪽의 id */
  naked: 'bb_naked',
  nakedSeq: 'bb_nakedSeq',
  nakedId: 'bb_nakedId',
});

export const ORDER_GUARD = 0;
export const ORDER_HUNT = 1;
export const ORDER_TEND = 2;

/** 돌진 */
export const RAM = Object.freeze({ len: 700, width: 84, delay: 0.9, speedMul: 5.6, hitR: 44, damage: 16, stuck: 1.2 });
/** 양념 길 한 장 */
export const TRAIL = Object.freeze({ every: 40, r: 34, delay: 0.45, duration: 3, tick: 0.5, damage: 4, slow: 0.35 });
const TRAIL_BURN: StatusApply[] = [{ id: 'burn', power: 2, duration: 2 }];
/** 가위치기에서 부딪쳤을 때 */
export const CLASH_DAZE = 1.8;

const GUARD_REACH = 110;
/** 이보다 묵은 돌진 명령은 버린다 */
const STALE = 1.0;
/** 얼었다 풀린 뒤 다시 까는 돌진 전조의 가장 짧은 길이 */
const REWIND = 0.45;
const OIL = Object.freeze({ windup: 0.6, count: 6, near: 120, far: 220, mark: 50, air: 0.85, damage: 10 });

// e.data 칸: tw_m 상태 · tw_t 상태가 끝나는 때 · tw_a 돌진 각 · tw_len 거리 · tw_x0/y0 떠난 자리 · tw_px/py 지난 틱 자리 · tw_n 달린 틱 · tw_seen 지난 onTick 때
// tw_rs / tw_cs 읽은 명령 번호 · tw_next 다음 사냥 기술 · tw_alt 번갈이 · tw_lx/ly/lt 길 · tw_k1/k2 금
const M_FREE = 0;
const M_WIND = 1;
const M_RUN = 2;
const M_STUCK = 3;
const M_DAZE = 4;
const M_OIL = 5;

/** 이 싸움의 반반(쓰러지는 중이면 null) */
function banbanOf(ctx: EnemyCtx): Enemy | null {
  const b = bossOf(ctx.world);
  return b !== null && b.defId === 'banban' && b.hp > 0 ? b : null;
}

function mode(e: Enemy, m: number, until: number): void {
  e.data.tw_m = m;
  e.data.tw_t = until;
}

/** 돌진 준비: 전조 선을 굳힌다 */
function windRam(e: Enemy, ctx: EnemyCtx, angle: number, len: number, delay: number): void {
  const d = e.data;
  d.tw_a = angle;
  d.tw_len = len;
  ctx.stop(e);
  ctx.setAnim(e, 'windup');
  ctx.zone(e, { x: e.x, y: e.y, angle, shape: { kind: 'line', len, width: RAM.width }, visual: 'telegraph', delay, duration: 0, damage: 0 });
  ctx.fx('dust', e.x - Math.cos(angle) * e.radius * 0.6, e.y + 10, { a: angle + Math.PI, s: 0.9, c: P.batter });
  mode(e, M_WIND, ctx.time + delay);
}

function runRam(e: Enemy, ctx: EnemyCtx): void {
  const d = e.data;
  const a = d.tw_a ?? 0;
  const len = d.tw_len ?? RAM.len;
  const x0 = d.tw_x0 ?? e.x;
  const y0 = d.tw_y0 ?? e.y;
  const n = d.tw_n ?? 0;
  const moved = Math.hypot(e.x - (d.tw_px ?? e.x), e.y - (d.tw_py ?? e.y));
  const per = e.def.speed * RAM.speedMul * ctx.dt;
  if (Math.hypot(e.x - x0, e.y - y0) >= len - 1 || n > 150) {
    ctx.stop(e);
    ctx.setAnim(e, 'idle');
    ctx.fx('dust', e.x, e.y + 10, { s: 1.2, c: P.batter });
    mode(e, M_FREE, 0);
    return;
  }
  if (n >= 3 && moved < per * 0.25) {
    // 벽이나 소품에 박혔다
    ctx.stop(e);
    ctx.setAnim(e, 'stun');
    ctx.fx('shake', e.x, e.y, { s: 0.3 });
    ctx.fx('shell', e.x + Math.cos(a) * e.radius, e.y + Math.sin(a) * e.radius - 20, { n: 5, c: P.batter });
    ctx.fx('sfx', e.x, e.y, { str: 'wall_hit' });
    mode(e, M_STUCK, ctx.time + RAM.stuck);
    return;
  }
  d.tw_px = e.x;
  d.tw_py = e.y;
  d.tw_n = n + 1;
  const far = len + 200;
  ctx.moveToward(e, x0 + Math.cos(a) * far, y0 + Math.sin(a) * far, RAM.speedMul);
  ctx.setAnim(e, 'attack');
  // 몸보다 한 걸음 앞을 친다: 몸통 박치기가 먼저 닿아 돌진을 삼키지 않게
  ctx.hurtPlayersIn(e, e.x + Math.cos(a) * per, e.y + Math.sin(a) * per, RAM.hitR, RAM.damage);
  if (n % 6 === 0) ctx.fx('dust', e.x, e.y + 12, { a: a + Math.PI, s: 0.8, c: P.batter });
}

/** 기름 털기: 몸을 털어 둘레 여섯 자리에 기름방울을 떨군다 */
function shakeOil(e: Enemy, ctx: EnemyCtx): void {
  const o = OIL;
  const base = ctx.rng.angle();
  for (let i = 0; i < o.count; i++) {
    const a = base + (i / o.count) * Math.PI * 2 + ctx.rng.range(-0.35, 0.35);
    const r = ctx.rng.range(o.near, o.far);
    const tx = e.x + Math.cos(a) * r;
    const ty = e.y + Math.sin(a) * r;
    ctx.zone(e, { x: tx, y: ty, shape: { kind: 'circle', r: o.mark }, visual: 'telegraph', delay: o.air, duration: 0, damage: 0 });
    ctx.shoot(e, { proj: 'eb.oil', angle: a, speed: r / o.air, damage: o.damage, tx, ty });
  }
  ctx.fx('ember', e.x, e.y - 20, { n: 6, c: P.persimmon });
}

/** 반반이 지나온 자리에 양념 한 장 */
function layTrail(b: Enemy, ctx: EnemyCtx): void {
  const extra = ctx.time < (b.data[BB.boost] ?? 0) ? 2 : 0;
  const t = TRAIL;
  ctx.zone(b, {
    x: b.x,
    y: b.y,
    shape: { kind: 'circle', r: t.r },
    visual: 'fire',
    color: P.glaze,
    element: 'fire',
    delay: t.delay,
    duration: (b.data[BB.trail] ?? t.duration) + extra,
    tick: t.tick,
    damage: t.damage,
    slow: t.slow,
    status: TRAIL_BURN,
  });
}

function trailTick(e: Enemy, ctx: EnemyCtx, b: Enemy | null): void {
  const d = e.data;
  const m = d.tw_m ?? M_FREE;
  if (b === null || b.data[BB.noTrail] === 1 || m === M_STUCK || m === M_DAZE || e.spawnT > 0) {
    d.tw_lt = 0;
    return;
  }
  if (d.tw_lt !== 1) {
    d.tw_lt = 1;
    d.tw_lx = b.x;
    d.tw_ly = b.y;
    return;
  }
  if (Math.hypot(b.x - (d.tw_lx ?? b.x), b.y - (d.tw_ly ?? b.y)) < TRAIL.every) return;
  d.tw_lx = b.x;
  d.tw_ly = b.y;
  layTrail(b, ctx);
}

/** 명령 대기 중(M_FREE)일 때의 걸음 */
function follow(e: Enemy, ctx: EnemyCtx, b: Enemy | null): void {
  const d = e.data;
  const order = b === null ? ORDER_HUNT : (b.data[BB.order] ?? ORDER_GUARD);
  if (order === ORDER_GUARD && b !== null) {
    const t = ctx.target(b);
    const a = t !== null ? Math.atan2(t.y - b.y, t.x - b.x) : b.facing > 0 ? 0 : Math.PI;
    stand(e, ctx, b.x + Math.cos(a) * GUARD_REACH, b.y + Math.sin(a) * GUARD_REACH);
    return;
  }
  if (order === ORDER_TEND && b !== null) {
    stand(e, ctx, b.data[BB.tx] ?? e.x, b.data[BB.ty] ?? e.y);
    return;
  }
  // 사냥: 엔진의 쫓기 걸음을 그대로 두고, 제 시계로 돌진과 기름 털기를 번갈아 쓴다
  if (d.tw_next === undefined) d.tw_next = ctx.time + ctx.rng.range(3.4, 4.2);
  const calm = b !== null ? (b.data[BB.calm] ?? 0) : 0;
  if (ctx.time < calm) {
    // 바른 쪽이 돌진 때를 맞추는 동안은 제 기술을 미룬다
    d.tw_next = Math.max(d.tw_next, calm + 0.6);
    return;
  }
  if (ctx.time < d.tw_next || ctx.target(e) === null) return;
  d.tw_next = ctx.time + ctx.rng.range(3.4, 4.2);
  d.tw_alt = d.tw_alt === 1 ? 0 : 1;
  if (d.tw_alt === 1) {
    windRam(e, ctx, ctx.aim(e), RAM.len, RAM.delay);
  } else {
    ctx.stop(e);
    ctx.setAnim(e, 'windup');
    mode(e, M_OIL, ctx.time + OIL.windup);
  }
}

/** (x, y) 로 가서 선다 */
function stand(e: Enemy, ctx: EnemyCtx, x: number, y: number): void {
  if (Math.hypot(x - e.x, y - e.y) <= 12) {
    ctx.stop(e);
    ctx.setAnim(e, 'idle');
  } else {
    ctx.moveToward(e, x, y, 1.3);
  }
}

export default defineEnemy({
  id: 'twiginjjok',
  name: { ko: '튀긴 쪽' },
  blurb: { ko: '옷이 두껍다. 옷이 깨지면 주저앉는다.' },
  lore: [{ ko: '아무리 때려도 옷만 깨진다. 옷은 또 입는다.' }, { ko: '바른 쪽이 없으면 옷 입혀 줄 닭이 없다.' }],
  tier: 'heavy',
  look: {
    body: 'rooster',
    size: 124,
    palette: { body: P.batter, wing: P.henBrown, tail: P.henBrown, mark: P.paperAged },
    comb: 'single',
    tail: 'stub',
    eye: 'angry',
    beak: 'short',
    pattern: 'batter',
    extras: [{ kind: 'armor', color: P.batter }],
    gait: 0.4,
  },
  hp: 176,
  speed: 100,
  radius: 40,
  mass: 60,
  touch: 12,
  xp: 0,
  // 걸음은 onTick 이 정한다. chase 로 두는 까닭: 엔진이 걷는 동안의 동작(walk)을 끊김 없이 돌려 준다
  move: { kind: 'chase' },
  noLeader: true,
  quietDeath: true,
  immune: ['stun'],
  onSpawn(e, ctx) {
    const b = banbanOf(ctx);
    e.data.tw_m = M_FREE;
    e.data.tw_rs = b?.data[BB.ramSeq] ?? 0;
    e.data.tw_cs = b?.data[BB.clash] ?? 0;
  },
  onTick(e, ctx) {
    const d = e.data;
    // 얼어 있던 동안에는 onTick 이 돌지 않는다. 풀리면 그동안 꺼진 전조를 다시 깔고 남은 준비를 마저 하고,
    // 달리던 돌진은 거기서 끝낸다(멈춰 선 것을 벽에 박힌 것으로 읽지 않게)
    const seen = d.tw_seen ?? ctx.time;
    d.tw_seen = ctx.time;
    if (ctx.time - seen > ctx.dt * 1.5) {
      if (d.tw_m === M_WIND) windRam(e, ctx, d.tw_a ?? 0, d.tw_len ?? RAM.len, Math.max((d.tw_t ?? 0) - seen, REWIND));
      else if (d.tw_m === M_RUN) {
        ctx.setAnim(e, 'idle');
        mode(e, M_FREE, 0);
      }
    }
    const b = banbanOf(ctx);
    if (b !== null) {
      const cs = b.data[BB.clash] ?? 0;
      if (cs > (d.tw_cs ?? 0)) {
        d.tw_cs = cs;
        ctx.fx('shell', e.x, e.y - 30, { n: 6, c: P.batter });
        mode(e, M_DAZE, ctx.time + CLASH_DAZE);
      }
      const rs = b.data[BB.ramSeq] ?? 0;
      if (rs > (d.tw_rs ?? 0) && (d.tw_m ?? M_FREE) === M_FREE) {
        d.tw_rs = rs;
        if (ctx.time - (b.data[BB.ramT] ?? 0) <= STALE) {
          const a = b.data[BB.ramAim] === 1 ? ctx.aim(e) : (b.data[BB.ramA] ?? ctx.aim(e));
          windRam(e, ctx, a, b.data[BB.ramLen] ?? RAM.len, b.data[BB.ramDelay] ?? RAM.delay);
        }
      }
    }
    trailTick(e, ctx, b);

    const m = d.tw_m ?? M_FREE;
    const until = d.tw_t ?? 0;
    switch (m) {
      case M_WIND:
        ctx.stop(e);
        ctx.setAnim(e, 'windup');
        if (ctx.time >= until - 1e-6) {
          d.tw_x0 = e.x;
          d.tw_y0 = e.y;
          d.tw_px = e.x;
          d.tw_py = e.y;
          d.tw_n = 0;
          mode(e, M_RUN, 0);
          ctx.fx('sfx', e.x, e.y, { str: 'swish' });
          runRam(e, ctx);
        }
        return;
      case M_RUN:
        runRam(e, ctx);
        return;
      case M_STUCK:
      case M_DAZE:
        ctx.stop(e);
        ctx.setAnim(e, 'stun');
        if (ctx.time >= until - 1e-6) {
          ctx.setAnim(e, 'idle');
          mode(e, M_FREE, 0);
        }
        return;
      case M_OIL:
        ctx.stop(e);
        ctx.setAnim(e, 'windup');
        if (ctx.time >= until - 1e-6) {
          shakeOil(e, ctx);
          ctx.setAnim(e, 'idle');
          mode(e, M_FREE, 0);
        }
        return;
      default:
        follow(e, ctx, b);
    }
  },
  onHurt(e, ctx) {
    const d = e.data;
    ctx.fx('shell', e.x, e.y - 24, { n: 2, c: P.batter });
    const r = e.maxHp > 0 ? e.hp / e.maxHp : 0;
    // 옷에 금이 간다: 2/3 · 1/3 을 처음 지날 때
    if (r <= 2 / 3 && d.tw_k1 !== 1) {
      d.tw_k1 = 1;
      ctx.fx('shell', e.x, e.y - 24, { n: 8, c: P.batter });
      ctx.fx('shake', e.x, e.y, { s: 0.2 });
    }
    if (r <= 1 / 3 && d.tw_k2 !== 1) {
      d.tw_k2 = 1;
      ctx.fx('shell', e.x, e.y - 24, { n: 8, c: P.batter });
      ctx.fx('shake', e.x, e.y, { s: 0.2 });
    }
  },
  onDeath(e, ctx) {
    const b = banbanOf(ctx);
    if (b === null) return;
    // 옷이 다 깨졌다: 그 자리에 맨살로 주저앉는다
    ctx.fx('shell', e.x, e.y - 20, { n: 16, c: P.batter });
    ctx.fx('flash', e.x, e.y, { s: 0.25, c: P.batter });
    ctx.fx('sfx', e.x, e.y, { str: 'egg_crack' });
    const n = ctx.spawn('beoseunjjok', e.x, e.y, { spawnT: 0.2 });
    b.data[BB.naked] = 1;
    b.data[BB.nakedSeq] = (b.data[BB.nakedSeq] ?? 0) + 1;
    b.data[BB.nakedId] = n !== null ? n.id : -1;
  },
});
