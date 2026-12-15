import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 닭대가리. 떠서 맴돌며 침 세 방울을 제멋대로 뱉는다. 맞으면 발이 느려진다.
 * 이경에서는 주로 통닭 · 닭발 무리의 대장으로 나온다. 떨어뜨리는 순간 통닭이 날뛴다.
 */
export default defineEnemy({
  id: 'dakdaegari',
  name: { ko: '닭대가리' },
  blurb: { ko: '침을 뱉는다. 예의는 몸통에 두고 왔다.' },
  lore: [{ ko: '통닭 무리 위에 떠서 이래라저래라 한다.' }, { ko: '몸통들은 귀가 없는데도 말을 듣는다.' }],
  tier: 'grunt',
  look: {
    body: 'head',
    size: 22,
    palette: { body: P.henWhite },
    comb: 'single',
    wattle: true,
    eye: 'crazed',
    beak: 'hook',
    gait: 0.5,
  },
  hp: 24,
  speed: 88,
  radius: 11,
  mass: 0.6,
  touch: 8,
  xp: 3,
  move: { kind: 'orbit', radius: 240 },
  flying: true,
  attacks: [
    {
      kind: 'shoot',
      cooldown: 2.8,
      warmup: 1,
      range: [120, 400],
      windup: 0.45,
      recover: 0.25,
      pattern: {
        shape: 'random',
        proj: 'eb.ink',
        count: 3,
        spread: 0.5,
        speed: 240,
        damage: 7,
        status: [{ id: 'slow', power: 0.3, duration: 1.5 }],
      },
    },
  ],
});
