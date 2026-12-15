import { defineAchievement } from '@/sim/registry';

/** 시간. 오백 시진은 천 시간이다. 거기까지 온 사람에게만 보인다. */
export default defineAchievement({
  id: 'ach.obaeksijin',
  order: 79,
  name: { ko: '오백 시진' },
  desc: { ko: '밤을 1,000시간 지샌다.' },
  hidden: true,
  goal: { counter: 'playSeconds', gte: 3600000 },
  reward: { feathers: 1000, eggs: 20 },
});
