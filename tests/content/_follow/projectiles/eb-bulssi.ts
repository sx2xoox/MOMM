import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 불씨. 홰장군이 뿌리는 닭의 탄. 곧게 날아온다. 닭의 탄이라 더운 색이다. */
export default defineProjectile({
  id: 'follow-eb.bulssi',
  look: { shape: 'orb', color: P.persimmon, core: P.dawn, trail: 'ember' },
  radius: 7,
  motion: { kind: 'linear' },
});
