import { defineAchievement } from '@/sim/registry';

/** 밤손님. 부엉이로 이긴 판. */
export default defineAchievement({
  id: 'ach.win.bueongi',
  order: 35,
  name: { ko: '소리 없이' },
  desc: { ko: '부엉이로 밤을 지킨다.' },
  goal: { counter: 'win:bueongi', gte: 1 },
  reward: { feathers: 80, eggs: 1 },
});
