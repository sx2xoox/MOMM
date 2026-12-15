import { defineLore } from '@/sim/registry';

/** 족제비의 장부. 관찰. 족제비로 10판을 마치면 열린다. */
export default defineLore({
  id: 'l.40.jokjebi',
  title: { ko: '족제비의 장부' },
  lines: [
    { ko: '족제비는 닭장마다 알 수를 적어 둔다.' },
    { ko: '장부는 정확하다.' },
    { ko: '주인 것보다 정확하다.' },
  ],
  when: { counter: 'char:jokjebi', gte: 10 },
});
