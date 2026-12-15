import { defineMetaUpgrade } from '@/sim/registry';

/** 툇마루. 특전 restBoost: 쉼터에서 채우는 몫이 REST_HEAL 0.35 → REST_HEAL_BOOSTED 0.5. */
export default defineMetaUpgrade({
  id: 'toenmaru',
  name: { ko: '툇마루' },
  desc: { ko: '쉼터에서 더 푹 쉰다.' },
  detail: [{ ko: '쉼터의 회복 35% → 50%' }],
  icon: { motif: 'den' },
  maxRank: 1,
  cost: () => 300,
  currency: 'feathers',
  perk: 'restBoost',
  requires: { id: 'yaksuteo', rank: 1 },
  at: [2, 0],
});
