import { defineAchievement } from '@/sim/registry';

/** 첫걸음. 밤손님 삵과 패 밤참이 풀린다. */
export default defineAchievement({
  id: 'ach.bamchamgeori',
  order: 9,
  name: { ko: '밤참 거리' },
  desc: { ko: '닭을 5,000마리 잡는다.' },
  goal: { counter: 'kills', gte: 5000 },
  reward: { feathers: 40 },
});
