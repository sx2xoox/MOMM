import { defineAchievement } from '@/sim/registry';

/** 엉뚱한 것. 진 판 스물다섯. 패 우는 아이 젖 준다가 풀린다. */
export default defineAchievement({
  id: 'ach.uneunai',
  order: 81,
  name: { ko: '울어야 준다' },
  desc: { ko: '날이 밝는 것을 25번 본다.' },
  goal: { counter: 'dawns', gte: 25 },
  reward: { feathers: 80 },
});
