import { defineMetaUpgrade } from '@/sim/registry';

/** 미투리 · 발 줄의 뿌리. 걸음 +2% 씩. */
const COST = [25, 60, 150, 380, 950];

export default defineMetaUpgrade({
  id: 'mituri',
  name: { ko: '미투리' },
  desc: { ko: '발이 가볍다.' },
  detail: [{ ko: '단계마다 걸음 +1%. 5단계까지' }],
  icon: { motif: 'sandal' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'moveSpeed', pct: 0.01 * n }],
  at: [0, 2],
});
