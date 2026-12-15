import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 북 5단계의 북소리. 둥근 소리 고리가 앞으로 굴러가며 닿는 닭을 모두 지나간다. */
export default defineProjectile({
  id: 'p.boom',
  look: { shape: 'ring', scale: 1.4, color: P.celadon, trail: 'none', glow: 0.3 },
  radius: 40,
  motion: { kind: 'linear' },
  // 지나가는 소리는 닳지 않는다
  onHit: () => false,
});
