import { defineAchievement } from '@/sim/registry';

/** 울음 20번 끊기. unlock 으로 이 업적을 가리킨 화승총이 함께 풀린다. 'crowCuts' 는 엔진이 적는 카운터다. */
export default defineAchievement({
  id: 'follow-ach.mokcheong',
  name: { ko: '목청 꺾기' },
  desc: { ko: '닭의 울음을 20번 끊는다.' },
  goal: { counter: 'crowCuts', gte: 20 },
  reward: { feathers: 25 },
});
