import { defineMutator } from '@/sim/registry';

/** 깊이 7 · 날 선 부리. 싸움터의 닭 피해 배율(world.threat)에 곱해져 닭 · 우두머리 · 그 탄과 장판이 다 탄다. */
export default defineMutator({
  id: 'gipi07',
  kind: 'depth',
  depth: 7,
  name: { ko: '날 선 부리' },
  desc: { ko: '닭이 더 아프게 쫀다.' },
  detail: [{ ko: '닭과 우두머리가 주는 피해 +12%' }],
  apply(mods) {
    mods.enemyDamage *= 1.12;
  },
});
