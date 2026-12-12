import { defineAchievement } from '@/sim/registry';

/** 울음. 밤손님 부엉이가 풀린다. */
export default defineAchievement({
  id: 'ach.gwibalgeun',
  order: 57,
  name: { ko: '귀 밝은 밤' },
  desc: { ko: '울음을 200번 끊는다.' },
  goal: { counter: 'crowCuts', gte: 200 },
  reward: { feathers: 60 },
});
