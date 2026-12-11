import { defineAchievement } from '@/sim/registry';

/** 엉뚱한 것. 병아리만 만 마리. 같은 이름의 정예(감별사)와는 상관없다. */
export default defineAchievement({
  id: 'ach.gambyeolsa',
  order: 86,
  name: { ko: '병아리 감별사' },
  desc: { ko: '병아리를 10,000마리 잡는다.' },
  hidden: true,
  goal: { counter: 'kill:byeongari', gte: 10000 },
  reward: { feathers: 200, eggs: 2 },
});
