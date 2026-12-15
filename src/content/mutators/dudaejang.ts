import { defineMutator } from '@/sim/registry';

/**
 * 두 대장. 넷 이상으로 나온 무리는 서열 0 · 1 이 둘 다 대장이다(twoLeaders). 대장 기질은 대장마다 굴린다.
 * 어느 대장이 쓰러져도 무리가 굳고, 살아 있는 닭이 셋 이상이면 다음 서열이 빈 자리를 채운다.
 */
export default defineMutator({
  id: 'dudaejang',
  kind: 'whim',
  name: { ko: '두 대장' },
  desc: { ko: '무리마다 대장닭이 둘이다.' },
  detail: [{ ko: '하나만 쓰러져도 무리가 굳고 물려받는다' }, { ko: '셋 이상 살아 있으면 대장을 둘로 채운다' }, { ko: '깃털 +20%' }],
  bounty: 0.2,
  unlock: 'ach.gipi5',
  apply(mods) {
    mods.flags.twoLeaders = true;
  },
});
