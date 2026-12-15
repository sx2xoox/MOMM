import { defineMutator } from '@/sim/registry';

/** 굶는 밤 (docs/plan/meta.md). 회복을 막고 최대 체력을 올린다. 여는 업적(ach.gipi15)은 MutatorDef 에 칸이 없어 아직 적지 못한다 */
export default defineMutator({
  id: 'verify-gulmeunbam',
  kind: 'whim',
  name: { ko: '굶는 밤' },
  desc: { ko: '무엇도 체력을 채우지 않는다.' },
  detail: [{ ko: '모든 회복 0 · 최대 체력 +50%' }, { ko: '되살아나기와 부축은 그대로' }, { ko: '깃털 +30%' }],
  bounty: 0.3,
  apply(mods) {
    mods.healing = 0;
    mods.playerMods.push({ stat: 'maxHp', pct: 0.5 });
  },
});
