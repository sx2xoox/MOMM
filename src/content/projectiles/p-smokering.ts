import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 담뱃대 4단계의 고리 연기. 곧게 멀리 지나가며 닿는 닭을 모두 중독시킨다. 구름은 남기지 않는다. */
export default defineProjectile({
  id: 'p.smokering',
  look: { shape: 'ring', color: P.venom, trail: 'smoke' },
  radius: 26,
  motion: { kind: 'linear' },
  onHit: () => false,
});
