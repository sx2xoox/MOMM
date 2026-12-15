import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 정화수 (cards.md §10). 달 피해 +10% × 장수 */
export default defineCard({
  id: 'jeonghwasu',
  name: { ko: '정화수' },
  desc: { ko: '달 피해가 는다.' },
  detail: [{ ko: '장마다 달 피해 +10%' }],
  suit: 'moon',
  rank: 'pi',
  // 사발에 담긴 물과 그 위의 달
  icon: { motif: 'tide', variant: 1, tint: P.moon },
  mods: (n) => [{ stat: 'dmgMoon', pct: 0.1 * n }],
});
