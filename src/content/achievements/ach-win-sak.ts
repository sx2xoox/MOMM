import { defineAchievement } from '@/sim/registry';

/** 밤손님. 삵으로 이긴 판. */
export default defineAchievement({
  id: 'ach.win.sak',
  order: 36,
  name: { ko: '발톱 자국' },
  desc: { ko: '삵으로 밤을 지킨다.' },
  goal: { counter: 'win:sak', gte: 1 },
  reward: { feathers: 80, eggs: 1 },
});
