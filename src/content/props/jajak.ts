import { defineProp } from '@/sim/registry';

/** 자작나무. 부서지지 않는다. 가늘어서 걸음은 덜 막고 탄은 막는다. 사경 계림의 숲이다. */
export default defineProp({
  id: 'jajak',
  name: { ko: '자작나무' },
  rig: 'jajak',
  r: 14,
  solid: true,
});
