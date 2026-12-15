import { defineAchievement } from '@/sim/registry';

/** 첫걸음. 패 입막음 값이 이 업적으로 풀린다. */
export default defineAchievement({
  id: 'ach.ipdansok',
  order: 3,
  name: { ko: '입단속' },
  desc: { ko: '울음을 25번 끊는다.' },
  goal: { counter: 'crowCuts', gte: 25 },
  reward: { feathers: 25 },
});
