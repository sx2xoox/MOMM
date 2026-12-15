import { defineAchievement } from '@/sim/registry';

/** 첫걸음. 밤손님 여우가 이 업적으로 풀린다. */
export default defineAchievement({
  id: 'ach.munteok',
  order: 5,
  name: { ko: '문턱 넘기' },
  desc: { ko: '우두머리를 처음 쓰러뜨린다.' },
  goal: { counter: 'bossKills', gte: 1 },
  reward: { feathers: 30 },
});
