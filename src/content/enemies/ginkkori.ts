import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 긴꼬리. 멀찍이 서서 살깃 셋을 부채로 쏜다. 깃은 60쯤 나가 멈추고 0.4초 떠 있다가 560 으로 곧게 온다.
 * 떠 있는 동안 비켜서면 된다. 안개 속에서 흰 깃이 멈춰 있는 것이 보인다.
 */
export default defineEnemy({
  id: 'ginkkori',
  name: { ko: '긴꼬리' },
  blurb: { ko: '깃을 쏜다. 깃은 한 번 멈췄다가 온다.' },
  lore: [{ ko: '꼬리가 석 자가 넘는다. 밟으면 화낸다.' }, { ko: '쏘는 깃은 꼬리에서 뽑지 않는다. 아끼는 것이다.' }],
  tier: 'grunt',
  look: {
    body: 'rooster',
    size: 36,
    palette: { body: P.henWhite, tail: P.henWhite, mark: P.henGrey },
    comb: 'single',
    wattle: true,
    tail: 'long',
    eye: 'dot',
    beak: 'long',
    pattern: 'laced',
    gait: 0.6,
  },
  hp: 28,
  speed: 68,
  radius: 13,
  mass: 1,
  touch: 6,
  xp: 3,
  move: { kind: 'keepRange', min: 300, max: 440 },
  attacks: [
    {
      kind: 'shoot',
      cooldown: 3.4,
      warmup: 1.2,
      range: [220, 480],
      windup: 0.6,
      recover: 0.4,
      pattern: { shape: 'aimed', proj: 'eb.quill', count: 3, spread: 0.5, speed: 320, damage: 9, life: 2.2 },
    },
  ],
});
