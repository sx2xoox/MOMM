import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 발 없는 말 (cards.md §11). 장마다 사거리 +8%(8 … 40%). 솔개(멀수록 세다)의 짝이다. */
export default defineCard({
  id: 'baleomneunmal',
  name: { ko: '발 없는 말' },
  desc: { ko: '연장이 더 멀리 닿는다.' },
  detail: [{ ko: '장마다 사거리 +8%' }],
  suit: 'wind',
  rank: 'pi',
  icon: { motif: 'swallow', variant: 2, tint: P.jade },
  mods: (n) => [{ stat: 'range', pct: 0.08 * n }],
});
