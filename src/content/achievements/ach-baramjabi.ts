import { defineAchievement } from '@/sim/registry';

/** 족보. 바람 3장 족보를 처음 맞춘 판. 재주 자치기와 그 열쇠 패 새우 등이 함께 풀린다. */
export default defineAchievement({
  id: 'ach.baramjabi',
  order: 60,
  name: { ko: '바람잡이 노릇' },
  desc: { ko: '바람잡이 족보를 맞춘다.' },
  goal: { counter: 'set:baramjabi', gte: 1 },
  reward: { feathers: 40 },
});
