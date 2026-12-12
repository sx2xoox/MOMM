import { defineAchievement } from '@/sim/registry';

/** 우두머리. 초경의 알할멈. */
export default defineAchievement({
  id: 'ach.alhalmeom',
  order: 17,
  name: { ko: '둥지 털이' },
  desc: { ko: '알할멈을 쓰러뜨린다.' },
  goal: { counter: 'boss:alhalmeom', gte: 1 },
  reward: { feathers: 40 },
});
