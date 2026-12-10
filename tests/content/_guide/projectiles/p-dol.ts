import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 돌팔매의 돌. 곧게 날아간다. 밤손님의 탄이라 찬 색이다. */
export default defineProjectile({
  id: 'guide-p.dol',
  look: { shape: 'stone', color: P.celadon, core: P.white, trail: 'line' },
  radius: 6,
  motion: { kind: 'linear' },
});
