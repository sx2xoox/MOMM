import { defineAchievement } from '@/sim/registry';

/** 우두머리. 초경의 문지기. */
export default defineAchievement({
  id: 'ach.saebyeokjabi',
  order: 16,
  name: { ko: '문지기 교대' },
  desc: { ko: '새벽잡이를 쓰러뜨린다.' },
  goal: { counter: 'boss:saebyeokjabi', gte: 1 },
  reward: { feathers: 40 },
});
