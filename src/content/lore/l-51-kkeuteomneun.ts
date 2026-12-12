import { defineLore } from '@/sim/registry';

/** 끝없는 밤. 관찰. 끝없는 밤에서 길목 20개를 지나면 열린다. */
export default defineLore({
  id: 'l.51.kkeuteomneun',
  title: { ko: '끝없는 밤' },
  lines: [
    { ko: '끝없는 밤이라고 부르지만 끝은 있다.' },
    { ko: '밤손님이 쓰러지면 끝난다.' },
    { ko: '밤 쪽에서 먼저 끝낸 적은 없다.' },
  ],
  when: { counter: 'max:endless', gte: 20 },
});
