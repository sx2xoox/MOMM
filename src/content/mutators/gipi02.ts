import { defineMutator } from '@/sim/registry';

/** 깊이 2 · 이른 울음. 울음의 빠르기는 crowSpeed / 모으는 시간이라 닭과 우두머리의 울음이 함께 빨라진다. */
export default defineMutator({
  id: 'gipi02',
  kind: 'depth',
  depth: 2,
  name: { ko: '이른 울음' },
  desc: { ko: '울음닭이 더 빨리 운다.' },
  detail: [{ ko: '울음이 차는 빠르기 +15%' }, { ko: '우두머리의 울음도 같다' }],
  apply(mods) {
    mods.crowSpeed *= 1.15;
  },
});
