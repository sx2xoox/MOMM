import { defineProp } from '@/sim/registry';

/** 울타리 기둥. 부서지지 않는다. 탄을 막는 엄폐물이다. */
export default defineProp({
  id: 'ultari',
  name: { ko: '울타리 기둥' },
  rig: 'ultari',
  rect: { w: 86, h: 16 },
  solid: true,
});
