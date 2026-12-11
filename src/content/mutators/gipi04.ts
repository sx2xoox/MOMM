import { defineMutator } from '@/sim/registry';

/** 깊이 4 · 사냥철. 지도를 지을 때 사냥 길목을 하나 더 세운다(판 진행 층의 깃발). */
export default defineMutator({
  id: 'gipi04',
  kind: 'depth',
  depth: 4,
  name: { ko: '사냥철' },
  desc: { ko: '경마다 사냥 길목이 하나 더 선다.' },
  detail: [{ ko: '지도의 사냥 길목 +1' }],
  apply(mods) {
    mods.flags.extraHunt = true;
  },
});
