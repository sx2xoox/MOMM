import { defineAchievement } from '@/sim/registry';

/** 울음. 변덕 울음 잔치가 풀린다. */
export default defineAchievement({
  id: 'ach.saebyeokdodun',
  order: 59,
  name: { ko: '새벽 도둑' },
  desc: { ko: '울음을 3,000번 끊는다.' },
  goal: { counter: 'crowCuts', gte: 3000 },
  reward: { feathers: 300, eggs: 3 },
});
