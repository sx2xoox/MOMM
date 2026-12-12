import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 불티. 큰 불꽃(불꽃놀이 5단계)과 맞부딪친 고(고싸움 3단계)에서 사방으로 튄다. 맞으면 사라진다. */
export default defineProjectile({
  id: 'p.bulti',
  look: { shape: 'flame', scale: 0.7, color: P.wisp, trail: 'ember', glow: 0.4 },
  radius: 5,
  motion: { kind: 'linear' },
});
