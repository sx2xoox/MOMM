import { defineLore } from '@/sim/registry';

/** 호랑이의 담배. 관찰. 호랑이로 8판을 마치면 열린다. */
export default defineLore({
  id: 'l.47.horangi',
  title: { ko: '호랑이의 담배' },
  lines: [
    { ko: '호랑이 담배 피우던 시절이 있었다.' },
    { ko: '호랑이는 지금도 피운다.' },
    { ko: '시절만 갔다.' },
  ],
  when: { counter: 'char:horangi', gte: 8 },
});
