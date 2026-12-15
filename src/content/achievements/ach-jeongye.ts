import { defineAchievement } from '@/sim/registry';

/** 서열. 재주 투호 · 패 쥐 난 다리가 풀린다. */
export default defineAchievement({
  id: 'ach.jeongye',
  order: 55,
  name: { ko: '정예 사냥' },
  desc: { ko: '정예를 15마리 잡는다.' },
  goal: { counter: 'eliteKills', gte: 15 },
  reward: { feathers: 40 },
});
