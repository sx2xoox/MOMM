import { defineMetaUpgrade } from '@/sim/registry';

/** 약탕기. 특전 actHeal:n: 우두머리 뒤 회복 BOSS_HEAL 0.5 + ACT_HEAL_STEP 0.15 × n. healing 배율은 그 위에 곱한다. */
const COST = [2000, 6000];

export default defineMetaUpgrade({
  id: 'yaktanggi',
  name: { ko: '약탕기' },
  desc: { ko: '우두머리를 넘긴 뒤 더 많이 낫는다.' },
  detail: [{ ko: '우두머리 뒤 회복 50% → 65% → 80%' }],
  icon: { motif: 'peach' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  perk: 'actHeal',
  requires: { id: 'doroni', rank: 1 },
  at: [5, 0],
});
