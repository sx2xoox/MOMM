import { defineAchievement } from '@/sim/registry';

/** 서열. 재주 차전놀이가 풀린다. */
export default defineAchievement({
  id: 'ach.nedaejjae',
  order: 52,
  name: { ko: '네 대째' },
  desc: { ko: '한 무리의 대장을 네 번 갈아 치운다.' },
  goal: { counter: 'max:usurpChain', gte: 4 },
  reward: { feathers: 70 },
});
