import { defineProp } from '@/sim/registry';

/** 짚더미. 길과 탄을 막지만 무르다. 헤치면 낟알이 나오고 깃털이 섞여 나오기도 한다. */
export default defineProp({
  id: 'jipdeomi',
  name: { ko: '짚더미' },
  rig: 'jipdeomi',
  r: 24,
  solid: true,
  hp: 18,
  drop: [
    { kind: 'xp', chance: 0.5, value: 2 },
    { kind: 'feather', chance: 0.06, value: 1 },
  ],
});
