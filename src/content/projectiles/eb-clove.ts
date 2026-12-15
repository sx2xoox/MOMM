import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 마늘 한 쪽 (docs/plan/bosses.md 5장 「재료 넣기」 · 14.1). 통마늘이 갈라질 때 사방으로 곧게 튄다.
 * 따로 쏘는 일은 없다. 수치는 eb.garlic 의 CLOVES 에 있다.
 */
export default defineProjectile({
  id: 'eb.clove',
  look: { shape: 'seed', color: P.henCream, core: P.paperLit },
  radius: 7,
  motion: { kind: 'linear' },
});
