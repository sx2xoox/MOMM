import { defineAchievement } from '@/sim/registry';

/** 깊이. 변덕 굶는 밤이 이 업적으로 풀린다. */
export default defineAchievement({
  id: 'ach.gipi15',
  order: 45,
  name: { ko: '바닥이 안 보인다' },
  desc: { ko: '깊이 15에서 밤을 지킨다.' },
  goal: { counter: 'max:depthWon', gte: 15 },
  reward: { feathers: 600, eggs: 8 },
});
