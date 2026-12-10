import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

const BLAST = 72;

/**
 * 쥐불놀이의 깡통. 밤손님 둘레를 돈다(args[0] = 시작 각도). 닭을 몇이든 지나가며 태운다.
 * 비기를 얻었으면 다 돌고 난 자리에서 터진다.
 */
export default defineProjectile({
  id: 'p.firecan',
  look: { shape: 'flame', color: P.wisp, core: P.white, trail: 'ember', glow: 0.6 },
  radius: 9,
  motion: { kind: 'orbit', radius: 62, angVel: 5.4 },
  ghost: true,
  // 도는 깡통은 닳지 않는다
  onHit: () => false,
  onExpire(p, ctx) {
    if (!ctx.awakened) return;
    const r = BLAST * ctx.stat('area');
    ctx.hitCircle(p.x, p.y, r, {
      damage: 16,
      element: 'fire',
      knockback: 200,
      status: [{ id: 'burn', power: 5, duration: 3 }],
    });
    ctx.fx('explode', p.x, p.y, { s: r, c: P.wisp });
  },
});
