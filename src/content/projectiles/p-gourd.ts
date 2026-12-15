import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { later, mark } from '../weapons/_lib';
import type { Spot } from '../weapons/_lib';

/** 회오리: 반지름 · 끄는 힘 (각성하면 커진다) */
const VORTEX_R = 130;
const VORTEX_R_AWAKE = 170;
const PULL = 150;
const PULL_AWAKE = 195;
/** 4단계: 내뱉은 자리에 남는 작은 회오리 */
const SMALL_R = 80;
const SMALL_PULL = 110;
/** 내뱉기: 피해 · 미는 힘 (작은 회오리는 따로) */
const SPIT = 18;
const SPIT_KNOCK = 380;
const SMALL_SPIT = 8;
const SMALL_KNOCK = 200;
/** 각성: 이 체력 비율 아래의 졸개를 삼킨다. 한 번에 여덟까지, 약은 다섯까지 */
const SWALLOW_AT = 0.12;
const SWALLOW_MAX = 8;
const HEAL_MAX = 5;

/** 호리병의 회오리를 적어 두는 이름. 호리병의 update 가 3 · 5단계 셈에 읽는다 */
export const VORTEX = 'vx';

/**
 * 회오리 하나를 깐다. 2단계부터 끝나는 시각에 안의 닭을 내뱉는다(호리병의 update 가 due 로 부른다).
 * small = 4단계의 작은 회오리. 작은 것은 내뱉어도 더 남기지 않는다.
 */
export function vortex(ctx: PlayerCtx, x: number, y: number, small: boolean): void {
  const lv = ctx.level;
  const awake = ctx.awakened;
  const z = ctx.zone({
    x,
    y,
    shape: { kind: 'circle', r: small ? SMALL_R : awake ? VORTEX_R_AWAKE : VORTEX_R },
    visual: 'wind',
    color: P.jade,
    duration: small ? 1.2 : 2.6,
    tick: 0.4,
    damage: small ? 4 : lv >= 3 ? 7 : 6,
    element: 'wind',
    pull: small ? SMALL_PULL : awake ? PULL_AWAKE : PULL,
  });
  const s = mark(ctx, VORTEX, z);
  if (lv < 2) return;
  later(ctx, s.until - ctx.time, (c) => spit(c, s, small));
}

/** 끝나는 회오리: (각성) 다 죽어 가는 닭을 삼키고, 남은 닭을 바깥으로 내뱉는다 */
function spit(ctx: PlayerCtx, s: Spot, small: boolean): void {
  // 맞히는 동안 다른 enemiesIn 이 같은 그릇을 쓰지 않게 옮겨 둔다
  const inside = ctx.enemiesIn(s.x, s.y, s.r).slice();
  let swallowed = 0;
  if (!small && ctx.awakened) {
    for (const e of inside) {
      if (swallowed >= SWALLOW_MAX) break;
      if (e.dead || e.elite || e.boss !== null || e.hp > e.maxHp * SWALLOW_AT) continue;
      ctx.hit(e, { damage: e.hp + 1, element: 'wind', raw: true });
      swallowed++;
    }
    if (swallowed > 0) {
      ctx.heal(Math.min(HEAL_MAX, swallowed));
      ctx.fx('ring', s.x, s.y, { s: 36, c: P.jade });
    }
  }
  const damage = (small ? SMALL_SPIT : SPIT) * (1 + 0.2 * swallowed);
  const knockback = small ? SMALL_KNOCK : SPIT_KNOCK;
  for (const e of inside) {
    if (e.dead) continue;
    ctx.hit(e, { damage, element: 'wind', knockback, dirX: e.x - s.x, dirY: e.y - s.y });
  }
  ctx.fx('ring', s.x, s.y, { s: s.r, c: P.jade });
  ctx.fx('leaf', s.x, s.y, { n: small ? 5 : 10, s: s.r / 70 });
  if (!small && ctx.level >= 4) vortex(ctx, s.x, s.y, true);
}

/**
 * 호리병. 0.5초 동안 던져 올라갔다가 떨어진 자리에 회오리를 연다. 날아가는 동안은 맞지 않는다.
 * args = [호리병 단계, 각성이면 1]. 떨어진 자리의 셈은 쏜 연장의 손잡이(ctx)에서 단계를 읽는다.
 */
export default defineProjectile({
  id: 'p.gourd',
  look: { shape: 'seed', scale: 1.6, color: P.jade, core: P.white, trail: 'line', spin: 6 },
  radius: 8,
  motion: { kind: 'lob', airtime: 0.5 },
  onExpire(p, ctx) {
    vortex(ctx, p.x, p.y, false);
    ctx.fx('leaf', p.x, p.y, { n: 6, s: 1 });
  },
});
