import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/** 목청닭. 멀찍이 서서 운다. 다 울면 거짓 새벽이 퍼진다. 울 때 잡으면 끊긴다. */
export default defineEnemy({
  id: 'follow-mokcheongdak',
  name: { ko: '목청닭' },
  blurb: { ko: '목청 하나로 버틴다. 나머지는 볼 것이 없다.' },
  tier: 'grunt',
  look: {
    body: 'tall',
    size: 34,
    palette: { body: P.henWhite, wing: P.henGrey, comb: P.comb },
    comb: 'crown',
    wattle: true,
    eye: 'crazed',
    beak: 'long',
    gait: 0.5,
  },
  hp: 30,
  speed: 60,
  radius: 14,
  touch: 0,
  xp: 3,
  move: { kind: 'keepRange', min: 220, max: 320 },
  attacks: [{ kind: 'crow', cooldown: 6, warmup: 0.5, windup: 0.4, charge: 3, radius: 220, damage: 10 }],
});
