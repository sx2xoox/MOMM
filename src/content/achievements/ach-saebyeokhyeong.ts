import { defineAchievement } from '@/sim/registry';

/** 엉뚱한 것. 백 번 진 사람에게 주는 위로다. 황금알 셋을 얹었다. */
export default defineAchievement({
  id: 'ach.saebyeokhyeong',
  order: 80,
  name: { ko: '새벽형' },
  desc: { ko: '날이 밝는 것을 100번 본다.' },
  hidden: true,
  goal: { counter: 'dawns', gte: 100 },
  reward: { feathers: 300, eggs: 3 },
});
