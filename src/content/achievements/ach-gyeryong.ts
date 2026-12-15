import { defineAchievement } from '@/sim/registry';

/** 우두머리. 삼경부터는 아직 못 본 우두머리를 가려 둔다. */
export default defineAchievement({
  id: 'ach.gyeryong',
  order: 24,
  name: { ko: '뿌리 뽑기' },
  desc: { ko: '계룡을 쓰러뜨린다.' },
  hidden: true,
  goal: { counter: 'boss:gyeryong', gte: 1 },
  reward: { feathers: 120 },
});
