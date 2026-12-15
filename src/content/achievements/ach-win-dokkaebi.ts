import { defineAchievement } from '@/sim/registry';

/** 밤손님. 도깨비로 이긴 판. 연장 말뚝이 풀린다. */
export default defineAchievement({
  id: 'ach.win.dokkaebi',
  order: 37,
  name: { ko: '모래판 주인' },
  desc: { ko: '도깨비로 밤을 지킨다.' },
  goal: { counter: 'win:dokkaebi', gte: 1 },
  reward: { feathers: 80, eggs: 1 },
});
