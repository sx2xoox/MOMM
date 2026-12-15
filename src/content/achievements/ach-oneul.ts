import { defineAchievement } from '@/sim/registry';

/** 오늘 밤. daily 는 오늘 밤 판을 이겼을 때만 오른다. */
export default defineAchievement({
  id: 'ach.oneul',
  order: 75,
  name: { ko: '오늘은 지켰다' },
  desc: { ko: '오늘 밤을 끝까지 지킨다.' },
  goal: { counter: 'daily', gte: 1 },
  reward: { feathers: 80 },
});
