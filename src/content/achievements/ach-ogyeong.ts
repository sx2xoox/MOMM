import { defineAchievement } from '@/sim/registry';

/** 경. 패 풍백과 나는 놈이 풀린다. */
export default defineAchievement({
  id: 'ach.ogyeong',
  order: 14,
  name: { ko: '오경 문턱' },
  desc: { ko: '오경에 들어선다.' },
  goal: { counter: 'max:act', gte: 5 },
  reward: { feathers: 90 },
});
