import { defineAchievement } from '@/sim/registry';

/** 엉뚱한 것. 「변덕쟁이」의 끝. 한 판에 변덕 여섯을 켜고 이겨야 한다. */
export default defineAchievement({
  id: 'ach.jukkkeutdeut',
  order: 90,
  name: { ko: '변덕이 죽 끓듯' },
  desc: { ko: '변덕 여섯을 켜고 밤을 지킨다.' },
  hidden: true,
  goal: { counter: 'max:whimsWon', gte: 6 },
  reward: { feathers: 500, eggs: 5 },
});
