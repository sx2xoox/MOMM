import { defineLore } from '@/sim/registry';

/** 오리발. 관찰. 사건을 60번 겪으면 열린다. */
export default defineLore({
  id: 'l.30.oribal',
  title: { ko: '오리발' },
  lines: [
    { ko: '닭장을 털고 오리발을 내미는 수법이 있었다.' },
    { ko: '요즘은 안 통한다.' },
    { ko: '거위들이 오리발 값을 올렸다.' },
  ],
  when: { counter: 'events', gte: 60 },
});
