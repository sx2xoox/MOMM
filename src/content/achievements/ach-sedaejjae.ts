import { defineAchievement } from '@/sim/registry';

/** 서열. 한 무리 안에서 이어진 찬탈 수. 연장 다듬이 방망이 · 패 쥐도 새도 모르게가 풀린다. */
export default defineAchievement({
  id: 'ach.sedaejjae',
  order: 51,
  name: { ko: '세 대째' },
  desc: { ko: '한 무리의 대장을 세 번 갈아 치운다.' },
  goal: { counter: 'max:usurpChain', gte: 3 },
  reward: { feathers: 50 },
});
