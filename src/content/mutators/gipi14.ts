import { defineMutator } from '@/sim/registry';

/** 깊이 14 · 바가지. 장의 값에 ×1.5 (주판의 깎기와 함께 곱한다). */
export default defineMutator({
  id: 'gipi14',
  kind: 'depth',
  depth: 14,
  name: { ko: '바가지' },
  desc: { ko: '장 값이 뛴다.' },
  detail: [{ ko: '장의 모든 값 ×1.5' }],
  apply(mods) {
    mods.flags.costlyShop = true;
  },
});
