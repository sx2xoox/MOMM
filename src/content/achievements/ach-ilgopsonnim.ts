import { defineAchievement } from '@/sim/registry';

/** 밤손님. 한 번이라도 이긴 밤손님의 수(굴이 숙련 기록에서 센다). 밤손님 호랑이가 풀린다. */
export default defineAchievement({
  id: 'ach.ilgopsonnim',
  order: 41,
  name: { ko: '일곱 손님' },
  desc: { ko: '일곱 밤손님으로 한 번씩 밤을 지킨다.' },
  goal: { counter: 'max:roster', gte: 7 },
  reward: { feathers: 300, eggs: 5 },
});
