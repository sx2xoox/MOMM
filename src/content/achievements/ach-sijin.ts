import { defineAchievement } from '@/sim/registry';

/** 시간. 한 시진은 두 시간이다. 재주 그네뛰기와 연장 반딧불 호롱이 풀린다. */
export default defineAchievement({
  id: 'ach.sijin',
  order: 77,
  name: { ko: '두 시진' },
  desc: { ko: '밤을 4시간 지샌다.' },
  goal: { counter: 'playSeconds', gte: 14400 },
  reward: { feathers: 40 },
});
