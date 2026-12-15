import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 벼락 맞을 놈 (cards.md §7). 대장닭과 우두머리를 칠 때 치명타 확률이 장마다 +10%p(10 · 20 · 30%p) */
export default defineCard({
  id: 'byeorangnom',
  name: { ko: '벼락 맞을 놈' },
  desc: { ko: '대장닭과 우두머리가 치명타를 잘 맞는다.' },
  detail: [{ ko: '대장닭·우두머리에게 치명타 확률 +10%' }, { ko: '장마다 +10%' }],
  suit: 'shock',
  rank: 'tti',
  icon: { motif: 'comb', variant: 1, tint: P.violet },
  hooks: {
    modifyHit(ctx, spec, target) {
      if (!target.leader && target.boss === null) return;
      spec.critAdd = (spec.critAdd ?? 0) + 0.1 * ctx.level;
    },
  },
});
