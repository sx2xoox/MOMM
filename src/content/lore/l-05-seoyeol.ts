import { defineLore } from '@/sim/registry';

/** 서열. 관찰. 대장닭을 쓰러뜨려 서열을 10번 갈면 열린다. */
export default defineLore({
  id: 'l.05.seoyeol',
  title: { ko: '서열' },
  lines: [
    { ko: '닭은 줄을 선다. 누가 가르친 것도 아니다.' },
    { ko: '맨 앞이 쓰러지면 둘째가 맨 앞이 된다.' },
    { ko: '둘째는 슬퍼하지 않는다. 볏부터 세운다.' },
  ],
  when: { counter: 'usurps', gte: 10 },
});
