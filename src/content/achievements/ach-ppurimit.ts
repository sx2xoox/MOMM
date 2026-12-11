import { defineAchievement } from '@/sim/registry';

/**
 * 우두머리. 첫닭을 처음 넘는 것은 「밤지기」가 맡고, 세 번째에 어미가 풀린다.
 * unlock 은 어미 쪽에 단다. 풀리는 것을 가리는 업적은 이것 하나뿐이다.
 */
export default defineAchievement({
  id: 'ach.ppurimit',
  order: 26,
  name: { ko: '뿌리 밑' },
  desc: { ko: '첫닭을 세 번 넘는다.' },
  hidden: true,
  goal: { counter: 'boss:cheotdak', gte: 3 },
  reward: { feathers: 150, eggs: 2 },
});
