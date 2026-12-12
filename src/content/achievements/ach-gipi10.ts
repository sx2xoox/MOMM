import { defineAchievement } from '@/sim/registry';

/** 깊이. 변덕 뒤집힌 서열과 무거운 전대가 풀린다. */
export default defineAchievement({
  id: 'ach.gipi10',
  order: 44,
  name: { ko: '열 길 물속' },
  desc: { ko: '깊이 10에서 밤을 지킨다.' },
  goal: { counter: 'max:depthWon', gte: 10 },
  reward: { feathers: 400, eggs: 6 },
});
