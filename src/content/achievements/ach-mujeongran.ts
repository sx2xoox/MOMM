import { defineAchievement } from '@/sim/registry';

/** 우두머리. 삼경부터는 아직 못 본 우두머리를 가려 둔다. */
export default defineAchievement({
  id: 'ach.mujeongran',
  order: 21,
  name: { ko: '부화 실패' },
  desc: { ko: '무정란을 쓰러뜨린다.' },
  hidden: true,
  goal: { counter: 'boss:mujeongran', gte: 1 },
  reward: { feathers: 80 },
});
