import { defineAchievement } from '@/sim/registry';

/** 밤손님. 처음부터 있는 족제비로 이긴 판. */
export default defineAchievement({
  id: 'ach.win.jokjebi',
  order: 33,
  name: { ko: '단골 대접' },
  desc: { ko: '족제비로 밤을 지킨다.' },
  goal: { counter: 'win:jokjebi', gte: 1 },
  reward: { feathers: 80, eggs: 1 },
});
