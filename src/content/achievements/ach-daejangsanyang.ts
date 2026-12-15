import { defineAchievement } from '@/sim/registry';

/** 서열. 패 독불장군이 풀린다. */
export default defineAchievement({
  id: 'ach.daejangsanyang',
  order: 49,
  name: { ko: '대장 사냥꾼' },
  desc: { ko: '대장닭을 3,000마리 잡는다.' },
  goal: { counter: 'usurps', gte: 3000 },
  reward: { feathers: 100 },
});
