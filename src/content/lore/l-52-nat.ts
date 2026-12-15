import { defineLore } from '@/sim/registry';

/** 낮. 줄기 열한째. 어미를 처음 도로 앉히면 열린다. */
export default defineLore({
  id: 'l.52.nat',
  title: { ko: '낮' },
  lines: [
    { ko: '어미는 하루에 한 번 일어난다.' },
    { ko: '모이를 먹고, 알을 굴리고, 날개를 턴다.' },
    { ko: '그동안 알이 드러난다. 그것을 낮이라고 한다.' },
    { ko: '도로 앉으면 밤이다.' },
  ],
  when: { counter: 'boss:eomi', gte: 1 },
});
