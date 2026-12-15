import { defineAchievement } from '@/sim/registry';

/** 경. 연장 부채와 재주 썰매타기가 풀린다. */
export default defineAchievement({
  id: 'ach.igyeong',
  order: 11,
  name: { ko: '이경 마중' },
  desc: { ko: '이경에 들어선다.' },
  goal: { counter: 'max:act', gte: 2 },
  reward: { feathers: 30 },
});
