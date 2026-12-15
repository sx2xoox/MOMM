import { defineLore } from '@/sim/registry';

/** 여우의 꼬리. 관찰. 여우로 8판을 마치면 열린다. */
export default defineLore({
  id: 'l.41.yeou',
  title: { ko: '여우의 꼬리' },
  lines: [
    { ko: '여우는 둔갑을 해도 꼬리가 남는다.' },
    { ko: '치마로 가리면 된다고 여우는 말한다.' },
    { ko: '가려진 적은 없다.' },
  ],
  when: { counter: 'char:yeou', gte: 8 },
});
