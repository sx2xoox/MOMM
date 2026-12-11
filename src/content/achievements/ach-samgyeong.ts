import { defineAchievement } from '@/sim/registry';

/** 경. 밤손님 너구리와 패 낮달이 풀린다. */
export default defineAchievement({
  id: 'ach.samgyeong',
  order: 12,
  name: { ko: '삼경 너머' },
  desc: { ko: '삼경에 들어선다.' },
  goal: { counter: 'max:act', gte: 3 },
  reward: { feathers: 50 },
});
