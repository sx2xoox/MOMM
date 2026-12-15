import { defineMutator } from '@/sim/registry';

/** 유리 밤손님. 최대 체력 ×0.5(곱이라 살림과 패의 체력도 함께 반이 된다), 피해 +30%. */
export default defineMutator({
  id: 'yurisonnim',
  kind: 'whim',
  name: { ko: '유리 밤손님' },
  desc: { ko: '세게 치고 쉽게 깨진다.' },
  detail: [{ ko: '최대 체력 -50% · 피해 +30%' }, { ko: '깃털 +25%' }],
  bounty: 0.25,
  unlock: 'ach.bamjigi',
  apply(mods) {
    mods.playerMods.push({ stat: 'maxHp', mult: 0.5 }, { stat: 'damage', pct: 0.3 });
  },
});
