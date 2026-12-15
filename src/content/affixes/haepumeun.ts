import { enemyEvery } from '@/content/_lib/clock';
import { P } from '@/render/palette';
import { defineAffix } from '@/sim/registry';
import type { Enemy } from '@/sim/types';

/** 0.5초마다 반지름 200 안의 다른 닭이 최대 체력의 1.25%씩(초당 2.5%) 아문다 */
const SUN = Object.freeze({ radius: 200, every: 0.5, share: 0.0125 });
/** 아문 닭의 연출은 두 번에 한 번(1초에 한 번까지) */
const FX_EVERY = 2;
/** 둘레를 담는 그릇 (닭 쪽 코드는 방장에서 한 줄로만 돈다) */
const near: Enemy[] = [];

/**
 * 해 품은. 곁에 있는 닭의 상처가 아문다. 우두머리는 빼고, 제 상처는 아물지 않는다.
 * 무리 한가운데 서 있으면 둘레를 아무리 쳐도 더디다. 이 닭부터 잡는다.
 */
export default defineAffix({
  id: 'haepumeun',
  name: { ko: '해 품은' },
  desc: { ko: '곁에 있는 닭의 상처가 아문다.' },
  aura: { kind: 'dawn', color: P.dawn },
  minDepth: 28,
  onTick(e, ctx) {
    if (!enemyEvery(e, ctx, 'haepumeun', SUN.every)) return;
    const k = ((e.data.hpm_k ?? 0) + 1) % FX_EVERY;
    e.data.hpm_k = k;
    ctx.world.enemiesInCircle(e.x, e.y, SUN.radius, near);
    for (let i = 0; i < near.length; i++) {
      const m = near[i]!;
      if (m === e || m.dead || m.boss !== null || m.hp >= m.maxHp) continue;
      ctx.heal(m, m.maxHp * SUN.share);
      if (k === 0) ctx.fx('heal', m.x, m.y, { c: P.dawn });
    }
    near.length = 0;
  },
});
