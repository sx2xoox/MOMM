import { defineAchievement } from '@/sim/registry';

/** 깊이. 변덕 두 대장과 빠른 밤이 풀린다. */
export default defineAchievement({
  id: 'ach.gipi5',
  order: 43,
  name: { ko: '숨 참기' },
  desc: { ko: '깊이 5에서 밤을 지킨다.' },
  goal: { counter: 'max:depthWon', gte: 5 },
  reward: { feathers: 200, eggs: 4 },
});
