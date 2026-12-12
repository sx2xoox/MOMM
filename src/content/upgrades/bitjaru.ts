import { defineMetaUpgrade } from '@/sim/registry';

/** 빗자루. 치우기 +1 씩. 밤눈도 치우기를 주므로 둘만 둔다. */
const COST = [150, 3500];

export default defineMetaUpgrade({
  id: 'bitjaru',
  name: { ko: '빗자루' },
  desc: { ko: '보기 싫은 것을 치운다.' },
  detail: [{ ko: '단계마다 치우기 +1. 2단계까지' }, { ko: '치운 것은 그 판에 다시 나오지 않는다' }],
  icon: { motif: 'banish' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'banishes', add: n }],
  requires: { id: 'che', rank: 1 },
  at: [1, 4],
});
