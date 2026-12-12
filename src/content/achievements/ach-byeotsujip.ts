import { defineAchievement } from '@/sim/registry';

/** 서열. 패 볏 꾸러미가 풀린다. */
export default defineAchievement({
  id: 'ach.byeotsujip',
  order: 50,
  name: { ko: '볏 수집가' },
  desc: { ko: '대장닭을 20,000마리 잡는다.' },
  goal: { counter: 'usurps', gte: 20000 },
  reward: { feathers: 400, eggs: 5 },
});
