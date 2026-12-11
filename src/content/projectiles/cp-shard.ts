import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/**
 * 얼음 조각. 패(서릿발)가 쏘는 단 하나의 탄이다. 곧게 간다.
 * 속도 · 사거리 · 피해는 쏘는 쪽(ctx.volley)이 준다. 닭의 eb.shard 와 모양은 같고 색이 찬 색이다.
 */
export default defineProjectile({
  id: 'cp.shard',
  look: { shape: 'shard', color: P.ice, core: P.white, trail: 'frost' },
  radius: 5,
  motion: { kind: 'linear' },
});
