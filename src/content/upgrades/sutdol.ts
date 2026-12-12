import { defineMetaUpgrade } from '@/sim/registry';

/** 숫돌 · 손 줄의 뿌리. 모든 피해 +2% 씩, 12단계. 값은 round5(25 × 1.5^r) 를 표로 적었다(meta.md §3). */
const COST = [25, 40, 55, 85, 125, 190, 285, 425, 640, 960, 1440, 2160];

export default defineMetaUpgrade({
  id: 'sutdol',
  name: { ko: '숫돌' },
  desc: { ko: '무엇으로 치든 더 아프다.' },
  detail: [{ ko: '단계마다 피해 +1%. 12단계까지' }],
  icon: { motif: 'crossedtools' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'damage', pct: 0.01 * n }],
  at: [0, 1],
});
