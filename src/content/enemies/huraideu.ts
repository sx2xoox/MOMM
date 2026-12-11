import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 후라이드. 튀김옷이 두꺼워 웬만한 피해를 덜 받는다(얼음에는 약하다).
 * 가까이 오면 몸 둘레에 기름을 턴다: 3초 남는 미끄러운 자리라 발이 느려진 채 박치기를 받는다.
 */
export default defineEnemy({
  id: 'huraideu',
  name: { ko: '후라이드' },
  blurb: { ko: '튀김옷이 두껍다. 웬만한 건 옷에서 끝난다.' },
  lore: [{ ko: '기름에서 막 나와 아직 뜨겁다.' }, { ko: '식으면 눅눅해진다. 본인도 그걸 싫어한다.' }],
  tier: 'heavy',
  look: {
    body: 'fat',
    size: 42,
    palette: { body: P.batter, mark: P.paperAged },
    comb: 'none',
    tail: 'stub',
    eye: 'hollow',
    beak: 'short',
    pattern: 'batter',
    gait: 0.2,
  },
  hp: 105,
  speed: 50,
  radius: 20,
  mass: 2.6,
  touch: 12,
  xp: 7,
  move: { kind: 'chase' },
  resist: { phys: 0.7, fire: 0.6, frost: 1.3 },
  attacks: [
    {
      kind: 'zone',
      at: 'self',
      cooldown: 5.5,
      range: [0, 120],
      windup: 0.5,
      recover: 0.6,
      zone: {
        shape: { kind: 'circle', r: 96 },
        visual: 'web',
        color: P.glaze,
        delay: 0.6,
        duration: 3,
        tick: 0.5,
        damage: 2,
        slow: 0.4,
      },
    },
  ],
});
