import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/**
 * 까치 (cards.md §12). 운만 올린다. 운은 고르기에서 높은 급 패의 몫을 키우고(offers.rankWeights),
 * 닭이 홍시를 떨굴 확률을 키운다(pickups). 고도리(족보)의 한 마리다.
 */
export default defineCard({
  id: 'kkachi',
  name: { ko: '까치' },
  desc: { ko: '귀한 패와 떨어지는 물건이 는다.' },
  detail: [{ ko: '장마다 운 +0.2' }],
  suit: 'luck',
  rank: 'pi',
  icon: { motif: 'magpie', variant: 0, tint: P.gardenia },
  mods: (n) => [{ stat: 'luck', add: 0.2 * n }],
});
