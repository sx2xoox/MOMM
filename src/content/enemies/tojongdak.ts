import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 토종닭. 통통 뛰어 다가온다. 날짐승이라 장독 · 수레 · 울타리를 그대로 넘는다.
 * 공격이 따로 없다. 뛰어 내려앉는 몸이 곧 공격이다(몸통 박치기 8).
 */
export default defineEnemy({
  id: 'tojongdak',
  name: { ko: '토종닭' },
  blurb: { ko: '울타리를 넘는다. 넘으라고 친 울타리가 아니다.' },
  lore: [{ ko: '나무 위에서 자던 닭이다.' }, { ko: '수레든 장독이든 앞에 있으면 넘고 본다.' }],
  tier: 'grunt',
  look: {
    body: 'hen',
    size: 26,
    palette: { body: P.henBlack, wing: P.henRust, mark: P.henBrown },
    comb: 'single',
    tail: 'fan',
    eye: 'crazed',
    beak: 'short',
    pattern: 'laced',
    gait: 0.9,
  },
  hp: 24,
  speed: 92,
  radius: 12,
  mass: 0.8,
  touch: 8,
  xp: 3,
  move: { kind: 'hop', interval: 0.9, dist: 150 },
  flying: true,
});
