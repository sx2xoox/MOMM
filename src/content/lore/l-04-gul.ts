import { defineLore } from '@/sim/registry';

/** 굴. 관찰. 판을 4번 마치면 열린다. */
export default defineLore({
  id: 'l.04.gul',
  title: { ko: '굴' },
  lines: [
    { ko: '굴은 좁다. 그래서 따뜻하다.' },
    { ko: '깃털이 쌓이면 조금 넓어진다.' },
    { ko: '넓어져도 다들 한쪽 구석에 모여 잔다.' },
  ],
  when: { counter: 'runs', gte: 4 },
});
