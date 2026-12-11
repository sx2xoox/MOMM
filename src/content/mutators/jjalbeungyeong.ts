import { defineMutator } from '@/sim/registry';

/** 짧은 경. 지도가 우두머리 앞 열을 7(MAP_COLS) 대신 4(SHORT_MAP_COLS)로 짓는다(shortActs). 마지막 열은 그대로 쉼터 · 장이다. */
export default defineMutator({
  id: 'jjalbeungyeong',
  kind: 'whim',
  name: { ko: '짧은 경' },
  desc: { ko: '경이 짧다. 우두머리가 금방 나온다.' },
  detail: [{ ko: '우두머리 앞 길목 7줄 → 4줄' }, { ko: '깃털 그대로' }],
  bounty: 0,
  unlock: 'ach.gipi1',
  apply(mods) {
    mods.flags.shortActs = true;
  },
});
