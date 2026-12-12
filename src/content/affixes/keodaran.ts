import { defineAffix } from '@/sim/registry';

/**
 * 커다란. 몸도 치는 것도 커지고 조금 굼떠진다. 곱만 있다.
 * 반지름은 엔진이 크기를 따라 키운다. 느려지는 대신 판정이 커지니 좁은 길에서 고약하다.
 */
export default defineAffix({
  id: 'keodaran',
  name: { ko: '커다란' },
  desc: { ko: '몸이 크다. 치는 것도 크다.' },
  hpMul: 1.5,
  speedMul: 0.9,
  damageMul: 1.3,
  scaleMul: 1.3,
  minDepth: 2,
});
