import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 침. 닿으면 느려진다 — 둔화는 쏘는 쪽이 status 로 건다. */
export default defineProjectile({
  id: 'eb.ink',
  look: { shape: 'ink', color: P.cinnabar, core: P.persimmon, trail: 'dots' },
  radius: 6,
  motion: { kind: 'linear' },
});
