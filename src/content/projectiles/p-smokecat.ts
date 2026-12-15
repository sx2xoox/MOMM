import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 담뱃대 각성의 연기 범. 벽을 지나 닭을 쫓아가며 닭 하나를 한 번씩 치고 지나간다.
 * 지나간 길에는 담뱃대가 0.5초마다 작은 구름을 흘린다(담뱃대의 update).
 * 그림: 설계서는 연기 뭉치(smoke, 2.0)에 머리와 꼬리 두 덩이를 바랐다. 뭉치 그림은 연기 뭉치(p.puff)와 똑같이 둥글어
 * 밤 싸움에서 범이 뭉치와 갈리지 않았고, 2.0 이면 그 밑의 닭과 전조를 5초 동안 덮었다.
 * 그래서 둥근 머리에 갈라진 꼬리(wisp)를 연기 빛으로 그린다. 길이 약 80 · 높이 약 45 로 머리가 쫓는 쪽을 본다.
 */
export default defineProjectile({
  id: 'p.smokecat',
  look: { shape: 'wisp', color: P.venom, core: P.white, trail: 'smoke', glow: 0.4 },
  radius: 24,
  motion: { kind: 'homing', turn: 2.4, range: 600 },
  ghost: true,
  onHit: () => false,
});
