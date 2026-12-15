import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 액막이연. 연날리기 비기에서 줄을 끊고 날려 보낸 연이다. 곧게 날며 닭을 얼마든지 꿰뚫는다.
 * 훅이 없다: 피해와 저주는 쏘는 쪽(allies/yeon)이 ShootSpec 에 실어 보낸다.
 */
export default defineProjectile({
  id: 'p.yeon',
  look: { shape: 'blade', color: P.jade, core: P.white, trail: 'line', glow: 0.4 },
  radius: 12,
  motion: { kind: 'linear' },
  ghost: true,
});
