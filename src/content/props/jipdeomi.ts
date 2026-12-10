import { defineProp } from '@/sim/registry';

/** 짚더미. 길을 막는다. 헤치면 낟알이 나오기도 한다. */
export default defineProp({
  id: 'jipdeomi',
  name: { ko: '짚더미' },
  rig: 'jipdeomi',
  r: 24,
  solid: true,
  hp: 18,
  drop: [{ kind: 'xp', chance: 0.6, value: 3 }],
});
