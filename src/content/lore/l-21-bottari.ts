import { defineLore } from '@/sim/registry';

/** 보따리. 관찰. 보따리를 15개 풀면 열린다. */
export default defineLore({
  id: 'l.21.bottari',
  title: { ko: '보따리' },
  lines: [
    { ko: '길에 떨어진 보따리에는 임자가 있었다.' },
    { ko: '풀어 보면 누구 것이었는지 안다.' },
    { ko: '대개 지난밤의 밤손님 것이다.' },
  ],
  when: { counter: 'chests', gte: 15 },
});
