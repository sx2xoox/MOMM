import { defineMetaUpgrade } from '@/sim/registry';

/** 약수터. 초당 회복을 조금씩 쌓는다. 값은 round5(150 × 1.68^r). 장독대 3단계 뒤에 열린다. */
const COST = [150, 250, 425, 710, 1195, 2005];

export default defineMetaUpgrade({
  id: 'yaksuteo',
  name: { ko: '약수터' },
  desc: { ko: '싸우는 동안 체력이 조금씩 찬다.' },
  detail: [{ ko: '단계마다 초당 회복 +0.04. 6단계까지' }],
  icon: { motif: 'well' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'regen', add: 0.04 * n }],
  requires: { id: 'jangdokdae', rank: 3 },
  at: [1, 0],
});
