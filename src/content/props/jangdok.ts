import { defineProp } from '@/sim/registry';

/** 장독. 길을 막는다. 깨면 엽전이 나오기도 한다. */
export default defineProp({
  id: 'jangdok',
  name: { ko: '장독' },
  rig: 'jangdok',
  r: 17,
  solid: true,
  hp: 30,
  drop: [
    { kind: 'coin', chance: 0.5, value: 2 },
    { kind: 'heal', chance: 0.05 },
  ],
});
