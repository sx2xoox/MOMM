import { defineAchievement } from '@/sim/registry';

/** 엉뚱한 것. 「구경꾼」의 두 배. 패 엿장수 맘대로가 풀린다. */
export default defineAchievement({
  id: 'ach.chamgyeon',
  order: 84,
  name: { ko: '길목 참견' },
  desc: { ko: '사건을 40번 겪는다.' },
  goal: { counter: 'events', gte: 40 },
  reward: { feathers: 80 },
});
