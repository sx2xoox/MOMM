import { defineAchievement } from '@/sim/registry';

/** 깊이. 변덕 우두머리 둘이 이 업적으로 풀린다. */
export default defineAchievement({
  id: 'ach.gipi20',
  order: 46,
  name: { ko: '바닥을 쳤다' },
  desc: { ko: '깊이 20에서 밤을 지킨다.' },
  goal: { counter: 'max:depthWon', gte: 20 },
  reward: { feathers: 800, eggs: 15 },
});
