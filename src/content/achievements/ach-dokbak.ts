import { defineAchievement } from '@/sim/registry';

/** 족보. 독 6장 족보라 쌍피보다 늦다. 패 손님마마가 풀린다. */
export default defineAchievement({
  id: 'ach.dokbak',
  order: 64,
  name: { ko: '독박 쓰기' },
  desc: { ko: '독박 족보를 맞춘다.' },
  goal: { counter: 'set:dokbak', gte: 1 },
  reward: { feathers: 100 },
});
