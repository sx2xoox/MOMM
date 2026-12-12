import { defineAchievement } from '@/sim/registry';

/** 우두머리. 변덕 울음 장이 풀린다. */
export default defineAchievement({
  id: 'ach.keunmok',
  order: 32,
  name: { ko: '큰 목 막기' },
  desc: { ko: '우두머리의 울음을 25번 끊는다.' },
  goal: { counter: 'bossCrowCuts', gte: 25 },
  reward: { feathers: 120 },
});
