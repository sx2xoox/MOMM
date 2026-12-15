import { defineAchievement } from '@/sim/registry';

/** 울음. 패 혼불 · 연장 도깨비불이 풀린다. */
export default defineAchievement({
  id: 'ach.moksuin',
  order: 58,
  name: { ko: '목 쉰 닭장' },
  desc: { ko: '울음을 500번 끊는다.' },
  goal: { counter: 'crowCuts', gte: 500 },
  reward: { feathers: 100 },
});
