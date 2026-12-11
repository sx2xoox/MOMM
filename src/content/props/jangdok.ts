import { defineProp } from '@/sim/registry';

/** 장독. 길과 탄을 막는다. 깨면 엽전이나 낟알이 나오고 홍시가 섞여 나오기도 한다. */
export default defineProp({
  id: 'jangdok',
  name: { ko: '장독' },
  rig: 'jangdok',
  r: 18,
  solid: true,
  hp: 30,
  drop: [
    { kind: 'coin', chance: 0.45, value: 3 },
    { kind: 'xp', chance: 0.4, value: 3 },
    { kind: 'heal', chance: 0.05 },
  ],
});
