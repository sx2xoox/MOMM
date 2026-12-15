import { defineProp } from '@/sim/registry';

/**
 * 등롱. 부서지지 않는다. 가는 장대라 걸음은 거의 막지 않고 탄만 이따금 막는다. 싸움터의 눈금 노릇을 한다.
 * 불빛은 renderer 의 PROP_LIGHT 가 맡는다.
 */
export default defineProp({
  id: 'deungrong',
  name: { ko: '등롱' },
  rig: 'deungrong',
  r: 8,
  solid: true,
});
