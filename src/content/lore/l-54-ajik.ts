import { defineLore } from '@/sim/registry';

/** 아직. 맺음 첫째. 어미를 7번 도로 앉히면 열린다. */
export default defineLore({
  id: 'l.54.ajik',
  title: { ko: '아직' },
  lines: [
    { ko: '해가 언제 깨느냐고 어미에게 물은 닭이 있었다.' },
    { ko: '어미는 곧이라고 했다.' },
    { ko: '그 닭의 할미의 할미도 같은 대답을 들었다.' },
    { ko: '어미는 그래도 품는다. 품는 쪽은 그런 것을 따지지 않는다.' },
  ],
  when: { counter: 'boss:eomi', gte: 7 },
});
