import { defineMutator } from '@/sim/registry';

/** 깊이 20 · 두 갈래. 마지막 굵은 규칙. 단계 올림의 고를 것이 하나 준다(둘까지). 다시 뽑기와 치우기가 제값을 한다. */
export default defineMutator({
  id: 'gipi20',
  kind: 'depth',
  depth: 20,
  name: { ko: '두 갈래' },
  desc: { ko: '단계가 오를 때 고를 것이 하나 준다.' },
  detail: [{ ko: '고를 것 3 → 2. 다락이 있으면 4 → 3' }],
  apply(mods) {
    mods.flags.fewerChoices = true;
  },
});
