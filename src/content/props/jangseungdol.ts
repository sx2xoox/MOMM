import { defineProp } from '@/sim/registry';

/** 돌장승. 부서지지 않는다. 길과 탄을 막는 굵은 돌기둥이다. */
export default defineProp({
  id: 'jangseungdol',
  name: { ko: '돌장승' },
  rig: 'jangseungdol',
  r: 22,
  solid: true,
});
