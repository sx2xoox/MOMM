import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/**
 * 먹구름 (cards.md §7). 벼락 피해가 장마다 +10%.
 * 감전이 옆 닭에게 넘기는 피해는 맞은 피해의 비율이라 이 스탯을 다시 타지 않는다.
 */
export default defineCard({
  id: 'meokgureum',
  name: { ko: '먹구름' },
  desc: { ko: '벼락 피해가 는다.' },
  detail: [{ ko: '장마다 벼락 피해 +10%' }],
  suit: 'shock',
  rank: 'pi',
  icon: { motif: 'stormcloud', tint: P.violet },
  mods: (stacks) => [{ stat: 'dmgShock', pct: 0.1 * stacks }],
});
