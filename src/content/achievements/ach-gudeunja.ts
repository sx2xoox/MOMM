import { defineAchievement } from '@/sim/registry';

/** 족보. 서리 3장 족보를 세 판에서. 패 석빙고가 풀린다. */
export default defineAchievement({
  id: 'ach.gudeunja',
  order: 62,
  name: { ko: '꽁꽁 세 판' },
  desc: { ko: '굳은자 족보를 세 판에서 맞춘다.' },
  goal: { counter: 'set:gudeunja', gte: 3 },
  reward: { feathers: 60 },
});
