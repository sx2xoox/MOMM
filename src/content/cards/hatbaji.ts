import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/** 핫바지 (cards.md §6). 방어를 얹는 대신 걸음이 굼떠지는 손해 패. */
export default defineCard({
  id: 'hatbaji',
  name: { ko: '핫바지' },
  desc: { ko: '덜 아프게 맞는다. 대신 걸음이 굼뜨다.' },
  detail: [{ ko: '받는 피해 -1.5 (최소 1은 받는다)' }, { ko: '이동 속도 -5%' }, { ko: '장마다 한 번씩 더' }],
  suit: 'frost',
  rank: 'tti',
  icon: { motif: 'snowman', variant: 1, tint: P.ice },
  unlock: 'ach.heotgeoreum',
  mods: (n) => [
    { stat: 'armor', add: 1.5 * n },
    { stat: 'moveSpeed', pct: -0.05 * n },
  ],
});
