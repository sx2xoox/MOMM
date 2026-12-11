import { defineAchievement } from '@/sim/registry';

/** 첫걸음. 재주 줄다리기가 이 업적으로 풀린다. */
export default defineAchievement({
  id: 'ach.seoyeol',
  order: 2,
  name: { ko: '서열 정리' },
  desc: { ko: '대장닭을 30마리 잡는다.' },
  goal: { counter: 'usurps', gte: 30 },
  reward: { feathers: 20 },
});
