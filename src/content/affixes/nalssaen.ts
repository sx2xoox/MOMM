import { P } from '@/render/palette';
import { defineAffix } from '@/sim/registry';

/** 날쌘. 걸음만 빨라진다. 수식어의 기본형. */
export default defineAffix({
  id: 'nalssaen',
  name: { ko: '날쌘' },
  desc: { ko: '걸음이 빠르다.' },
  speedMul: 1.3,
  aura: { kind: 'glow', color: P.persimmon },
});
