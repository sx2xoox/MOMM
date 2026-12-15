import { defineAchievement } from '@/sim/registry';

/** 각성. max: 카운터라 여러 판에 나눠 채울 수 없다. */
export default defineAchievement({
  id: 'ach.dununtteugi',
  order: 69,
  name: { ko: '두 눈 뜨기' },
  desc: { ko: '한 판에서 각성이나 비기를 둘 연다.' },
  hidden: true,
  goal: { counter: 'max:awakensRun', gte: 2 },
  reward: { feathers: 150, eggs: 1 },
});
