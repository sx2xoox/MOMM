import { defineAchievement } from '@/sim/registry';

/** 우두머리. 삼경부터는 아직 못 본 우두머리를 가려 둔다. */
export default defineAchievement({
  id: 'ach.dalgyalgwisin',
  order: 20,
  name: { ko: '얼굴 찾아 주기' },
  desc: { ko: '달걀귀신을 쓰러뜨린다.' },
  hidden: true,
  goal: { counter: 'boss:dalgyalgwisin', gte: 1 },
  reward: { feathers: 80 },
});
