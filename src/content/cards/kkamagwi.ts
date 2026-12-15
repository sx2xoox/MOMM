import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 까마귀 (cards.md §9). 그림자 피해 +10% 씩. 이름 족보 고도리의 한 마리다. */
export default defineCard({
  id: 'kkamagwi',
  name: { ko: '까마귀' },
  desc: { ko: '그림자 피해가 는다.' },
  detail: [{ ko: '장마다 그림자 피해 +10%' }],
  suit: 'shadow',
  rank: 'pi',
  icon: { motif: 'crow', tint: P.shade },
  mods: (n) => [{ stat: 'dmgShadow', pct: 0.1 * n }],
});
