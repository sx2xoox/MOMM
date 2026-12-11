import { defineMetaUpgrade } from '@/sim/registry';

/** 뒷문 · 발 줄의 끝(황금알). 회피 횟수 +1. */
export default defineMetaUpgrade({
  id: 'dwitmun',
  name: { ko: '뒷문' },
  desc: { ko: '한 번 더 피한다.' },
  detail: [{ ko: '회피 횟수 +1' }],
  icon: { motif: 'gate' },
  maxRank: 1,
  cost: () => 100,
  currency: 'eggs',
  mods: (n) => [{ stat: 'dashCharges', add: n }],
  requires: { id: 'mangnu', rank: 1 },
  at: [7, 2],
});
