import { defineAchievement } from '@/sim/registry';

/** 끝없는 밤의 깊은 끝. 이루기 전에는 가려 둔다. */
export default defineAchievement({
  id: 'ach.haegaijeot',
  order: 74,
  name: { ko: '해가 잊었다' },
  desc: { ko: '끝없는 밤에서 길목 120개를 지난다.' },
  hidden: true,
  goal: { counter: 'max:endless', gte: 120 },
  reward: { feathers: 800, eggs: 12 },
});
