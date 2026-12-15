import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 솜이불 (cards.md §6). 최대 체력만 올린다. */
export default defineCard({
  id: 'somibul',
  name: { ko: '솜이불' },
  desc: { ko: '체력이 는다.' },
  detail: [{ ko: '장마다 최대 체력 +10' }],
  suit: 'frost',
  rank: 'pi',
  icon: { motif: 'bundle', variant: 0, tint: P.ice },
  mods: (n) => [{ stat: 'maxHp', add: 10 * n }],
});
