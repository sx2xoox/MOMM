import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 껍데기 조각. 곧게 간다. */
export default defineProjectile({
  id: 'eb.shard',
  look: { shape: 'shard', color: P.dawnHot, core: P.white },
  radius: 5,
  motion: { kind: 'linear' },
});
