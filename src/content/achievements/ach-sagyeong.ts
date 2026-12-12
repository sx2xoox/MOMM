import { defineAchievement } from '@/sim/registry';

/** 경. 연장 고드름과 재주 고싸움이 풀린다. */
export default defineAchievement({
  id: 'ach.sagyeong',
  order: 13,
  name: { ko: '사경 고개' },
  desc: { ko: '사경에 들어선다.' },
  goal: { counter: 'max:act', gte: 4 },
  reward: { feathers: 70 },
});
