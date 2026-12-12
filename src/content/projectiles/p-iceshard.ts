import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 얼음 조각. 팽이가 언 닭을 갈면(팽이치기 3단계) 그 닭 둘레에서 아무 쪽으로 튄다. */
export default defineProjectile({
  id: 'p.iceshard',
  look: { shape: 'shard', color: P.ice, core: P.white, trail: 'frost', glow: 0.3 },
  radius: 5,
  motion: { kind: 'linear' },
});
