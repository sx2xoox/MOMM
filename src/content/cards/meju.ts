import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 메주 (cards.md §8). 어느 기운이든 장판 · 아군 · 상태이상이 오래 간다(장마다 +8%) */
export default defineCard({
  id: 'meju',
  name: { ko: '메주' },
  desc: { ko: '장판과 상태이상이 오래 간다.' },
  detail: [{ ko: '장마다 지속 시간 +8%' }],
  suit: 'poison',
  rank: 'pi',
  icon: { motif: 'emberjar', variant: 0, tint: P.venom },
  mods: (stacks) => [{ stat: 'duration', pct: 0.08 * stacks }],
});
