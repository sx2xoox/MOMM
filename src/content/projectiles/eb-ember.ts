import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 불씨. 느리다. 오래 남아 길을 막는다. */
export default defineProjectile({
  id: 'eb.ember',
  look: { shape: 'flame', color: P.vermilion, core: P.dawn, glow: 0.6 },
  radius: 6,
  motion: { kind: 'linear' },
});
