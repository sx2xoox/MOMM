import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/** 씨암탉. 거리를 두고 맴돌며 알을 낳는다. 알은 조금 뒤 병아리로 깬다. */
export default defineEnemy({
  id: 'follow-ssiamtak',
  name: { ko: '씨암탉' },
  blurb: { ko: '낳은 알을 세지 않는다. 세어 본 사람도 없다.' },
  tier: 'grunt',
  look: {
    body: 'fat',
    size: 30,
    palette: { body: P.henCream, wing: P.henBrown, mark: P.henWhite },
    comb: 'rose',
    eye: 'sleepy',
    beak: 'short',
    pattern: 'laced',
    extras: [{ kind: 'eggBelt', color: P.henWhite }],
    gait: 0.2,
  },
  hp: 42,
  speed: 50,
  radius: 16,
  touch: 0,
  xp: 3,
  move: { kind: 'keepRange', min: 240, max: 380 },
  attacks: [{ kind: 'lay', cooldown: 3, warmup: 0.5, windup: 0.5, enemy: 'follow-byeongari', hatch: 2.5, max: 3 }],
});
