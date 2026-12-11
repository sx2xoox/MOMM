import { defineAchievement } from '@/sim/registry';

/** 울음. 재주 널뛰기 · 패 재갈이 풀린다. */
export default defineAchievement({
  id: 'ach.mokcheong',
  order: 56,
  name: { ko: '목청 단속' },
  desc: { ko: '울음을 100번 끊는다.' },
  goal: { counter: 'crowCuts', gte: 100 },
  reward: { feathers: 40 },
});
