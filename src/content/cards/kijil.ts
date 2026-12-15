import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 키질 (cards.md §11). 장마다 밀어내는 힘 +15%(15 … 75%). */
export default defineCard({
  id: 'kijil',
  name: { ko: '키질' },
  desc: { ko: '닭을 더 멀리 밀어낸다.' },
  detail: [{ ko: '장마다 밀어내는 힘 +15%' }],
  suit: 'wind',
  rank: 'pi',
  icon: { motif: 'fan', variant: 0, tint: P.jade },
  mods: (n) => [{ stat: 'knockback', pct: 0.15 * n }],
});
