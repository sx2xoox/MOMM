import { defineAchievement } from '@/sim/registry';

/** 시간. 백 시진은 이백 시간이다. 패 동짓달 긴 밤이 풀린다. */
export default defineAchievement({
  id: 'ach.baeksijin',
  order: 78,
  name: { ko: '백 시진' },
  desc: { ko: '밤을 200시간 지샌다.' },
  goal: { counter: 'playSeconds', gte: 720000 },
  reward: { feathers: 600, eggs: 5 },
});
