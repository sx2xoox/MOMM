import { defineAchievement } from '@/sim/registry';

/** 깊이. 변덕 묶인 발목과 짧은 경이 풀린다. */
export default defineAchievement({
  id: 'ach.gipi1',
  order: 42,
  name: { ko: '한 길 물속' },
  desc: { ko: '깊이 1에서 밤을 지킨다.' },
  goal: { counter: 'max:depthWon', gte: 1 },
  reward: { feathers: 100, eggs: 2 },
});
