import { defineMetaUpgrade } from '@/sim/registry';

/** 소고. 재주 피해(skillPower) +4% 씩. */
const COST = [800, 1300, 2200, 3600, 6000];

export default defineMetaUpgrade({
  id: 'sogo',
  name: { ko: '소고' },
  desc: { ko: '재주가 장단을 타서 더 세다.' },
  detail: [{ ko: '단계마다 재주 피해 +4%. 5단계까지' }],
  icon: { motif: 'janggu' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'skillPower', pct: 0.04 * n }],
  requires: { id: 'meongseok', rank: 1 },
  at: [5, 1],
});
