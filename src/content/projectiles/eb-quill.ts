import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 살깃. 쏜 속도로 나가다 0.4초에 멈추고(60쯤 간다), 0.8초까지 떠 있다가 560 으로 곧게 간다.
 * 떠 있는 동안이 전조다. 긴꼬리와 금궤지기가 쏜다. 닭의 탄이라 더운 색이다.
 */
export default defineProjectile({
  id: 'eb.quill',
  look: { shape: 'feather', scale: 1.3, color: P.dawnHot, core: P.white, trail: 'line', glow: 0.2 },
  radius: 6,
  motion: { kind: 'hang', hold: 0.8, then: 560 },
});
