import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 독버섯 (cards.md §8). 독 기운의 직접 피해(독 연장, 독 구름의 틱)가 는다. 중독 틱은 상태이상 세기를 따른다 */
export default defineCard({
  id: 'dokbeoseot',
  name: { ko: '독버섯' },
  desc: { ko: '독 피해가 는다.' },
  detail: [{ ko: '장마다 독 피해 +10%' }],
  suit: 'poison',
  rank: 'pi',
  icon: { motif: 'mushroom', variant: 1, tint: P.venom },
  mods: (stacks) => [{ stat: 'dmgPoison', pct: 0.1 * stacks }],
});
