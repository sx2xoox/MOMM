import { defineAchievement } from '@/sim/registry';

/** 우두머리. 숨은 우두머리 어미. */
export default defineAchievement({
  id: 'ach.eomi',
  order: 28,
  name: { ko: '도로 앉힘' },
  desc: { ko: '어미를 도로 앉힌다.' },
  hidden: true,
  goal: { counter: 'boss:eomi', gte: 1 },
  reward: { feathers: 300, eggs: 5 },
});
