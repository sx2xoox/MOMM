import { defineAchievement } from '@/sim/registry';

/** 방아닭 100마리. unlock 으로 이 업적을 가리킨 콘텐츠(고슴도치)가 함께 풀린다. */
export default defineAchievement({
  id: 'guide-ach.bangadak',
  name: { ko: '방앗간 주인' },
  desc: { ko: '방아닭을 100마리 잡는다.' },
  goal: { counter: 'kill:guide-bangadak', gte: 100 },
  reward: { feathers: 30 },
});
