import { defineAchievement } from '@/sim/registry';

/** 첫걸음. 연장 낫이 이 업적으로 풀린다. */
export default defineAchievement({
  id: 'ach.natjil',
  order: 10,
  name: { ko: '낫질 한 철' },
  desc: { ko: '닭을 15,000마리 잡는다.' },
  goal: { counter: 'kills', gte: 15000 },
  reward: { feathers: 80 },
});
