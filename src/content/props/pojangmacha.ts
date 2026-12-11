import { defineProp } from '@/sim/registry';

/**
 * 포장마차. 부서지지 않는다. 싸움터에서 가장 큰 가림으로, 길과 탄을 통째로 막는다.
 * 처마의 등이 이경 골목을 밝힌다(빛은 renderer 의 PROP_LIGHT).
 */
export default defineProp({
  id: 'pojangmacha',
  name: { ko: '포장마차' },
  rig: 'pojangmacha',
  rect: { w: 150, h: 84 },
  solid: true,
});
