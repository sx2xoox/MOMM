import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 갈대 (cards.md §11). 장마다 바람 피해 +10%. */
export default defineCard({
  id: 'galdae',
  name: { ko: '갈대' },
  desc: { ko: '바람 피해가 는다.' },
  detail: [{ ko: '장마다 바람 피해 +10%' }],
  suit: 'wind',
  rank: 'pi',
  icon: { motif: 'reed', variant: 0, tint: P.jade },
  mods: (n) => [{ stat: 'dmgWind', pct: 0.1 * n }],
});
