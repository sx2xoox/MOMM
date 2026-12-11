import { defineMutator } from '@/sim/registry';

/**
 * 우두머리 둘. 경의 우두머리 길목에 그 경의 다른 우두머리가 하나 더 정해져, 첫째가 쓰러진 뒤 같은 싸움터에 선다(doubleBoss).
 * 사이에 회복 · 보상이 없다. 오경의 끝 우두머리 길목은 따로 남고, 숨은 우두머리는 건드리지 않는다.
 */
export default defineMutator({
  id: 'dumeori',
  kind: 'whim',
  name: { ko: '우두머리 둘' },
  desc: { ko: '경 끝에서 우두머리 둘을 잇달아 만난다.' },
  detail: [{ ko: '그 경의 두 우두머리가 쉬지 않고 나온다' }, { ko: '오경은 그 뒤에 첫닭이 그대로 있다' }, { ko: '깃털 +30%' }],
  bounty: 0.3,
  unlock: 'ach.gipi20',
  apply(mods) {
    mods.flags.doubleBoss = true;
  },
});
