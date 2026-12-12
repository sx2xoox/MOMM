import { defineAchievement } from '@/sim/registry';

/** 우두머리. 이경의 가마솥. */
export default defineAchievement({
  id: 'ach.gamasot',
  order: 19,
  name: { ko: '설거지' },
  desc: { ko: '가마솥을 쓰러뜨린다.' },
  goal: { counter: 'boss:gamasot', gte: 1 },
  reward: { feathers: 60 },
});
