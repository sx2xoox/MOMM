import { enemyEvery } from '@/content/_lib/clock';
import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, WorldView } from '@/sim/types';
import { bossOf } from '../bosses/_kit';

/**
 * 해알 — 어미의 곁닭 (docs/plan/bosses.md 13장 「볕과 그늘」 · 14.3). 아직 깨지 않은 해다. 볕살은 여기서 나온다.
 * 맞지 않는다(guard 0). 밤손님의 탄은 여기서 멈춘다. 기절 · 둔화 · 얼음 · 화상 · 중독을 받지 않는다.
 * 어미가 단계 1 에 일어서면 둥지 자리에 드러난다. 어미 b.data 를 onTick 이 읽는다:
 *  EGG_NEST  그 자리에 선다(단계 1–2, 품기 동안, 어미가 도로 앉을 때).
 *  EGG_ROLL  벽에서 220 안쪽의 네모 안을 곧게 구르다 네모 끝에서 꺾인다(들어온 각을 되비친다). 88 로 구른다.
 *            구르는 동안 0.5초마다 몸 둘레 64 를 친다(구르는 해에 깔린다).
 * 꺾일 점(EM.tx · EM.ty)과 방향(EM.hx · EM.hy)은 어미 b.data 에 둔다. 어미가 startRoll 로 굴리기 시작하고, 꺾는 셈은 이 닭이 한다.
 * 어미가 쓰러지는 중이면 선다. 엔진이 걷을 때 조용히 사라진다(quietDeath).
 */

/** 우두머리(어미) data 의 칸 */
export const EM = Object.freeze({
  /** 해알의 자세: EGG_NEST · EGG_ROLL */
  egg: 'em_egg',
  /** 해알의 id */
  id: 'em_eggId',
  /** 구르는 방향(단위 벡터) */
  hx: 'em_hx',
  hy: 'em_hy',
  /** 다음에 꺾일 점 */
  tx: 'em_tx',
  ty: 'em_ty',
});
export const EGG_NEST = 0;
export const EGG_ROLL = 1;

/** 구르는 네모: 벽에서 이만큼 안쪽 */
export const ROLL_INSET = 220;
/** 구르는 빠르기 = speed × 0.8 = 88 */
export const ROLL_MUL = 0.8;
/** 구르는 해에 깔린다 */
export const ROLL_HIT = Object.freeze({ every: 0.5, r: 64, damage: 18 });
export const HAEAL_RADIUS = 54;

/** 구르는 네모의 반폭 · 반높이 */
function box(world: WorldView): { X: number; Y: number } {
  return { X: Math.max(20, world.arena.w / 2 - ROLL_INSET), Y: Math.max(20, world.arena.h / 2 - ROLL_INSET) };
}

/** (x, y) 에서 (hx, hy) 로 곧게 가다 네모 끝에 닿는 점. 이미 끝 밖이면 그 축을 되비쳐 안쪽으로 돌린다 */
function turnPoint(world: WorldView, x: number, y: number, hx: number, hy: number): { x: number; y: number; hx: number; hy: number } {
  const { X, Y } = box(world);
  let vx = hx;
  let vy = hy;
  if ((x >= X - 1 && vx > 0) || (x <= -X + 1 && vx < 0)) vx = -vx;
  if ((y >= Y - 1 && vy > 0) || (y <= -Y + 1 && vy < 0)) vy = -vy;
  let t = Infinity;
  if (vx > 1e-6) t = Math.min(t, (X - x) / vx);
  else if (vx < -1e-6) t = Math.min(t, (-X - x) / vx);
  if (vy > 1e-6) t = Math.min(t, (Y - y) / vy);
  else if (vy < -1e-6) t = Math.min(t, (-Y - y) / vy);
  if (!Number.isFinite(t) || t < 0) t = 0;
  return { x: Math.max(-X, Math.min(X, x + vx * t)), y: Math.max(-Y, Math.min(Y, y + vy * t)), hx: vx, hy: vy };
}

/** 어미가 해알을 굴리기 시작한다: angle 쪽으로 첫 꺾일 점을 적는다 */
export function startRoll(b: Enemy, egg: Enemy, world: WorldView, angle: number): void {
  const p = turnPoint(world, egg.x, egg.y, Math.cos(angle), Math.sin(angle));
  b.data[EM.hx] = p.hx;
  b.data[EM.hy] = p.hy;
  b.data[EM.tx] = p.x;
  b.data[EM.ty] = p.y;
  b.data[EM.egg] = EGG_ROLL;
}

/** 꺾일 점에 닿았다: 닿은 끝의 축을 되비쳐 다음 꺾일 점을 적는다 */
function bounce(b: Enemy, world: WorldView, x: number, y: number): void {
  const { X, Y } = box(world);
  let hx = b.data[EM.hx] ?? 1;
  let hy = b.data[EM.hy] ?? 0;
  if (Math.abs(Math.abs(x) - X) < 2) hx = x > 0 ? -Math.abs(hx) : Math.abs(hx);
  if (Math.abs(Math.abs(y) - Y) < 2) hy = y > 0 ? -Math.abs(hy) : Math.abs(hy);
  const p = turnPoint(world, x, y, hx, hy);
  b.data[EM.hx] = p.hx;
  b.data[EM.hy] = p.hy;
  b.data[EM.tx] = p.x;
  b.data[EM.ty] = p.y;
}

export default defineEnemy({
  id: 'haeal',
  name: { ko: '해' },
  blurb: { ko: '아직 깨지 않은 알이다. 볕이 여기서 나온다.' },
  lore: [{ ko: '맞지 않는다. 쏘아도 따뜻해질 뿐이다.' }, { ko: '어미가 품고 있는 동안은 밤이다.' }],
  tier: 'heavy',
  look: {
    body: 'egg',
    size: 120,
    palette: { body: P.dawn, mark: P.dawnHot },
    pattern: 'solid',
    aura: { kind: 'glow', color: P.dawnHot },
    gait: 0,
  },
  hp: 1,
  speed: 110,
  radius: HAEAL_RADIUS,
  mass: 1000000,
  touch: 0,
  xp: 0,
  move: { kind: 'static' },
  flying: true,
  noLeader: true,
  quietDeath: true,
  immune: ['stun', 'slow', 'freeze', 'burn', 'poison'],
  guard() {
    return 0;
  },
  onTick(e, ctx) {
    const b = bossOf(ctx.world);
    if (b === null || b.hp <= 0 || (b.data[EM.egg] ?? EGG_NEST) !== EGG_ROLL) {
      ctx.stop(e);
      ctx.setAnim(e, 'idle');
      return;
    }
    let tx = b.data[EM.tx] ?? e.x;
    let ty = b.data[EM.ty] ?? e.y;
    const step = e.def.speed * ROLL_MUL * ctx.dt;
    if (Math.hypot(tx - e.x, ty - e.y) <= step + 0.5) {
      bounce(b, ctx.world, tx, ty);
      tx = b.data[EM.tx] ?? e.x;
      ty = b.data[EM.ty] ?? e.y;
    }
    ctx.moveToward(e, tx, ty, ROLL_MUL);
    ctx.setAnim(e, 'walk');
    if (enemyEvery(e, ctx, 'haeal_roll', ROLL_HIT.every)) ctx.hurtPlayersIn(e, e.x, e.y, ROLL_HIT.r, ROLL_HIT.damage);
  },
});
