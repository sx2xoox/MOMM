import { defineAchievement } from '@/sim/registry';

/** 밤손님. 두꺼비로 이긴 판. 연장 호리병 · 패 병 주고 약 주고가 풀린다. */
export default defineAchievement({
  id: 'ach.win.dukkeobi',
  order: 39,
  name: { ko: '헌 집 새 집' },
  desc: { ko: '두꺼비로 밤을 지킨다.' },
  goal: { counter: 'win:dukkeobi', gte: 1 },
  reward: { feathers: 80, eggs: 1 },
});
