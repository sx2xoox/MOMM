import { defineLore } from '@/sim/registry';

/** 엽전. 관찰. 엽전을 모두 3,000닢 벌면 열린다. */
export default defineLore({
  id: 'l.25.yeopjeon',
  title: { ko: '엽전' },
  lines: [
    { ko: '엽전은 판이 끝나면 사라진다.' },
    { ko: '굴까지 들고 온 밤손님이 없다.' },
    { ko: '어디서 새는지는 짐작만 한다. 다들 까치를 의심한다.' },
  ],
  when: { counter: 'coins', gte: 3000 },
});
