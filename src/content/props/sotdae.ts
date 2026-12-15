import { defineProp } from '@/sim/registry';

/** 솟대. 부서지지 않는다. 가늘어서 걸음은 거의 막지 않고 탄만 이따금 막는다. 싸움터의 눈금 노릇을 한다. */
export default defineProp({
  id: 'sotdae',
  name: { ko: '솟대' },
  rig: 'sotdae',
  r: 7,
  solid: true,
});
