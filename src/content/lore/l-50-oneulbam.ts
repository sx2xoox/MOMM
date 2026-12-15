import { defineLore } from '@/sim/registry';

/** 오늘 밤. 관찰. 오늘 밤을 3번 지키면 열린다. */
export default defineLore({
  id: 'l.50.oneulbam',
  title: { ko: '오늘 밤' },
  lines: [
    { ko: '오늘 밤은 누구에게나 같은 밤이다.' },
    { ko: '같은 닭이 같은 자리에서 운다.' },
    { ko: '내일은 내일의 같은 밤이 온다.' },
  ],
  when: { counter: 'daily', gte: 3 },
});
