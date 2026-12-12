import { defineProp } from '@/sim/registry';

/** 그루터기. 부서지지 않는다. 베어 낸 나무 밑동이 길과 탄을 막는다. */
export default defineProp({
  id: 'geuruteogi',
  name: { ko: '그루터기' },
  rig: 'geuruteogi',
  r: 22,
  solid: true,
});
