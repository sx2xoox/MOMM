import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 울음닭. 서서 운다. 울음의 기본형이라 쫓기 쉽게 뒷걸음만 친다. 체력이 낮아 몇 발이면 게이지가 깎인다:
 * 우는 닭의 체력은 경마다 CROWER_HP 상한을 넘지 않아(scaling.ts), 그 경의 구성이 몰아 쏘면 울음이 다 차기 전에 잡힌다.
 */
export default defineEnemy({
  id: 'ureumdak',
  name: { ko: '울음닭' },
  blurb: { ko: '목을 빼고 숨을 들이쉰다. 그 전에 잡는다.' },
  lore: [{ ko: '울음이 끝나면 날이 밝는다고 믿는다.' }, { ko: '아직까지는 믿는 대로 되었다.' }],
  tier: 'grunt',
  look: {
    body: 'rooster',
    size: 34,
    palette: { body: P.henWhite, tail: P.henGrey },
    comb: 'crown',
    wattle: true,
    tail: 'fan',
    eye: 'closed',
    beak: 'long',
    pattern: 'solid',
    extras: [{ kind: 'sack', amount: 0.4 }],
    aura: { kind: 'dawn', color: P.dawn },
    gait: 0.4,
  },
  hp: 34,
  speed: 58,
  radius: 14,
  mass: 1,
  touch: 6,
  xp: 3,
  move: { kind: 'keepRange', min: 300, max: 460 },
  // range: 화면 밖에서 울기 시작하지 않게 한다
  attacks: [{ kind: 'crow', cooldown: 9, warmup: 2.5, range: [0, 620], windup: 0.6, charge: 6, radius: 300, damage: 16, buff: 0.3 }],
});
