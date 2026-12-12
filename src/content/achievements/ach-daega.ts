import { defineAchievement } from '@/sim/registry';

/** 서열. 깊은 끝이라 가려 둔다. 대장이 쓰러질 때마다 한 무리 안에서 하나씩 이어 센다. */
export default defineAchievement({
  id: 'ach.daega',
  order: 54,
  name: { ko: '대가 끊겼다' },
  desc: { ko: '한 무리의 대장을 일곱 번 갈아 치운다.' },
  hidden: true,
  goal: { counter: 'max:usurpChain', gte: 7 },
  reward: { feathers: 300, eggs: 3 },
});
