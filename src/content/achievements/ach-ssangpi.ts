import { defineAchievement } from '@/sim/registry';

/** 족보. 독 3장 족보를 처음 맞춘 판. 패 모깃불이 풀린다. */
export default defineAchievement({
  id: 'ach.ssangpi',
  order: 63,
  name: { ko: '쌍피 한 쌍' },
  desc: { ko: '쌍피 족보를 맞춘다.' },
  goal: { counter: 'set:ssangpi', gte: 1 },
  reward: { feathers: 40 },
});
