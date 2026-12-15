import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/** 장닭. 멀리서 달려든다. 돌진 뒤 0.7초 굳는 동안이 되받아칠 틈이다. */
export default defineEnemy({
  id: 'jangdak',
  name: { ko: '장닭' },
  blurb: { ko: '가슴부터 내민다. 그다음에 달려온다.' },
  lore: [{ ko: '달리기 전에 꼭 발로 땅을 긁는다.' }, { ko: '그 버릇 덕에 살아남은 밤손님이 많다.' }],
  tier: 'grunt',
  look: {
    body: 'rooster',
    size: 38,
    palette: { body: P.henRust, wing: P.henBlack, tail: P.henBlack, mark: P.henBlack },
    comb: 'single',
    wattle: true,
    tail: 'sickle',
    eye: 'angry',
    beak: 'hook',
    pattern: 'laced',
    extras: [{ kind: 'spurs', amount: 0.5 }],
    gait: 0.6,
  },
  hp: 44,
  speed: 72,
  radius: 16,
  mass: 1.6,
  touch: 10,
  xp: 3,
  move: { kind: 'chase' },
  attacks: [
    { kind: 'charge', cooldown: 4.2, warmup: 1.5, range: [150, 420], windup: 0.5, speed: 520, dist: 380, damage: 14, recover: 0.7 },
  ],
});
