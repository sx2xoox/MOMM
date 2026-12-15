import { defineLore } from '@/sim/registry';

/** 닭장 주인. 관찰. 판을 10번 마치면 열린다. */
export default defineLore({
  id: 'l.12.juin',
  title: { ko: '닭장 주인' },
  lines: [
    { ko: '닭장 주인은 아침마다 알을 센다.' },
    { ko: '모자라면 족제비 탓을 하고 남으면 제 덕으로 안다.' },
    { ko: '남은 적은 없다.' },
  ],
  when: { counter: 'runs', gte: 10 },
});
