import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

const FIRE_R = 48;

/**
 * 화승총의 불살. 곧게 날아가 닭을 꿰뚫는다.
 * args[0] = 1 이면 사라진 자리에 짧은 도깨비불 장판을 남긴다(4단계), args[1] = 장판의 틱당 기본 피해.
 */
export default defineProjectile({
  id: 'follow-p.hwaseung',
  look: { shape: 'flame', color: P.wisp, core: P.white, trail: 'ember', glow: 0.6 },
  radius: 6,
  motion: { kind: 'linear' },
  onExpire(p, ctx) {
    if ((p.args[0] ?? 0) < 1) return;
    // ctx.zone 은 엔진이 area · duration 을 곱한다
    ctx.zone({
      x: p.x,
      y: p.y,
      shape: { kind: 'circle', r: FIRE_R },
      visual: 'fire',
      color: P.wisp,
      duration: 1.5,
      tick: 0.5,
      damage: p.args[1] ?? 0,
      element: 'fire',
    });
  },
});
