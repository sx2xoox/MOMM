import { defineLore } from '@/sim/registry';

/** 사람. 관찰. 사건을 3번 겪으면 열린다. */
export default defineLore({
  id: 'l.08.saram',
  title: { ko: '사람' },
  lines: [
    { ko: '사람은 밤에 잔다.' },
    { ko: '그래서 이 이야기에는 사람이 별로 안 나온다.' },
    { ko: '밤에 깨어 있는 사람은 취했거나 팔 것이 있다.' },
  ],
  when: { counter: 'events', gte: 3 },
});
