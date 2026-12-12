import { defineAchievement } from '@/sim/registry';

/** 각성. 연장 방울 · 패 굿판이 풀린다. */
export default defineAchievement({
  id: 'ach.gutpan',
  order: 68,
  name: { ko: '굿 한 판' },
  desc: { ko: '각성이나 비기를 5번 연다.' },
  goal: { counter: 'awakens', gte: 5 },
  reward: { feathers: 80 },
});
