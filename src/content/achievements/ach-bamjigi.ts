import { defineAchievement } from '@/sim/registry';

/** 경. 첫닭을 처음 넘은 날. 밤손님 두꺼비 · 패 비광 · 변덕 여섯이 풀린다. */
export default defineAchievement({
  id: 'ach.bamjigi',
  order: 15,
  name: { ko: '밤지기' },
  desc: { ko: '처음으로 밤을 지킨다.' },
  goal: { counter: 'wins', gte: 1 },
  reward: { feathers: 100, eggs: 3 },
});
