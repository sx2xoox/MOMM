import { defineProp } from '@/sim/registry';

/** 바위. 부서지지 않는다. 묵직한 돌덩이가 길과 탄을 막아 등 뒤를 숨겨 준다. */
export default defineProp({
  id: 'bawi',
  name: { ko: '바위' },
  rig: 'bawi',
  r: 34,
  solid: true,
});
