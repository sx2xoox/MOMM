import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 백봉. 표적이 선 자리에 솜털 안개를 깐다(0.8초 전조 뒤 6초). 피해는 거의 없고 발이 굼떠진다.
 * 그 안에서 살깃과 헛기침을 맞게 되는 것이 문제다.
 */
export default defineEnemy({
  id: 'baekbong',
  name: { ko: '백봉' },
  blurb: { ko: '털이 날린다. 일부러 날리는 것이다.' },
  lore: [{ ko: '솜털이 눈처럼 내려앉는다.' }, { ko: '그 안에서는 걸음이 굼떠진다. 보기에만 곱다.' }],
  tier: 'grunt',
  look: {
    body: 'fat',
    size: 34,
    palette: { body: P.white, comb: P.cinnabar },
    comb: 'rose',
    tail: 'fan',
    eye: 'sleepy',
    beak: 'short',
    pattern: 'solid',
    aura: { kind: 'glow', color: P.white },
    gait: 0.2,
  },
  hp: 40,
  speed: 54,
  radius: 15,
  mass: 1.2,
  touch: 6,
  xp: 3,
  move: { kind: 'keepRange', min: 240, max: 380 },
  attacks: [
    {
      kind: 'zone',
      at: 'target',
      cooldown: 5.5,
      warmup: 1.5,
      range: [0, 480],
      windup: 0.6,
      recover: 0.4,
      zone: { shape: { kind: 'circle', r: 120 }, visual: 'frost', color: P.henCream, delay: 0.8, duration: 6, tick: 0.5, damage: 2, slow: 0.35 },
    },
  ],
});
