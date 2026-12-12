import { defineAchievement } from '@/sim/registry';

/** 족보. max:setKinds 는 굴이 판마다 값이 1 이상인 set:<id> 의 가짓수로 적는다. 족보는 모두 24가지다. */
export default defineAchievement({
  id: 'ach.jokbobaksa',
  order: 65,
  name: { ko: '족보 박사' },
  desc: { ko: '족보 24가지를 모두 맞춘다.' },
  goal: { counter: 'max:setKinds', gte: 24 },
  reward: { feathers: 600, eggs: 8 },
});
