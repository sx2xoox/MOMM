import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 알지기. 멀찍이 물러서서 등 뒤에 알을 하나씩 낳는다(여덟까지). 알은 2.4초 뒤 날달걀로 깨어난다.
 * 알은 깨어나기 전에 쳐서 깰 수 있다. 낳은 날달걀은 무리가 없다. 날달걀이 깨진 자리마다 노른자가 남아,
 * 오래 둘수록 알지기 둘레가 발 디딜 곳 없는 바닥이 된다. 줄이려면 알지기를 잡는 수밖에 없다.
 * 경의 표에서 대장으로만 나온다: 뼈닭 무리의 대장이면 멀리 있는 알지기를 쫓아가 잡아야 뼈가 눕는다.
 */
export default defineEnemy({
  id: 'aljigi',
  name: { ko: '알지기' },
  blurb: { ko: '알을 낳는다. 알에서는 또 알이 나온다.' },
  lore: [{ ko: '닭이 먼저인지 알이 먼저인지 묻지 않는다.' }, { ko: '물을 틈 없이 낳는다.' }],
  tier: 'heavy',
  look: {
    body: 'fat',
    size: 44,
    palette: { body: P.henGrey, mark: P.ashDark },
    comb: 'rose',
    wattle: true,
    tail: 'stub',
    eye: 'closed',
    beak: 'short',
    pattern: 'laced',
    extras: [{ kind: 'eggBelt', amount: 0.8 }],
    gait: 0.1,
  },
  hp: 100,
  speed: 40,
  radius: 21,
  mass: 2.8,
  touch: 10,
  xp: 7,
  move: { kind: 'keepRange', min: 260, max: 420 },
  // 낳기: 낳은 알과 깬 날달걀을 합쳐 여덟까지
  attacks: [{ kind: 'lay', enemy: 'naldalgyal', hatch: 2.4, max: 8, cooldown: 3.6, warmup: 1.5, windup: 0.5, recover: 0.4 }],
});
