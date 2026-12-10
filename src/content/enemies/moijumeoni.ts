import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/** 모이주머니. 거리를 재며 모이알 세 발을 뱉는다. */
export default defineEnemy({
  id: 'moijumeoni',
  name: { ko: '모이주머니' },
  blurb: { ko: '멱이 불룩하다. 삼킨 것을 도로 뱉는다.' },
  lore: [{ ko: '모이를 아껴 먹는 줄 알았다.' }, { ko: '아껴 둔 것은 던질 몫이었다.' }],
  tier: 'grunt',
  look: {
    body: 'hen',
    size: 30,
    palette: { body: P.henCream, wing: P.paperAged },
    comb: 'rose',
    tail: 'stub',
    eye: 'sleepy',
    beak: 'short',
    pattern: 'solid',
    extras: [{ kind: 'sack', amount: 0.8 }],
    gait: 0.2,
  },
  hp: 26,
  speed: 64,
  radius: 13,
  mass: 1,
  touch: 6,
  xp: 3,
  move: { kind: 'keepRange', min: 240, max: 360, strafe: true },
  attacks: [
    {
      kind: 'shoot',
      cooldown: 2.8,
      warmup: 1.2,
      range: [160, 460],
      windup: 0.55,
      recover: 0.3,
      pattern: { shape: 'aimed', proj: 'eb.pellet', count: 3, spread: 0.36, speed: 210, damage: 7 },
    },
  ],
});
