import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 떨어진 자리를 치는 범위. 던지는 쪽은 같은 크기의 전조 원(delay = 체공 1.0)을 미리 깐다 */
export const BROTH_SPLASH = 56;
/** 체공 시간 */
export const BROTH_AIRTIME = 1.0;
/** 떨어진 뒤 끓는 자리 */
export const BROTH_POOL = Object.freeze({ radius: 56, delay: 0.45, duration: 4, tick: 0.5, damage: 4 });

/**
 * 국물 한 국자 (docs/plan/bosses.md 5장 · 14.1). 가마솥이 퍼서 던진다(1.0초 체공, 날아가는 동안은 맞지 않는다).
 * 떨어진 자리 둘레 56 을 치고, 그 자리가 4초 끓는다(끓는 자리도 0.45초 전조 뒤에 붙는다).
 * 던지는 쪽은 ctx.shoot 에 tx, ty 를 주고 전조 원을 깐다. damage 가 떨어질 때의 피해다.
 */
export default defineProjectile({
  id: 'eb.broth',
  look: { shape: 'orb', color: P.persimmon, core: P.dawnHot, trail: 'dots', glow: 0.3 },
  radius: 12,
  motion: { kind: 'lob', airtime: BROTH_AIRTIME },
  onExpireEnemy(p, ctx) {
    const owner = ctx.world.getEnemy(p.ownerId);
    ctx.hurtPlayersIn(owner, p.x, p.y, BROTH_SPLASH, p.damage);
    const f = BROTH_POOL;
    ctx.zone(owner, {
      x: p.x,
      y: p.y,
      shape: { kind: 'circle', r: f.radius },
      visual: 'fire',
      color: P.persimmon,
      element: 'fire',
      delay: f.delay,
      duration: f.duration,
      tick: f.tick,
      damage: f.damage,
    });
    ctx.fx('ink', p.x, p.y, { s: 1.1, n: 6, c: P.persimmon });
    ctx.fx('dust', p.x, p.y, { s: 0.9, c: P.white });
  },
});
