import { defineMutator } from '@/sim/registry';

/** 깊이 13 · 정예 마실. 여느 싸움(길목 번호 2부터)의 진행 40% 에 경의 정예가 수식어 하나를 달고 한 번 온다. 따로 보상은 없다. */
export default defineMutator({
  id: 'gipi13',
  kind: 'depth',
  depth: 13,
  name: { ko: '정예 마실' },
  desc: { ko: '여느 싸움에도 정예가 끼어든다.' },
  detail: [{ ko: '경의 셋째 길목부터 싸움마다 정예 하나' }, { ko: '싸움이 40% 지나면 무리를 끌고 온다' }],
  apply(mods) {
    mods.flags.eliteRaid = true;
  },
});
