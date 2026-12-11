import { defineLore } from '@/sim/registry';

/** 거짓 새벽. 관찰. 울음을 5번 끊으면 열린다. */
export default defineLore({
  id: 'l.06.geojitsaebyeok',
  title: { ko: '거짓 새벽' },
  lines: [
    { ko: '닭이 다 울면 누런 빛이 퍼진다.' },
    { ko: '해는 아니다. 해는 아직 멀다.' },
    { ko: '그런데 밤손님은 해에 덴 것처럼 덴다.' },
  ],
  when: { counter: 'crowCuts', gte: 5 },
});
