import { defineAchievement } from '@/sim/registry';

/** 우두머리. 연장 부싯돌 · 재주 씨름이 풀린다. */
export default defineAchievement({
  id: 'ach.bujeok',
  order: 29,
  name: { ko: '부적 다섯 장' },
  desc: { ko: '우두머리를 5번 쓰러뜨린다.' },
  goal: { counter: 'bossKills', gte: 5 },
  reward: { feathers: 50 },
});
