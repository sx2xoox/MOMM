import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 나는 놈 (cards.md §11). 대장닭 · 우두머리에게 주는 피해 장마다 +8%(8 … 40%). 엔진이 dmgVsLeader 를 곱한다. */
export default defineCard({
  id: 'naneunnom',
  name: { ko: '나는 놈' },
  desc: { ko: '대장닭과 우두머리를 더 세게 친다.' },
  detail: [{ ko: '대장닭·우두머리에게 피해 +8%' }, { ko: '장마다 +8%' }],
  suit: 'wind',
  rank: 'pi',
  icon: { motif: 'flag', variant: 1, tint: P.jade },
  unlock: 'ach.ogyeong',
  mods: (n) => [{ stat: 'dmgVsLeader', pct: 0.08 * n }],
});
