import { defineAchievement } from '@/sim/registry';

/** 엉뚱한 것. coopWins 는 판 진행 층이 밤손님 둘 이상으로 이긴 판마다 올린다. */
export default defineAchievement({
  id: 'ach.hamkke',
  order: 88,
  name: { ko: '둘이 지킨 밤' },
  desc: { ko: '함께하기로 밤을 지킨다.' },
  goal: { counter: 'coopWins', gte: 1 },
  reward: { feathers: 150, eggs: 2 },
});
