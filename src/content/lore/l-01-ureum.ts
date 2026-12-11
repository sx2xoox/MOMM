import { defineLore } from '@/sim/registry';

/** 닭이 우는 까닭. 관찰. 첫 판을 마치면 열린다. */
export default defineLore({
  id: 'l.01.ureum',
  title: { ko: '닭이 우는 까닭' },
  lines: [
    { ko: '닭이 울어서 새벽이 오는가.' },
    { ko: '새벽이 와서 닭이 우는가.' },
    { ko: '물어본 이는 많고 대답한 닭은 없다.' },
  ],
  when: { counter: 'runs', gte: 1 },
});
