import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 번갯불 콩 (cards.md §7). 연장의 쏘는 속도가 장마다 +6%(6 … 30%) */
export default defineCard({
  id: 'beongaetbulkong',
  name: { ko: '번갯불 콩' },
  desc: { ko: '연장을 더 빨리 쏜다.' },
  detail: [{ ko: '장마다 쏘는 속도 +6%' }],
  suit: 'shock',
  rank: 'pi',
  icon: { motif: 'sparkring', tint: P.violet },
  mods: (stacks) => [{ stat: 'fireRate', pct: 0.06 * stacks }],
});
