import { defineMutator } from '@/sim/registry';

/** 배고픈 밤. 켜면 닭이 빨라지고 깃털을 더 받는다. 변덕(whim)의 기본형. */
export default defineMutator({
  id: 'guide-baegopeun',
  kind: 'whim',
  name: { ko: '배고픈 밤' },
  desc: { ko: '닭이 빨라진다. 깃털을 더 받는다.' },
  detail: [{ ko: '닭의 걸음 +15%' }, { ko: '깃털 +15%' }],
  bounty: 0.15,
  apply(mods) {
    mods.enemySpeed *= 1.15;
  },
});
