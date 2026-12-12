import { defineProp } from '@/sim/registry';

/** 수레. 부서지지 않는다. 마당과 골목에 세워 둔 달구지가 길과 탄을 넓게 막는다. */
export default defineProp({
  id: 'sure',
  name: { ko: '수레' },
  rig: 'sure',
  rect: { w: 96, h: 54 },
  solid: true,
});
