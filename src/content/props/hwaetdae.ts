import { defineProp } from '@/sim/registry';

/** 횃대. 길고 낮게 길과 탄을 막는다. 부수면 낟알이 나오고 깃털이 떨어지기도 한다. */
export default defineProp({
  id: 'hwaetdae',
  name: { ko: '횃대' },
  rig: 'hwaetdae',
  rect: { w: 90, h: 14 },
  solid: true,
  hp: 26,
  drop: [
    { kind: 'xp', chance: 0.4, value: 2 },
    { kind: 'feather', chance: 0.1, value: 1 },
  ],
});
