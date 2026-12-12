import { defineAchievement } from '@/sim/registry';

/** 첫걸음. 진 판 다섯. 패 핫바지와 섶 지고 불로가 풀린다. */
export default defineAchievement({
  id: 'ach.heotgeoreum',
  order: 6,
  name: { ko: '헛걸음 다섯' },
  desc: { ko: '날이 밝는 것을 5번 본다.' },
  goal: { counter: 'dawns', gte: 5 },
  reward: { feathers: 25 },
});
