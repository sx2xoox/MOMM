import { defineAchievement } from '@/sim/registry';

/** 우두머리. 이경의 반반. */
export default defineAchievement({
  id: 'ach.banban',
  order: 18,
  name: { ko: '반반 무 많이' },
  desc: { ko: '반반을 쓰러뜨린다.' },
  goal: { counter: 'boss:banban', gte: 1 },
  reward: { feathers: 60 },
});
