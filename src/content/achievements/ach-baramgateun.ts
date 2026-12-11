import { defineAchievement } from '@/sim/registry';

/** 우두머리. max: 카운터라 여러 판에 나눠 채울 수 없다. */
export default defineAchievement({
  id: 'ach.baramgateun',
  order: 31,
  name: { ko: '바람 같은 밤' },
  desc: { ko: '한 판에서 우두머리 셋을 안 맞고 넘는다.' },
  hidden: true,
  goal: { counter: 'max:noHitBoss', gte: 3 },
  reward: { feathers: 300, eggs: 3 },
});
