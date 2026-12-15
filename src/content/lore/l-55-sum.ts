import { defineLore } from '@/sim/registry';

/** 숨. 관찰. 울음을 1,500번 끊으면 열린다. */
export default defineLore({
  id: 'l.55.sum',
  title: { ko: '숨' },
  lines: [
    { ko: '우는 닭은 숨을 들이쉴 때 눈을 감는다.' },
    { ko: '그 틈이 밤손님의 몫이다.' },
    { ko: '닭도 안다. 그래도 감는다. 그래야 소리가 난다.' },
  ],
  when: { counter: 'crowCuts', gte: 1500 },
});
