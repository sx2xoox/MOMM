import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 굴러가는 알 (알할멈의 굴리기, docs/plan/bosses.md 3장 · 14.1). 곧게 구른다. 빠르기 · 수명 · 피해는 쏘는 쪽이 정한다.
 * 닭의 탄이라 다른 알(곁닭)은 건드리지 않고 지나간다. 벽에 닿거나 수명이 다하면 깨진다.
 */
export default defineProjectile({
  id: 'eb.roll',
  look: { shape: 'egg', color: P.henCream, core: P.paperLit, trail: 'dots', spin: 6 },
  radius: 16,
  motion: { kind: 'linear' },
  onExpireEnemy(p, ctx) {
    ctx.fx('shell', p.x, p.y, { n: 8, s: 1.4, c: P.henCream });
  },
});
