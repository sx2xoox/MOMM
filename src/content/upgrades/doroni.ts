import { defineMetaUpgrade } from '@/sim/registry';

/** 도롱이. 피해를 통째로 흘릴 확률(evade)을 단계마다 2% 얹는다. 엔진의 상한은 60% 다. */
const COST = [1200, 2600, 5000];

export default defineMetaUpgrade({
  id: 'doroni',
  name: { ko: '도롱이' },
  desc: { ko: '가끔 피해가 미끄러져 나간다.' },
  detail: [{ ko: '단계마다 피해를 흘릴 확률 +2%. 3단계까지' }],
  icon: { motif: 'reed' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'evade', add: 0.02 * n }],
  requires: { id: 'sotttukkeong', rank: 1 },
  at: [4, 0],
});
