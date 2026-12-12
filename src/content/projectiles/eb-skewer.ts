import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 꼬치. 알바와 주방장이 던진다. 길고 가늘게 곧장 날아온다. 닭의 탄이라 더운 색이다. */
export default defineProjectile({
  id: 'eb.skewer',
  look: { shape: 'needle', scale: 1.6, color: P.dawn, core: P.dawnHot, trail: 'line' },
  radius: 5,
  motion: { kind: 'linear' },
});
