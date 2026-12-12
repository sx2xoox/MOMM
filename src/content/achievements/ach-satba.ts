import { defineAchievement } from '@/sim/registry';

/** 서열. 밤손님 도깨비가 풀린다. */
export default defineAchievement({
  id: 'ach.satba',
  order: 48,
  name: { ko: '샅바 싸움' },
  desc: { ko: '대장닭을 1,000마리 잡는다.' },
  goal: { counter: 'usurps', gte: 1000 },
  reward: { feathers: 60 },
});
