import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 담뱃대 각성의 연기 범. 벽을 지나 닭을 쫓아가며 닭 하나를 한 번씩 치고 지나간다.
 * 지나간 길에는 담뱃대가 0.5초마다 작은 구름을 흘린다(담뱃대의 update). 연기 꼬리가 범의 꼬리다.
 */
export default defineProjectile({
  id: 'p.smokecat',
  look: { shape: 'smoke', scale: 2, color: P.venom, core: P.white, trail: 'smoke', glow: 0.4 },
  radius: 24,
  motion: { kind: 'homing', turn: 2.4, range: 600 },
  ghost: true,
  onHit: () => false,
});
