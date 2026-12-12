import { defineProp } from '@/sim/registry';

/** 큰 뿌리. 부서지지 않는다. 오경 부상의 바닥에 낮은 담처럼 길게 누워 길과 탄을 가른다. */
export default defineProp({
  id: 'ppuri',
  name: { ko: '큰 뿌리' },
  rig: 'ppuri',
  rect: { w: 130, h: 40 },
  solid: true,
});
