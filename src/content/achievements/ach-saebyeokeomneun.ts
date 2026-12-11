import { defineAchievement } from '@/sim/registry';

/** 끝없는 밤. 변덕 장 없는 밤이 이 업적으로 풀린다. */
export default defineAchievement({
  id: 'ach.saebyeokeomneun',
  order: 73,
  name: { ko: '새벽 없는 밤' },
  desc: { ko: '끝없는 밤에서 길목 48개를 지난다.' },
  goal: { counter: 'max:endless', gte: 48 },
  reward: { feathers: 200, eggs: 2 },
});
