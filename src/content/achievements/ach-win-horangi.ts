import { defineAchievement } from '@/sim/registry';

/** 밤손님. 호랑이는 「일곱 손님」으로 풀리는 마지막 밤손님이라 가려 둔다. */
export default defineAchievement({
  id: 'ach.win.horangi',
  order: 40,
  name: { ko: '곶감보다 무섭다' },
  desc: { ko: '호랑이로 밤을 지킨다.' },
  hidden: true,
  goal: { counter: 'win:horangi', gte: 1 },
  reward: { feathers: 80, eggs: 1 },
});
