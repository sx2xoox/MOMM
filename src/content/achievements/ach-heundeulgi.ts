import { defineAchievement } from '@/sim/registry';

/** 족보. set:<id> 는 판마다 한 번만 오르니 세 판에서 맞춰야 한다. 연장 화승총과 열쇠 패 달군 인두가 풀린다. */
export default defineAchievement({
  id: 'ach.heundeulgi',
  order: 61,
  name: { ko: '세 번 흔들기' },
  desc: { ko: '흔들기 족보를 세 판에서 맞춘다.' },
  goal: { counter: 'set:heundeulgi', gte: 3 },
  reward: { feathers: 60 },
});
