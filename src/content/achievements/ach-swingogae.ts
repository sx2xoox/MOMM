import { defineAchievement } from '@/sim/registry';

/** 한 판의 기록. 50단계는 깊은 끝이라 가려 둔다. */
export default defineAchievement({
  id: 'ach.swingogae',
  order: 72,
  name: { ko: '쉰 고개' },
  desc: { ko: '한 판에서 50단계에 오른다.' },
  hidden: true,
  goal: { counter: 'max:level', gte: 50 },
  reward: { feathers: 300, eggs: 3 },
});
