import { defineMetaUpgrade } from '@/sim/registry';

/** 글방. 특전 startSkill:n: 밤손님의 시작 재주(CharacterDef.startSkill)가 1 + n 단계로 선다. */
const COST = [2500, 8000];

export default defineMetaUpgrade({
  id: 'geulbang',
  name: { ko: '글방' },
  desc: { ko: '처음 쥔 재주를 익혀서 나간다.' },
  detail: [{ ko: '시작 재주 1단계 → 2단계 → 3단계' }],
  icon: { motif: 'scroll' },
  maxRank: COST.length,
  cost: (r) => COST[r],
  currency: 'feathers',
  perk: 'startSkill',
  requires: { id: 'sogo', rank: 1 },
  at: [6, 1],
});
