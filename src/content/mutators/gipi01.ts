import { defineMutator } from '@/sim/registry';

/** 깊이 1 · 대장 기질. 연출가가 새 무리를 보낼 때 대장마다 한 번 굴린다(director 의 eliteChance). */
export default defineMutator({
  id: 'gipi01',
  kind: 'depth',
  depth: 1,
  name: { ko: '대장 기질' },
  desc: { ko: '무리 셋 가운데 하나는 대장닭이 수식어를 달고 온다.' },
  detail: [{ ko: '새 무리의 대장닭이 수식어를 달 확률 35%' }],
  apply(mods) {
    mods.eliteChance += 0.35;
  },
});
