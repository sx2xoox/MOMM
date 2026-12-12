import { defineMutator } from '@/sim/registry';

/**
 * 굶는 밤. 회복 배율을 0 으로 둔다(다른 변덕이 곱해도 0 이다). 최대 체력 +50%.
 * 되살아나기와 부축은 회복 배율을 곱하지 않고 정해진 몫(50%)으로 일으키므로 그대로 든다.
 */
export default defineMutator({
  id: 'gulmeunbam',
  kind: 'whim',
  name: { ko: '굶는 밤' },
  desc: { ko: '무엇도 체력을 채우지 않는다.' },
  detail: [{ ko: '모든 회복 0 · 최대 체력 +50%' }, { ko: '되살아나기와 부축은 그대로' }, { ko: '깃털 +30%' }],
  bounty: 0.3,
  unlock: 'ach.gipi15',
  apply(mods) {
    mods.healing = 0;
    mods.playerMods.push({ stat: 'maxHp', pct: 0.5 });
  },
});
