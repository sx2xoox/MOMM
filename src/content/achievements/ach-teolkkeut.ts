import { defineAchievement } from '@/sim/registry';

/** 우두머리. 연장 거문고 · 패 어둑시니가 풀린다. */
export default defineAchievement({
  id: 'ach.teolkkeut',
  order: 30,
  name: { ko: '털끝 하나' },
  desc: { ko: '한 대도 안 맞고 우두머리를 쓰러뜨린다.' },
  goal: { counter: 'max:noHitBoss', gte: 1 },
  reward: { feathers: 80 },
});
