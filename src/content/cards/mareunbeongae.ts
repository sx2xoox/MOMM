import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/**
 * 마른번개 (cards.md §7). 치명타 맞은 닭이 감전된다: 세기 0.3, 4초, 번지는 횟수 1 + 장수(2 · 3 · 4 · 5 · 6).
 * 번지는 것은 엔진의 감전 규칙이다. 감전된 닭이 맞을 때마다 140 안의 가장 가까운 닭에게 맞은 피해의 30%를 넘기고 횟수를 하나 쓴다.
 * 패가 낸 피해에도 번진다.
 */
export default defineCard({
  id: 'mareunbeongae',
  name: { ko: '마른번개' },
  desc: { ko: '치명타 맞은 닭이 감전된다.' },
  detail: [{ ko: '감전된 닭이 맞으면 옆 닭도 30% 맞는다' }, { ko: '2번까지 번진다. 장마다 +1번' }],
  suit: 'shock',
  rank: 'pi',
  icon: { motif: 'bolt', tint: P.violet },
  hooks: {
    onCrit(ctx, ev) {
      ctx.applyStatus(ev.target, { id: 'shock', power: 0.3, stacks: 1 + ctx.level, duration: 4 });
    },
  },
});
