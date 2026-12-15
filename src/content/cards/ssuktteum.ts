import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/**
 * 쑥뜸 (cards.md §8). 1초에 체력 +0.15(장마다). 다섯 장이면 1분에 45.
 * regen 은 엔진이 체력을 직접 올리므로 onHeal 을 부르지 않는다(병 주고 약 주고와 묶이지 않는다).
 */
export default defineCard({
  id: 'ssuktteum',
  name: { ko: '쑥뜸' },
  desc: { ko: '체력이 천천히 돌아온다.' },
  detail: [{ ko: '장마다 1초에 체력 +0.15' }],
  suit: 'poison',
  rank: 'pi',
  icon: { motif: 'incense', variant: 0, tint: P.venom },
  mods: (stacks) => [{ stat: 'regen', add: 0.15 * stacks }],
});
