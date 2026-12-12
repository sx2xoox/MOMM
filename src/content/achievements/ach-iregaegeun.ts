import { defineAchievement } from '@/sim/registry';

/** 오늘 밤. 굴이 오늘 밤 기록의 날짜로 잇달아 나선 날을 센다. 지든 이기든 나서기만 하면 된다. */
export default defineAchievement({
  id: 'ach.iregaegeun',
  order: 76,
  name: { ko: '이레 개근' },
  desc: { ko: '7일 잇달아 오늘 밤에 나선다.' },
  goal: { counter: 'max:dailyStreak', gte: 7 },
  reward: { feathers: 200, eggs: 2 },
});
