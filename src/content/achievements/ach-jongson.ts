import { defineAchievement } from '@/sim/registry';

/** 서열. 패 못 먹어도 고가 풀린다. */
export default defineAchievement({
  id: 'ach.jongson',
  order: 53,
  name: { ko: '다섯 대 종손' },
  desc: { ko: '한 무리의 대장을 다섯 번 갈아 치운다.' },
  goal: { counter: 'max:usurpChain', gte: 5 },
  reward: { feathers: 100 },
});
