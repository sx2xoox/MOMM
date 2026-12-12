import { defineAchievement } from '@/sim/registry';

/** 서열. 패 모난 돌 · 재주 굴렁쇠가 풀린다. */
export default defineAchievement({
  id: 'ach.jeongmatneun',
  order: 47,
  name: { ko: '정 맞는 돌' },
  desc: { ko: '대장닭을 400마리 잡는다.' },
  goal: { counter: 'usurps', gte: 400 },
  reward: { feathers: 40 },
});
