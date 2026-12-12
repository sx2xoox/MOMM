import { defineAchievement } from '@/sim/registry';

/** 한 판의 기록. 겹쳐 쥔 패도 장마다 센다(판 진행 층의 cardCount). */
export default defineAchievement({
  id: 'ach.sonimojara',
  order: 71,
  name: { ko: '손이 모자라다' },
  desc: { ko: '한 판에 패를 30장 쥔다.' },
  hidden: true,
  goal: { counter: 'max:cardsHeld', gte: 30 },
  reward: { feathers: 150, eggs: 1 },
});
