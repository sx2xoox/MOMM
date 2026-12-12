import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import { ar } from '../weapons/_lib';

/** 등잔이 떨어진 자리의 타격 */
const DROP_R = 40;
/** 3단계: 기름이 튀어 붙는 작은 불 */
const SPLASH = 3;
const SPLASH_MIN = 70;
const SPLASH_MAX = 110;
const SMALL_R = 30;
const BURN: StatusApply[] = [{ id: 'burn', power: 3, duration: 1.5 }];
/** 4단계: 불바다를 지나온 닭은 오래 탄다 */
const BURN_HOT: StatusApply[] = [{ id: 'burn', power: 5, duration: 4 }];

/**
 * 등잔. 0.55초 동안 던져 올라갔다가 떨어지며 불바다를 깐다. 날아가는 동안은 맞지 않는다.
 * args = [등잔 단계, 작은 등잔이면 1]. 떨어진 자리의 타격은 p.damage 가 아니라 기본 피해 6 이다.
 * 불바다: 1단계 반지름 62 에서 초당 10 씩 번진다(3.5초 뒤 97). 2단계는 70 에서 초당 18.
 */
export default defineProjectile({
  id: 'p.lamp',
  look: { shape: 'bead', scale: 1.2, color: P.wisp, core: P.white, trail: 'ember', glow: 0.6, spin: 3 },
  radius: 8,
  motion: { kind: 'lob', airtime: 0.55 },
  onExpire(p, ctx) {
    const lv = ctx.level;
    const burn = lv >= 4 ? BURN_HOT : BURN;
    const tick = lv >= 3 ? 5 : 4;
    if (p.args[1] === 1) {
      // 작은 불: 떨어지는 피해도, 번지는 것도 없다
      ctx.zone({ x: p.x, y: p.y, shape: { kind: 'circle', r: SMALL_R }, visual: 'fire', color: P.wisp, duration: 2, tick: 0.5, damage: tick, element: 'fire', status: burn });
      ctx.fx('ember', p.x, p.y, { n: 3, s: 0.6 });
      return;
    }
    ctx.hitCircle(p.x, p.y, ar(ctx, DROP_R), { damage: 6, element: 'fire', knockback: 80 });
    ctx.zone({
      x: p.x,
      y: p.y,
      shape: { kind: 'circle', r: lv >= 2 ? 70 : 62 },
      visual: 'fire',
      color: P.wisp,
      duration: 3.5,
      tick: 0.5,
      damage: tick,
      element: 'fire',
      grow: lv >= 2 ? 18 : 10,
      status: burn,
    });
    ctx.fx('ember', p.x, p.y, { n: 8, s: 1.2 });
    if (lv < 3) return;
    for (let i = 0; i < SPLASH; i++) {
      const a = ctx.rng.angle();
      const d = ctx.rng.range(SPLASH_MIN, SPLASH_MAX);
      ctx.shoot({
        proj: 'p.lamp',
        x: p.x,
        y: p.y,
        angle: a,
        speed: 1,
        damage: 0,
        element: 'fire',
        tx: p.x + Math.cos(a) * d,
        ty: p.y + Math.sin(a) * d,
        size: 0.5,
        args: [lv, 1],
      });
    }
  },
});
