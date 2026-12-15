import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 통마늘이 굴러가다 갈라지기까지(초). 쏘는 쪽이 life 로 준다 */
export const GARLIC_LIFE = 1.5;
/** 갈라져 나오는 쪽 */
export const CLOVES = Object.freeze({ count: 6, speed: 230, damage: 7, life: 1.6 });

/**
 * 통마늘 (docs/plan/bosses.md 5장 「재료 넣기」 · 14.1). 빠르게 나가 점점 느려지다가 멈춰 선다(감속 270, 300 이면 1.1초쯤).
 * 멈춘 마늘은 잠깐 바닥에 있다가 쏜 지 1.5초에 여섯 쪽으로 갈라져 사방으로 튄다. 밤손님에 맞으면 갈라지지 않고 끝난다.
 * 쏘는 쪽은 life 에 GARLIC_LIFE 를 준다.
 */
export default defineProjectile({
  id: 'eb.garlic',
  look: { shape: 'bead', color: P.henCream, core: P.paperLit, scale: 1.4 },
  radius: 14,
  motion: { kind: 'accel', accel: -270, min: 0 },
  onExpireEnemy(p, ctx) {
    const owner = ctx.world.getEnemy(p.ownerId);
    ctx.fx('shell', p.x, p.y, { n: 4, c: P.henCream });
    // 솥이 이미 쓰러졌으면 갈라질 것도 없다(싸움이 끝나면 닭 탄은 모두 지워진다)
    if (owner === null || owner.dead) return;
    const c = CLOVES;
    for (let i = 0; i < c.count; i++) {
      const a = p.angle + (i / c.count) * Math.PI * 2;
      ctx.shoot(owner, { proj: 'eb.clove', x: p.x, y: p.y, angle: a, speed: c.speed, damage: c.damage, life: c.life });
    }
  },
});
