import { defineProp } from '@/sim/registry';

/** 알 더미. 길과 탄을 막는다. 부수면 낟알이 쏟아지고 엽전이나 홍시가 섞여 나오기도 한다. */
export default defineProp({
  id: 'aldeomi',
  name: { ko: '알 더미' },
  rig: 'aldeomi',
  r: 26,
  solid: true,
  hp: 34,
  drop: [
    { kind: 'xp', chance: 0.6, value: 4 },
    { kind: 'coin', chance: 0.25, value: 3 },
    { kind: 'heal', chance: 0.05 },
  ],
});
