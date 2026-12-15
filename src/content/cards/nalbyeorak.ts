import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { crowing, gate, lv } from './_lib';

const UP = -Math.PI / 2;
const AGAIN = 6;

/**
 * 날벼락 (cards.md §7). 울기 시작한 닭에게 벼락이 떨어진다: 벼락 피해 lv(30) × 장수와 기절 0.6초. 같은 닭에게는 6초에 한 번.
 * 피해가 울음 게이지를 깎고(피해 ÷ 최대 체력 × 1.5), 기절하는 동안 게이지가 멈춘다. 오래 우는 우두머리는 6초마다 다시 맞는다.
 * 0.1초마다 닭을 훑는다(한 훅에서 0.1초에 한 번을 넘기지 않는다, §1 한도).
 */
export default defineCard({
  id: 'nalbyeorak',
  name: { ko: '날벼락' },
  desc: { ko: '울기 시작한 닭에게 벼락이 떨어진다.' },
  detail: [{ ko: '벼락 피해 30과 기절 0.6초' }, { ko: '같은 닭에게는 6초에 한 번' }, { ko: '장마다 피해 +30' }],
  suit: 'shock',
  rank: 'tti',
  icon: { motif: 'beak', variant: 1, tint: P.violet },
  hooks: {
    onTick(ctx) {
      if (!ctx.every('scan', 0.1)) return;
      for (const e of ctx.world.enemies) {
        if (e.dead || e.spawnT > 0 || !crowing(e)) continue;
        if (!gate(ctx, 'struck', e.id, AGAIN)) continue;
        ctx.hit(e, { damage: lv(ctx, 30) * ctx.level, element: 'shock', status: [{ id: 'stun', power: 1, duration: 0.6 }] });
        ctx.fx('beam', e.x, e.y, { a: UP, s: 320, c: P.violet });
        ctx.fx('spark', e.x, e.y, { c: P.violet, n: 8 });
      }
    },
  },
});
