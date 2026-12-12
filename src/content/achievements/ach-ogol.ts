import { defineAchievement } from '@/sim/registry';

/** 우두머리. 삼경부터는 아직 못 본 우두머리를 가려 둔다. */
export default defineAchievement({
  id: 'ach.ogol',
  order: 23,
  name: { ko: '뼈까지 검다' },
  desc: { ko: '오골을 쓰러뜨린다.' },
  hidden: true,
  goal: { counter: 'boss:ogol', gte: 1 },
  reward: { feathers: 100 },
});
