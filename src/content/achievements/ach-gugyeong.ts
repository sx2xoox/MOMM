import { defineAchievement } from '@/sim/registry';

/** 첫걸음. 연장 엽전 꾸러미와 재주 탈춤이 풀린다. */
export default defineAchievement({
  id: 'ach.gugyeong',
  order: 7,
  name: { ko: '구경꾼' },
  desc: { ko: '사건을 20번 겪는다.' },
  goal: { counter: 'events', gte: 20 },
  reward: { feathers: 30 },
});
