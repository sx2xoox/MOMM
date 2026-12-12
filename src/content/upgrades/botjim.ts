import { defineMetaUpgrade } from '@/sim/registry';

/** 봇짐. 특전 startCard:n: 판을 열 때 풀린 피 패를 n 장 무작위로 든다. */
const COST = [450, 1800, 5000];

export default defineMetaUpgrade({
  id: 'botjim',
  name: { ko: '봇짐' },
  desc: { ko: '피 패를 싸 들고 나간다.' },
  detail: [{ ko: '단계마다 무작위 피 패 +1. 3단계까지' }],
  icon: { motif: 'bundle' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  perk: 'startCard',
  requires: { id: 'bitjaru', rank: 1 },
  at: [2, 4],
});
