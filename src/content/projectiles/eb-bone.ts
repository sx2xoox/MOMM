import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 뼈. 돌면서 곧게 간다. */
export default defineProjectile({
  id: 'eb.bone',
  look: { shape: 'bone', color: P.dawnHot, core: P.white, spin: 9 },
  radius: 7,
  motion: { kind: 'linear' },
});
