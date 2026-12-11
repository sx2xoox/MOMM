import { defineMutator } from '@/sim/registry';

/** 깊이 9 · 빈 주머니. 줍는 엽전과 길목 보상의 엽전이 함께 준다. */
export default defineMutator({
  id: 'gipi09',
  kind: 'depth',
  depth: 9,
  name: { ko: '빈 주머니' },
  desc: { ko: '엽전이 덜 떨어진다.' },
  detail: [{ ko: '떨어지는 엽전 -20%' }],
  apply(mods) {
    mods.coins *= 0.8;
  },
});
