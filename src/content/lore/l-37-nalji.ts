import { defineLore } from '@/sim/registry';

/** 닭이 날지 않는 까닭. 관찰. 오경에 처음 들어서면 열린다. */
export default defineLore({
  id: 'l.37.nalji',
  title: { ko: '닭이 날지 않는 까닭' },
  lines: [
    { ko: '닭은 날 수 있다. 지붕까지는.' },
    { ko: '그 위로는 볼일이 없다고 한다.' },
    { ko: '볼일이 있는 닭이 어떻게 되는지는 오경에서 본다.' },
  ],
  when: { counter: 'max:act', gte: 5 },
});
