import { defineProp } from '@/sim/registry';

/** 울타리 기둥. 부서지지 않는다. 가늘어서 걸음은 거의 막지 않고 탄만 이따금 막는다. 싸움터의 눈금 노릇을 한다. */
export default defineProp({
  id: 'ultari',
  name: { ko: '울타리 기둥' },
  rig: 'ultari',
  r: 9,
  solid: true,
});
