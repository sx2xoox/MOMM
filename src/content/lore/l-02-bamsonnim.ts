import { defineLore } from '@/sim/registry';

/** 밤손님이라는 말. 관찰. 판을 2번 마치면 열린다. */
export default defineLore({
  id: 'l.02.bamsonnim',
  title: { ko: '밤손님이라는 말' },
  lines: [
    { ko: '밤에 오는 손님이라 밤손님이다.' },
    { ko: '그렇게 불러 준 쪽은 닭장 주인이다.' },
    { ko: '비꼬는 말이었는데 다들 마음에 들어 했다.' },
  ],
  when: { counter: 'runs', gte: 2 },
});
