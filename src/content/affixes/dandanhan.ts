import { defineAffix } from '@/sim/registry';

/** 단단한. 체력이 늘고 몸집이 조금 커진다. 곱만 있다. */
export default defineAffix({
  id: 'dandanhan',
  name: { ko: '단단한' },
  desc: { ko: '잘 쓰러지지 않는다.' },
  hpMul: 1.7,
  scaleMul: 1.05,
});
