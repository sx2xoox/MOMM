import { defineMetaUpgrade } from '@/sim/registry';

/** 복조리. 운 +0.1 씩. 고르기의 급 몫이 1 + LUCK_PULL × 운 으로 당겨진다(LUCK_PULL 띠 0.5 · 열끗 1 · 광 1.5). */
const COST = [350, 700, 1400, 2800, 5500];

export default defineMetaUpgrade({
  id: 'bokjori',
  name: { ko: '복조리' },
  desc: { ko: '귀한 패가 더 자주 걸린다.' },
  detail: [{ ko: '단계마다 운 +0.1. 5단계까지' }, { ko: '운 1이면 띠 ×1.5 · 열끗 ×2 · 광 ×2.5' }],
  icon: { motif: 'magpie' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'luck', add: 0.1 * n }],
  requires: { id: 'ssamjitdon', rank: 1 },
  at: [3, 3],
});
