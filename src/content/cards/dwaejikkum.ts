import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 돼지꿈 (cards.md §12). 주운 엽전에 엽전 배율 +12%(장마다)를 붙인다. 패가 바로 주는 엽전(addCoins)에는 붙지 않는다. */
export default defineCard({
  id: 'dwaejikkum',
  name: { ko: '돼지꿈' },
  desc: { ko: '엽전을 더 많이 줍는다.' },
  detail: [{ ko: '장마다 엽전 +12%' }],
  suit: 'luck',
  rank: 'pi',
  icon: { motif: 'pouch', variant: 1, tint: P.gardenia },
  mods: (n) => [{ stat: 'coinGain', pct: 0.12 * n }],
});
