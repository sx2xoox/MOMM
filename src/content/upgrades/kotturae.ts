import { defineMetaUpgrade } from '@/sim/registry';

/** 코뚜레 · 서열 줄의 살림. 대장닭과 우두머리에게 주는 피해(dmgVsLeader) +4% 씩. */
const COST = [300, 520, 900, 1550, 2700];

export default defineMetaUpgrade({
  id: 'kotturae',
  name: { ko: '코뚜레' },
  desc: { ko: '대장닭과 우두머리를 더 아프게 친다.' },
  detail: [{ ko: '단계마다 대장닭 · 우두머리에게 피해 +2%' }, { ko: '5단계까지' }],
  icon: { motif: 'comb' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  mods: (n) => [{ stat: 'dmgVsLeader', pct: 0.02 * n }],
  requires: { id: 'meokjul', rank: 1 },
  at: [2, 1],
});
