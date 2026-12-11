import { defineMetaUpgrade } from '@/sim/registry';

/** 다락 · 가장 비싼 깃털 살림. 특전 extraChoice: 단계 올림의 고를 것 3 → 4. 깊이 20 의 두 갈래를 셋으로 되돌린다. */
export default defineMetaUpgrade({
  id: 'darak',
  name: { ko: '다락' },
  desc: { ko: '고를 것이 하나 는다.' },
  detail: [{ ko: '단계가 오를 때 고를 것 3 → 4' }],
  icon: { motif: 'key' },
  maxRank: 1,
  cost: () => 12000,
  currency: 'feathers',
  perk: 'extraChoice',
  requires: { id: 'daejanggan', rank: 1 },
  at: [6, 4],
});
