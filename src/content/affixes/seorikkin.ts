import { P } from '@/render/palette';
import { defineAffix } from '@/sim/registry';

/** 몸에 두른 서리: 반지름 110 안의 밤손님이 25% 느려진다. 피해는 없다 */
const FROST = Object.freeze({ radius: 110, delay: 0.45, slow: 0.25 });
/** 닭이 쓰러질 때까지 (follow 장판은 주인과 함께 사라진다) */
const FOREVER = 9999;

/**
 * 서리 낀. 가까이 가면 발이 느려진다: 붙는 순간 닭을 따라다니는 서리 장판 하나를 두른다.
 * 닭이 쓰러지면 같이 사라진다. 멀리서 쏘는 밤손님은 걸리지 않는다.
 * 장판 색은 정하지 않는다: 그림이 닭의 서리를 더운 색으로 칠한다(흰색은 밤 화면에서 찬 색으로 읽힌다).
 */
export default defineAffix({
  id: 'seorikkin',
  name: { ko: '서리 낀' },
  desc: { ko: '가까이 가면 발이 느려진다.' },
  aura: { kind: 'frost', color: P.white },
  minDepth: 18,
  onSpawn(e, ctx) {
    ctx.zone(e, {
      x: e.x,
      y: e.y,
      shape: { kind: 'circle', r: FROST.radius },
      visual: 'frost',
      delay: FROST.delay,
      duration: FOREVER,
      damage: 0,
      slow: FROST.slow,
      follow: true,
    });
  },
});
