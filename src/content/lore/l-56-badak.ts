import { defineLore } from '@/sim/registry';

/** 바닥. 관찰. 깊이 20에서 밤을 지키면 열린다. */
export default defineLore({
  id: 'l.56.badak',
  title: { ko: '바닥' },
  lines: [
    { ko: '깊이 스물을 다녀온 밤손님이 있다.' },
    { ko: '그 밑은 없느냐고 굴에서 물었다.' },
    { ko: '있는 것 같다고 했다. 닭도 거기는 안 내려간다고 했다.' },
  ],
  when: { counter: 'max:depthWon', gte: 20 },
});
