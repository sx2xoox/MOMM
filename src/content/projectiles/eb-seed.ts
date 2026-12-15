import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 씨앗. 휜다. args[0] = 휘는 정도(rad/초). 부호를 번갈아 주면 좌우로 갈라진다. */
export default defineProjectile({
  id: 'eb.seed',
  look: { shape: 'seed', color: P.persimmon, core: P.dawn },
  radius: 4,
  motion: { kind: 'curve', turn: 0 },
});
