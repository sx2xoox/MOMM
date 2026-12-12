import { defineMetaUpgrade } from '@/sim/registry';

/** 솥뚜껑. 받는 피해에서 단계만큼 뺀다. 엔진이 1 아래로는 줄이지 않는다(damage.ts 의 armor). */
const COST = [600, 1800, 4500];

export default defineMetaUpgrade({
  id: 'sotttukkeong',
  name: { ko: '솥뚜껑' },
  desc: { ko: '맞는 피해를 조금씩 막는다.' },
  detail: [{ ko: '단계마다 받는 피해 -1. 3단계까지' }, { ko: '1보다 적게는 줄지 않는다' }],
  icon: { motif: 'potlid' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'armor', add: n }],
  requires: { id: 'toenmaru', rank: 1 },
  at: [3, 0],
});
