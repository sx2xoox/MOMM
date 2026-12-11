import { defineLore } from '@/sim/registry';

/** 통닭 골목. 관찰. 통닭을 30마리 쓰러뜨리면 열린다. */
export default defineLore({
  id: 'l.14.golmok',
  title: { ko: '통닭 골목' },
  lines: [
    { ko: '골목은 밤에만 장사를 한다. 손님도 밤에만 온다.' },
    { ko: '닭 쪽에서 보면 그 손님들도 밤손님이다.' },
    { ko: '닭이 밤을 싫어하는 데에는 까닭이 여럿이다.' },
  ],
  when: { counter: 'kill:tongdak', gte: 30 },
});
