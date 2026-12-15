import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 삿갓 (cards.md §9). 닭의 공격을 흘릴 확률 +3%p 씩(3 … 15%p). 흘리기의 한도 60% 는 엔진이 지킨다. */
export default defineCard({
  id: 'satgat',
  name: { ko: '삿갓' },
  desc: { ko: '닭의 공격을 가끔 흘린다.' },
  detail: [{ ko: '장마다 흘릴 확률 +3%' }],
  suit: 'shadow',
  rank: 'pi',
  icon: { motif: 'sumbakkokjil', tint: P.shade },
  mods: (n) => [{ stat: 'evade', add: 0.03 * n }],
});
