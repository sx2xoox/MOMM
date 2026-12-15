import { defineProp } from '@/sim/registry';

/** 장작더미. 길과 탄을 막는다. 부수면 엽전이나 홍시가 나오기도 한다. */
export default defineProp({
  id: 'guide-jangjakdeomi',
  name: { ko: '장작더미' },
  rig: 'jangjakdeomi',
  rect: { w: 56, h: 30 },
  solid: true,
  hp: 24,
  drop: [
    { kind: 'coin', chance: 0.4, value: 2 },
    { kind: 'heal', chance: 0.08 },
  ],
});
