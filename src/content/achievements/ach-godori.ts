import { defineAchievement } from '@/sim/registry';

/** 족보. 까치 · 까마귀 · 솔개를 한 판에 다 쥐어야 하는 이름 족보. 엉뚱한 짓이라 가려 둔다. */
export default defineAchievement({
  id: 'ach.godori',
  order: 66,
  name: { ko: '새 다섯 마리' },
  desc: { ko: '고도리 족보를 맞춘다.' },
  hidden: true,
  goal: { counter: 'set:godori', gte: 1 },
  reward: { feathers: 150 },
});
