import { defineMetaUpgrade } from '@/sim/registry';

/** 체 · 꾀 줄의 뿌리. 다시 뽑기 +1 씩. 밤눈도 다시 뽑기를 주므로 둘만 둔다. */
const COST = [50, 2500];

export default defineMetaUpgrade({
  id: 'che',
  name: { ko: '체' },
  desc: { ko: '고를 것을 다시 뽑는다.' },
  detail: [{ ko: '단계마다 다시 뽑기 +1. 2단계까지' }],
  icon: { motif: 'reroll' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'rerolls', add: n }],
  at: [0, 4],
});
