import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 떨어져 터지는 범위. 던지는 쪽이 같은 크기의 전조 원을 미리 깔아 둔다 */
export const EGG_BLAST = 46;

/**
 * 알. 던져서 떨어진다(0.9초). 날아가는 동안은 맞지 않고, 떨어진 자리 둘레를 친다.
 * 던지는 쪽은 ctx.shoot 에 tx, ty 를 주고, 그 자리에 전조(원, delay 0.9)를 깐다.
 */
export default defineProjectile({
  id: 'eb.egg',
  look: { shape: 'egg', color: P.henCream, core: P.white },
  radius: 8,
  motion: { kind: 'lob', airtime: 0.9 },
  onExpireEnemy(p, ctx) {
    ctx.hurtPlayersIn(ctx.world.getEnemy(p.ownerId), p.x, p.y, EGG_BLAST, p.damage);
    ctx.fx('shell', p.x, p.y, { n: 6 });
    ctx.fx('dust', p.x, p.y, { s: 1 });
  },
});
