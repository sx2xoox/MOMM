import { defineAchievement } from '@/sim/registry';

/** 첫걸음. 재주 고누와 연장 떡메가 풀린다. */
export default defineAchievement({
  id: 'ach.seumugogae',
  order: 8,
  name: { ko: '스무 고개' },
  desc: { ko: '한 판에서 20단계에 오른다.' },
  goal: { counter: 'max:level', gte: 20 },
  reward: { feathers: 40 },
});
