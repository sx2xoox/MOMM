import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 살깃. 쏜 속도로 나가다 0.4초에 멈추고(60쯤 간다), 0.8초까지 떠 있다가 560 으로 곧게 간다.
 * 떠 있는 동안이 전조다. 흰닭 · 긴꼬리 · 금궤지기가 쏜다. 닭의 탄이라 더운 색이다:
 * 흰 눈밭(흰닭의 깃눈) 위에서도 떠 있는 깃이 보이게 몸은 감색, 깃대만 밝게. 그림은 크고 맞는 둘레(6)는 그대로
 */
export default defineProjectile({
  id: 'eb.quill',
  look: { shape: 'feather', scale: 1.75, color: P.persimmon, core: P.dawnHot, trail: 'line', glow: 0.25 },
  radius: 6,
  motion: { kind: 'hang', hold: 0.8, then: 560 },
});
