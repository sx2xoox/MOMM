import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 모이알. 닭 탄의 기본형: 곧게, 느리지 않게. */
export default defineProjectile({
  id: 'eb.pellet',
  look: { shape: 'pellet', color: P.vermilion, core: P.dawnHot },
  radius: 5,
  motion: { kind: 'linear' },
});
