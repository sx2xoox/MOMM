import { defineMetaUpgrade } from '@/sim/registry';

/** 갈퀴. 줍는 거리 +8 씩. 밤눈 다섯 단계마다 오르는 줍는 거리와 따로 더한다. */
const COST = [30, 70, 160, 360, 800];

export default defineMetaUpgrade({
  id: 'galkwi',
  name: { ko: '갈퀴' },
  desc: { ko: '떨어진 것을 멀리서 긁어 온다.' },
  detail: [{ ko: '단계마다 줍는 거리 +8. 5단계까지' }],
  icon: { motif: 'leaves' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'pickupRadius', add: 8 * n }],
  requires: { id: 'mituri', rank: 1 },
  at: [1, 2],
});
