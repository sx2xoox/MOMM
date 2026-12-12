import { defineLore } from '@/sim/registry';

/** 밤눈. 관찰. 밤눈 5에 닿으면 열린다. */
export default defineLore({
  id: 'l.17.bamnun',
  title: { ko: '밤눈' },
  lines: [
    { ko: '어둠은 오래 볼수록 보인다.' },
    { ko: '밤눈이 밝아지는 데 재주는 필요 없다.' },
    { ko: '밤이 여러 번 필요하다.' },
  ],
  when: { counter: 'max:account', gte: 5 },
});
