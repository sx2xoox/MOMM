import { defineMutator } from '@/sim/registry';

/** 깊이 16 · 금세 추스름. 대장을 잡은 뒤 무리를 쓸어 담을 틈이 반으로 준다(flocks 의 굳기 · 물려받기). */
export default defineMutator({
  id: 'gipi16',
  kind: 'depth',
  depth: 16,
  name: { ko: '금세 추스름' },
  desc: { ko: '대장을 잃은 무리가 금세 추스른다.' },
  detail: [{ ko: '무리가 굳는 시간 0.8초 → 0.4초' }, { ko: '물려받기까지 1.6초 → 0.9초' }],
  apply(mods) {
    mods.flags.quickHeir = true;
  },
});
