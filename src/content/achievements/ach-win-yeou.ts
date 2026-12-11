import { defineAchievement } from '@/sim/registry';

/** 밤손님. 여우로 이긴 판. */
export default defineAchievement({
  id: 'ach.win.yeou',
  order: 34,
  name: { ko: '꼬리 아홉' },
  desc: { ko: '여우로 밤을 지킨다.' },
  goal: { counter: 'win:yeou', gte: 1 },
  reward: { feathers: 80, eggs: 1 },
});
