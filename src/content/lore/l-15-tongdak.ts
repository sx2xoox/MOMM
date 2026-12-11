import { defineLore } from '@/sim/registry';

/** 통닭의 걸음. 관찰. 통닭을 100마리 쓰러뜨리면 열린다. */
export default defineLore({
  id: 'l.15.tongdak',
  title: { ko: '통닭의 걸음' },
  lines: [
    { ko: '닭은 걸을 때 머리를 먼저 보낸다. 몸은 뒤따라온다.' },
    { ko: '머리 없는 통닭이 어떻게 걷는지는 통닭도 모른다.' },
    { ko: '모르는 채로 잘 걷는다.' },
  ],
  when: { counter: 'kill:tongdak', gte: 100 },
});
