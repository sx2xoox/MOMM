import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/** 암탉. 곧장 걸어와 짧게 한 번 내지른다. 초경의 대장감. */
export default defineEnemy({
  id: 'amtak',
  name: { ko: '암탉' },
  blurb: { ko: '곧장 걸어와서 쫀다. 다른 생각은 없다.' },
  lore: [{ ko: '마당에서 가장 흔한 닭이다.' }, { ko: '흔하다는 것은 많다는 뜻이기도 하다.' }],
  tier: 'grunt',
  look: {
    body: 'hen',
    size: 28,
    palette: { body: P.henBrown, wing: P.henRust, mark: P.henCream },
    comb: 'single',
    wattle: true,
    tail: 'stub',
    eye: 'dot',
    beak: 'short',
    pattern: 'speckled',
    gait: 0.3,
  },
  hp: 30,
  speed: 78,
  radius: 13,
  mass: 1,
  touch: 8,
  xp: 3,
  move: { kind: 'chase' },
  attacks: [
    // 쪼기: 붙어서 도는 밤손님만 걸린다
    { kind: 'charge', cooldown: 2.6, range: [0, 110], windup: 0.4, speed: 340, dist: 90, damage: 9, recover: 0.4 },
  ],
});
