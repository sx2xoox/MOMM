import { defineAchievement } from '@/sim/registry';

/** 첫걸음. 재주 비석치기가 이 업적으로 풀린다. */
export default defineAchievement({
  id: 'ach.cheonmari',
  order: 4,
  name: { ko: '천 마리' },
  desc: { ko: '닭을 1,000마리 잡는다.' },
  goal: { counter: 'kills', gte: 1000 },
  reward: { feathers: 25 },
});
