import { defineLore } from '@/sim/registry';

/** 병아리 셈. 관찰. 병아리를 200마리 쓰러뜨리면 열린다. */
export default defineLore({
  id: 'l.07.byeongari',
  title: { ko: '병아리 셈' },
  lines: [
    { ko: '병아리는 세기 전에 흩어진다.' },
    { ko: '그래서 병아리를 다 세어 본 밤손님이 없다.' },
    { ko: '이야기꾼도 많다까지만 센다.' },
  ],
  when: { counter: 'kill:byeongari', gte: 200 },
});
