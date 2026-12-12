import { defineMetaUpgrade } from '@/sim/registry';

/** 뒤주 · 셈 줄의 뿌리. 낟알 +3% 씩. 값은 round5(20 × 1.72^r) 를 표로 적었다(meta.md §3). */
const COST = [20, 35, 60, 100, 175, 300, 520, 890];

export default defineMetaUpgrade({
  id: 'duiju',
  name: { ko: '뒤주' },
  desc: { ko: '낟알이 더 모인다.' },
  detail: [{ ko: '단계마다 낟알 +2%. 8단계까지' }],
  icon: { motif: 'grain' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'xpGain', pct: 0.02 * n }],
  at: [0, 3],
});
