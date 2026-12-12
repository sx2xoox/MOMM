import { defineMutator } from '@/sim/registry';

/** 보름밤. 모든 회복 ×1.5, 최대 체력 +20%. 굶는 밤과 겹치면 회복은 0 그대로이고 최대 체력만 +70% 가 된다. */
export default defineMutator({
  id: 'boreumbam',
  kind: 'whim',
  name: { ko: '보름밤' },
  desc: { ko: '밝은 밤이다. 잘 낫고 잘 버틴다.' },
  detail: [{ ko: '모든 회복 +50% · 최대 체력 +20%' }, { ko: '깃털 -25%' }],
  bounty: -0.25,
  unlock: 'ach.bamjigi',
  apply(mods) {
    mods.healing *= 1.5;
    mods.playerMods.push({ stat: 'maxHp', pct: 0.2 });
  },
});
