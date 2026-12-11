import { defineMetaUpgrade } from '@/sim/registry';

/** 멍석. 범위(area) +3% 씩. 장판과 탄의 크기, area 를 곱하는 패 · 재주의 둘레가 넓어진다. */
const COST = [700, 1100, 1800, 2900, 4700];

export default defineMetaUpgrade({
  id: 'meongseok',
  name: { ko: '멍석' },
  desc: { ko: '장판과 터지는 것이 넓게 깔린다.' },
  detail: [{ ko: '단계마다 범위 +2%. 5단계까지' }],
  icon: { motif: 'wave' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'area', pct: 0.02 * n }],
  requires: { id: 'aguni', rank: 1 },
  at: [4, 1],
});
