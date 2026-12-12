import { P } from '@/render/palette';
import { defineAffix } from '@/sim/registry';

/** 배부른. 질기고 크지만 굼뜨다. 넷째 길목부터 붙는다. */
export default defineAffix({
  id: 'guide-baebureun',
  name: { ko: '배부른' },
  desc: { ko: '질기고 크지만 굼뜨다.' },
  hpMul: 1.6,
  speedMul: 0.8,
  scaleMul: 1.15,
  aura: { kind: 'glow', color: P.persimmon },
  minDepth: 4,
});
