import { defineMetaUpgrade } from '@/sim/registry';

/** 먹줄. 치명타 확률 +1% 씩. 숫돌 2단계 뒤에 열린다. */
const COST = [60, 130, 280, 600, 1300];

export default defineMetaUpgrade({
  id: 'meokjul',
  name: { ko: '먹줄' },
  desc: { ko: '먹줄 긋듯 겨눠 치명타가 더 자주 난다.' },
  detail: [{ ko: '단계마다 치명타 확률 +1%. 5단계까지' }],
  icon: { motif: 'brush' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'critChance', add: 0.01 * n }],
  requires: { id: 'sutdol', rank: 2 },
  at: [1, 1],
});
