import { defineAchievement } from '@/sim/registry';

/** 엉뚱한 것. 이기든 지든 판 삼백. 패 역마살이 풀린다. */
export default defineAchievement({
  id: 'ach.yeokma',
  order: 82,
  name: { ko: '발 붙일 데 없다' },
  desc: { ko: '판을 300번 나선다.' },
  goal: { counter: 'runs', gte: 300 },
  reward: { feathers: 500, eggs: 5 },
});
