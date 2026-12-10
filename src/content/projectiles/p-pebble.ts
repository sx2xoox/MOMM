import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 새총의 조약돌. */
export default defineProjectile({
  id: 'p.pebble',
  look: { shape: 'stone', color: P.celadon, core: P.white, trail: 'line' },
  radius: 5,
  motion: { kind: 'linear' },
});
