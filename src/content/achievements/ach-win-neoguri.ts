import { defineAchievement } from '@/sim/registry';

/** 밤손님. 너구리로 이긴 판. */
export default defineAchievement({
  id: 'ach.win.neoguri',
  order: 38,
  name: { ko: '덫 값' },
  desc: { ko: '너구리로 밤을 지킨다.' },
  goal: { counter: 'win:neoguri', gte: 1 },
  reward: { feathers: 80, eggs: 1 },
});
