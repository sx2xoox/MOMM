import { defineMetaUpgrade } from '@/sim/registry';

/** 돈궤. 엽전 +4% 씩. 값은 round5(35 × 1.9^r). */
const COST = [35, 65, 125, 240, 455, 865];

export default defineMetaUpgrade({
  id: 'dongwe',
  name: { ko: '돈궤' },
  desc: { ko: '엽전이 더 모인다.' },
  detail: [{ ko: '단계마다 엽전 +4%. 6단계까지' }],
  icon: { motif: 'coin' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'coinGain', pct: 0.04 * n }],
  requires: { id: 'duiju', rank: 1 },
  at: [1, 3],
});
