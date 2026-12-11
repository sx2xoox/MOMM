import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 놋젓가락 (cards.md §7). 치명타 확률이 장마다 +5%p(5 … 25%p). 벼락 기운의 치명타 길에 불을 붙이는 패 */
export default defineCard({
  id: 'notjeotgarak',
  name: { ko: '놋젓가락' },
  desc: { ko: '치명타가 자주 난다.' },
  detail: [{ ko: '장마다 치명타 확률 +5%' }],
  suit: 'shock',
  rank: 'pi',
  icon: { motif: 'static', tint: P.violet },
  mods: (stacks) => [{ stat: 'critChance', add: 0.05 * stacks }],
});
