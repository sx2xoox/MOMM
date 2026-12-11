import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import { ar } from '../skills/_lib';
import { daljip } from './p-firecan';

/**
 * 쥐불놀이 4단계: 다 돈 깡통을 논둑으로 던진다(0.45초). 떨어진 자리 둘레 56 이 불탄다.
 * 비기(달집태우기)면 그 자리에 달집이 4초 동안 탄다.
 */
export default defineProjectile({
  id: 'p.firetoss',
  look: { shape: 'flame', color: P.wisp, core: P.white, trail: 'ember', glow: 0.5 },
  radius: 8,
  motion: { kind: 'lob', airtime: 0.45 },
  ghost: true,
  onExpire(p, ctx) {
    const r = ar(ctx, 56);
    ctx.hitCircle(p.x, p.y, r, {
      damage: 10,
      element: 'fire',
      knockback: 160,
      status: [{ id: 'burn', power: 4, duration: 3 }],
    });
    ctx.fx('explode', p.x, p.y, { s: r, c: P.wisp, n: 0 });
    if (ctx.awakened) daljip(ctx, p.x, p.y);
  },
});
