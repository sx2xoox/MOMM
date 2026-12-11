import { defineAchievement } from '@/sim/registry';

/** 엉뚱한 것. cards 는 판마다 받은 패의 수를 더해 간다. 패 쌍륙이 풀린다. */
export default defineAchievement({
  id: 'ach.paeyoksim',
  order: 83,
  name: { ko: '패 욕심' },
  desc: { ko: '패를 2,500장 받는다.' },
  goal: { counter: 'cards', gte: 2500 },
  reward: { feathers: 500, eggs: 5 },
});
