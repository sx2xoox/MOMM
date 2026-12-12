import { defineMetaUpgrade } from '@/sim/registry';

/** 주판. 특전 shopDiscount:n: 장 값 -8% × n. 엔진의 상한 40% 에 5단계가 꼭 닿는다. */
const COST = [250, 450, 800, 1450, 2600];

export default defineMetaUpgrade({
  id: 'jupan',
  name: { ko: '주판' },
  desc: { ko: '장에서 값을 깎는다.' },
  detail: [{ ko: '단계마다 장 값 -8%. 5단계까지' }],
  icon: { motif: 'seal' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  perk: 'shopDiscount',
  requires: { id: 'bokjori', rank: 1 },
  at: [4, 3],
});
