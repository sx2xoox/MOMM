import { defineLore } from '@/sim/registry';

/** 깊이. 관찰. 깊이 1 이상에서 밤을 지키면 열린다. */
export default defineLore({
  id: 'l.49.gipi',
  title: { ko: '깊이' },
  lines: [
    { ko: '깊이 내려갈수록 닭이 사납다.' },
    { ko: '내려가라고 시킨 이는 없다.' },
    { ko: '내려간 밤손님은 까닭을 대지 않는다. 깃털은 더 가져온다.' },
  ],
  when: { counter: 'max:depthWon', gte: 1 },
});
