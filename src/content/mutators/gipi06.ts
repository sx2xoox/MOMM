import { defineMutator } from '@/sim/registry';

/** 깊이 6 · 덜 익은 홍시. 홍시 · 쉼터 · 우두머리 뒤 회복 · 장의 회복 · 피 빨기 · 초당 회복이 다 같은 배율을 탄다. */
export default defineMutator({
  id: 'gipi06',
  kind: 'depth',
  depth: 6,
  name: { ko: '덜 익은 홍시' },
  desc: { ko: '무엇으로 낫든 덜 낫는다.' },
  detail: [{ ko: '모든 회복 -40%' }],
  apply(mods) {
    mods.healing *= 0.6;
  },
});
