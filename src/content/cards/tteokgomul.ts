import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 떡고물 (cards.md §12). 주운 낟알에 낟알 배율 +5%(장마다)를 붙인다. 피박(족보)의 한 장이다. */
export default defineCard({
  id: 'tteokgomul',
  name: { ko: '떡고물' },
  desc: { ko: '낟알이 조금씩 더 붙는다.' },
  detail: [{ ko: '장마다 낟알 +5%' }],
  suit: 'luck',
  rank: 'pi',
  icon: { motif: 'ricecake', variant: 2, tint: P.gardenia },
  mods: (n) => [{ stat: 'xpGain', pct: 0.05 * n }],
});
