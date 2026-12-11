import { defineLore } from '@/sim/registry';

/** 깃털 셈. 관찰. 깃털을 모두 500닢 벌면 열린다. */
export default defineLore({
  id: 'l.18.gitteol',
  title: { ko: '깃털 셈' },
  lines: [
    { ko: '굴에서는 깃털로 셈을 한다.' },
    { ko: '닭에게서 난 것으로 닭 잡을 살림을 불린다.' },
    { ko: '닭이 들으면 기가 찰 일이다.' },
  ],
  when: { counter: 'earned:feathers', gte: 500 },
});
