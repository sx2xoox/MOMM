import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

const FRONT_TAKE = 0.2;

/**
 * 솥뚜껑닭. 솥뚜껑을 앞에 들고 다가오다가, 바닥에 선을 긋고 들이받는다.
 * 앞에서 맞힌 피해는 다섯에 하나만 들어간다. 돌아 들어가거나 화상·중독으로 푼다.
 */
export default defineEnemy({
  id: 'follow-sotttukkeongdak',
  name: { ko: '솥뚜껑닭' },
  blurb: { ko: '부엌에서 솥뚜껑을 들고 나온 뒤로 놓지 않는다.' },
  lore: [{ ko: '솥은 아직 부엌에 있다. 밥은 식었다.' }],
  tier: 'heavy',
  look: {
    body: 'rooster',
    size: 38,
    palette: { body: P.henGrey, wing: P.henBlack, comb: P.comb },
    comb: 'single',
    eye: 'angry',
    beak: 'short',
    extras: [{ kind: 'lidShield', color: P.henBlack }],
    gait: 0.3,
  },
  hp: 90,
  speed: 55,
  radius: 18,
  mass: 2.5,
  // 몸 피해를 주면 돌진 중에 몸이 먼저 닿아 무적이 걸리고, 돌진 피해(16)는 들어가지 않는다
  touch: 0,
  xp: 7,
  move: { kind: 'chase' },
  attacks: [{ kind: 'charge', cooldown: 4, warmup: 1, windup: 0.8, speed: 520, dist: 360, damage: 16, recover: 0.9 }],
  guard(e, damage, by) {
    if (by === null) return damage;
    // 솥뚜껑은 바라보는 쪽에 있다. 손님 기기에서도 도니 자리와 facing 만 읽는다
    const front = Math.sign(by.x - e.x) === e.facing;
    return front ? damage * FRONT_TAKE : damage;
  },
});
