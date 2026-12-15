import { defineAchievement } from '@/sim/registry';

/** 우두머리. 삼경부터는 아직 못 본 우두머리를 가려 둔다. */
export default defineAchievement({
  id: 'ach.gajjabonghwang',
  order: 25,
  name: { ko: '재는 재로' },
  desc: { ko: '가짜 봉황을 쓰러뜨린다.' },
  hidden: true,
  goal: { counter: 'boss:gajjabonghwang', gte: 1 },
  reward: { feathers: 120 },
});
