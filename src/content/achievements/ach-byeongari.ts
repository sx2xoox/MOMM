import { defineAchievement } from '@/sim/registry';

/** 엉뚱한 것. 굴이 진 판의 killedBy 로 lostTo:<id> 를 올린다. 병아리에게 진 판이다. */
export default defineAchievement({
  id: 'ach.byeongari',
  order: 85,
  name: { ko: '병아리한테' },
  desc: { ko: '병아리에게 날이 밝는다.' },
  hidden: true,
  goal: { counter: 'lostTo:byeongari', gte: 1 },
  reward: { feathers: 50 },
});
