import { defineMutator } from '@/sim/registry';

/**
 * 빠른 밤. 싸움 동안 게임 고리가 화면 한 장에 1.5틱을 민다(quickNight, QUICK_NIGHT_PACE). 지도와 고르기는 그대로다.
 * 판의 시간은 틱으로 세니 재사용 · 지속 · 전조의 길이는 그대로 맞고, 화면에서 짧아질 뿐이다.
 */
export default defineMutator({
  id: 'ppareunbam',
  kind: 'whim',
  name: { ko: '빠른 밤' },
  desc: { ko: '싸움이 1.5배로 흐른다.' },
  detail: [{ ko: '닭도 탄도 나도 1.5배 빠르다' }, { ko: '깃털 그대로. 판이 짧아진다' }],
  bounty: 0,
  unlock: 'ach.gipi5',
  apply(mods) {
    mods.flags.quickNight = true;
  },
});
