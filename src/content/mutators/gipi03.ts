import { defineMutator } from '@/sim/registry';

/** 깊이 3 · 떼거리. 판 진행 층이 무리 하나의 예산(flockBudget)에 곱한다. */
export default defineMutator({
  id: 'gipi03',
  kind: 'depth',
  depth: 3,
  name: { ko: '떼거리' },
  desc: { ko: '무리가 커진다.' },
  detail: [{ ko: '무리마다 닭이 25% 더 붙는다' }],
  apply(mods) {
    mods.spawnRate *= 1.25;
  },
});
