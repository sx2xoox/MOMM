import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 옥수수알. 작고 많다. */
export default defineProjectile({
  id: 'eb.kernel',
  look: { shape: 'kernel', color: P.dawn, core: P.dawnHot },
  radius: 3.5,
  motion: { kind: 'linear' },
});
