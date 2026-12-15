import { defineProp } from '@/sim/registry';

/** 둥지. 막지 않는다. 지나가는 탄이 한 번씩 긁고 가서, 삼경에서 싸우다 보면 저절로 부서져 낟알이 나온다. */
export default defineProp({
  id: 'dungji',
  name: { ko: '둥지' },
  rig: 'dungji',
  r: 30,
  solid: false,
  hp: 22,
  drop: [
    { kind: 'xp', chance: 0.4, value: 3 },
    { kind: 'feather', chance: 0.08, value: 1 },
  ],
});
