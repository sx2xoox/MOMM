import { defineAchievement } from '@/sim/registry';

/** 엉뚱한 것. revives 는 엔진이 되살아나기를 쓸 때마다 올린다. 판을 넘어 쌓인다. */
export default defineAchievement({
  id: 'ach.moksumahop',
  order: 89,
  name: { ko: '목숨이 아홉' },
  desc: { ko: '되살아나기를 9번 쓴다.' },
  hidden: true,
  goal: { counter: 'revives', gte: 9 },
  reward: { feathers: 150, eggs: 1 },
});
