import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 감씨. 휘어 날아온다. args[0] 을 주면 그 값만큼 휜다(좌우 번갈아 휘게 할 때). 닭의 탄이라 더운 색이다. */
export default defineProjectile({
  id: 'guide-eb.gamssi',
  look: { shape: 'seed', color: P.persimmon, core: P.dawn },
  radius: 6,
  motion: { kind: 'curve', turn: 0.9 },
});
