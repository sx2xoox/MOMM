import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 짚신 (cards.md §11). 장마다 이동 속도 +4%(4 … 20%). */
export default defineCard({
  id: 'jipsin',
  name: { ko: '짚신' },
  desc: { ko: '걸음이 빨라진다.' },
  detail: [{ ko: '장마다 이동 속도 +4%' }],
  suit: 'wind',
  rank: 'pi',
  icon: { motif: 'sandal', variant: 1, tint: P.jade },
  mods: (n) => [{ stat: 'moveSpeed', pct: 0.04 * n }],
});
