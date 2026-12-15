import { defineMetaUpgrade } from '@/sim/registry';

/** 아궁이. 상태이상 위력(statusPower) +5% 씩. 엔진이 상태이상을 걸 때 그 세기에 곱한다. */
const COST = [500, 1000, 2000, 4000];

export default defineMetaUpgrade({
  id: 'aguni',
  name: { ko: '아궁이' },
  desc: { ko: '화상, 중독, 서리 같은 상태이상이 더 세게 든다.' },
  detail: [{ ko: '단계마다 상태이상 위력 +3%. 4단계까지' }],
  icon: { motif: 'brazier' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'statusPower', pct: 0.03 * n }],
  requires: { id: 'kotturae', rank: 1 },
  at: [3, 1],
});
