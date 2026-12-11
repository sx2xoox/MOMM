import { defineMutator } from '@/sim/registry';

/** 깊이 17 · 질긴 살. 체력만 올리는 걸음은 이것 하나다. 판 진행 층이 닭 · 우두머리의 체력 배율에 곱한다. */
export default defineMutator({
  id: 'gipi17',
  kind: 'depth',
  depth: 17,
  name: { ko: '질긴 살' },
  desc: { ko: '닭도 우두머리도 질겨진다.' },
  detail: [{ ko: '닭 체력 +150%, 우두머리 체력 +100%' }],
  apply(mods) {
    mods.enemyHp *= 2.5;
    mods.bossHp *= 2;
  },
});
