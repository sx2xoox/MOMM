import { defineMetaUpgrade } from '@/sim/registry';

/** 쌈짓돈. 특전 startCoins:n: 판을 열 때 엽전 25 × n. */
const COST = [90, 190, 400, 850];

export default defineMetaUpgrade({
  id: 'ssamjitdon',
  name: { ko: '쌈짓돈' },
  desc: { ko: '엽전을 쥐고 나간다.' },
  detail: [{ ko: '단계마다 시작 엽전 +25. 4단계까지' }],
  icon: { motif: 'pouch' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  perk: 'startCoins',
  requires: { id: 'dongwe', rank: 2 },
  at: [2, 3],
});
