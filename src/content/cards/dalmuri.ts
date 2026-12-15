import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 달무리 (cards.md §10). 범위 +8% × 장수. 패가 내는 범위(ar)도 함께 넓어진다 */
export default defineCard({
  id: 'dalmuri',
  name: { ko: '달무리' },
  desc: { ko: '범위가 넓어진다.' },
  detail: [{ ko: '장마다 범위 +8%' }],
  suit: 'moon',
  rank: 'pi',
  icon: { motif: 'fullmoon', variant: 1, tint: P.moon },
  mods: (n) => [{ stat: 'area', pct: 0.08 * n }],
});
