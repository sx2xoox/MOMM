import { defineProp } from '@/sim/registry';

/**
 * 화로. 부서지지 않고 피해도 없다. 이경·오경의 빛 구실만 한다(빛은 renderer 의 PROP_LIGHT).
 * 불 장판과 헷갈리지 않게 바닥에는 아무것도 깔지 않는다.
 */
export default defineProp({
  id: 'hwaro',
  name: { ko: '화로' },
  rig: 'hwaro',
  r: 18,
  solid: true,
});
