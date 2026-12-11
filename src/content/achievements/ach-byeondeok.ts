import { defineAchievement } from '@/sim/registry';

/** 엉뚱한 것. max:whimsWon 은 이긴 판에 켠 변덕의 수다. 변덕 알곡만이 풀린다. */
export default defineAchievement({
  id: 'ach.byeondeok',
  order: 87,
  name: { ko: '변덕쟁이' },
  desc: { ko: '변덕 셋을 켜고 밤을 지킨다.' },
  goal: { counter: 'max:whimsWon', gte: 3 },
  reward: { feathers: 200, eggs: 2 },
});
