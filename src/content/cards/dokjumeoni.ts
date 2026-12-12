import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 독주머니 (cards.md §8). 화상 · 중독의 초당 피해, 서리가 쌓이는 양, 감전 · 저주 · 둔화가 전부 세게 든다(장마다 +8%) */
export default defineCard({
  id: 'dokjumeoni',
  name: { ko: '독주머니' },
  desc: { ko: '상태이상이 더 세게 든다.' },
  detail: [{ ko: '장마다 상태이상 세기 +8%' }],
  suit: 'poison',
  rank: 'pi',
  icon: { motif: 'pouch', variant: 0, tint: P.venom },
  mods: (stacks) => [{ stat: 'statusPower', pct: 0.08 * stacks }],
});
