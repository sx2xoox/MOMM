import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 깃. 빠르다. 쏘는 쪽이 속도를 높게 준다. */
export default defineProjectile({
  id: 'eb.feather',
  look: { shape: 'feather', color: P.persimmon, core: P.dawnHot, trail: 'line' },
  radius: 5,
  motion: { kind: 'linear' },
});
