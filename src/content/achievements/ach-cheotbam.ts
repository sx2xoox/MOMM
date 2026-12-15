import { defineAchievement } from '@/sim/registry';

/** 첫걸음. 처음 끝낸 판이면 이기든 지든 센다. */
export default defineAchievement({
  id: 'ach.cheotbam',
  order: 1,
  name: { ko: '첫 밤' },
  desc: { ko: '판을 한 번 끝낸다.' },
  goal: { counter: 'runs', gte: 1 },
  reward: { feathers: 20 },
});
