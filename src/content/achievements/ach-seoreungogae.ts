import { defineAchievement } from '@/sim/registry';

/** 한 판의 기록. 연장 솔잎 다발 · 패 휘모리가 풀린다. */
export default defineAchievement({
  id: 'ach.seoreungogae',
  order: 70,
  name: { ko: '서른 고개' },
  desc: { ko: '한 판에서 30단계에 오른다.' },
  goal: { counter: 'max:level', gte: 30 },
  reward: { feathers: 80 },
});
