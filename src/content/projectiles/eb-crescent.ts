import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 칼바람. 오골의 검기(docs/plan/bosses.md 9장, 14.1). 칼날개를 들었다가 날리는 초승달이다.
 * 그림은 너비 130 쯤으로 크게 그리고, 맞는 폭은 80(반지름 40)이다: 날을 보고 진행 방향 옆으로 비키면 된다.
 * blade 꼴은 반지름 1 에 너비가 2.94 라서 scale 1.1(그림 반지름 44)이면 너비 130 이다(설계서 표의 2.6 은 너비 306 이 된다).
 * 곧게 날고 스스로 하는 일은 없다. 빠르기 · 피해는 쏘는 쪽이 정한다. 닭의 탄이라 주사색 날에 먹 꼬리다.
 */
export default defineProjectile({
  id: 'eb.crescent',
  look: { shape: 'blade', color: P.cinnabar, core: P.paperLit, trail: 'ink', scale: 1.1 },
  radius: 40,
  motion: { kind: 'linear' },
});
