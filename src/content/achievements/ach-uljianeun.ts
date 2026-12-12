import { defineAchievement } from '@/sim/registry';

/** 우두머리. 어미 길목의 조건을 처음 맞춘 날 열린다. 어미가 잠겨 있으면 이것이 귀띔이 된다. */
export default defineAchievement({
  id: 'ach.uljianeun',
  order: 27,
  name: { ko: '울지 않은 아침' },
  desc: { ko: '첫닭이 한 번도 다 울지 못하게 하고 넘는다.' },
  hidden: true,
  goal: { counter: 'quietCheotdak', gte: 1 },
  reward: { feathers: 200, eggs: 3 },
});
