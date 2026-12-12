import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/**
 * 판돈 (cards.md §12). 대장닭을 쓰러뜨리면 엽전 장수 × (1 + 그 무리에서 몇 번째 대장인가).
 * 1장이면 첫 대장 2 · 둘째 3 · 셋째 4. 엔진이 떨구는 대장 엽전(1 + 2 × 거듭 횟수)과는 따로 곧장 든다.
 */
export default defineCard({
  id: 'pandon',
  name: { ko: '판돈' },
  desc: { ko: '대장닭이 쓰러질 때마다 엽전이 생긴다.' },
  detail: [{ ko: '처음 잡으면 엽전 +2' }, { ko: '같은 무리에서 거듭 잡으면 +1씩 더' }, { ko: '장마다 전부 한 번 더' }],
  suit: 'luck',
  rank: 'tti',
  icon: { motif: 'coin', variant: 2, tint: P.gardenia },
  hooks: {
    onUsurp(ctx, ev) {
      ctx.addCoins(ctx.level * (1 + ev.usurp));
      ctx.fx('spark', ev.x, ev.y, { n: 4 + ev.usurp * 2, c: P.gardenia });
    },
  },
});
