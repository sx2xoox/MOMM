import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 떨어진 자리를 치는 범위. 던지는 쪽은 이보다 조금 큰 전조 원(44)을 미리 깔아 둔다 */
export const SAUCE_SPLASH = 40;
/** 남는 끈적한 자리 */
export const SAUCE_PUDDLE = 64;

/**
 * 양념 덩이. 던져서 떨어진다(0.9초). 날아가는 동안은 맞지 않는다.
 * 떨어지면 둘레를 치고, 피해 없이 발만 붙드는 끈적한 자리를 5초 남긴다.
 * 던지는 쪽은 ctx.shoot 에 tx, ty 를 주고 그 자리에 전조(원, delay 0.9)를 깐다.
 */
export default defineProjectile({
  id: 'eb.sauce',
  look: { shape: 'ink', color: P.glaze, core: P.persimmon, trail: 'dots' },
  radius: 9,
  motion: { kind: 'lob', airtime: 0.9 },
  onExpireEnemy(p, ctx) {
    const owner = ctx.world.getEnemy(p.ownerId);
    ctx.hurtPlayersIn(owner, p.x, p.y, SAUCE_SPLASH, p.damage);
    ctx.fx('ink', p.x, p.y, { s: 1.2, n: 6, c: P.glaze });
    ctx.zone(owner, {
      x: p.x,
      y: p.y,
      shape: { kind: 'circle', r: SAUCE_PUDDLE },
      visual: 'web',
      color: P.glaze,
      delay: 0.45,
      duration: 5,
      damage: 0,
      slow: 0.4,
    });
  },
});
