import { defineAchievement } from '@/sim/registry';

/** 우두머리. 삼경부터는 아직 못 본 우두머리를 가려 둔다. */
export default defineAchievement({
  id: 'ach.huindak',
  order: 22,
  name: { ko: '흰 깃 한 줌' },
  desc: { ko: '흰닭을 쓰러뜨린다.' },
  hidden: true,
  goal: { counter: 'boss:huindak', gte: 1 },
  reward: { feathers: 100 },
});
