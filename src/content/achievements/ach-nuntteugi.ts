import { defineAchievement } from '@/sim/registry';

/** 각성. 연장 꽹과리 · 재주 말뚝박기가 풀린다. */
export default defineAchievement({
  id: 'ach.nuntteugi',
  order: 67,
  name: { ko: '세 번 눈뜨기' },
  desc: { ko: '각성이나 비기를 3번 연다.' },
  goal: { counter: 'awakens', gte: 3 },
  reward: { feathers: 60 },
});
