import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 선소리. 오경의 대장감. 거리를 재며 맴돌다 빨리 운다(3.6초).
 * 울음이 가장 빨리 차는 닭이 대장 표식을 달고 있어 두 규칙이 한 표적에 겹친다:
 * 잡으면 울음이 끊기고, 무리가 굳고, 뒷소리가 받아 울 소리가 없어진다.
 */
export default defineEnemy({
  id: 'seonsori',
  name: { ko: '선소리' },
  blurb: { ko: '먼저 메긴다. 받을 닭은 얼마든지 있다.' },
  lore: [{ ko: '부상에서는 울음도 메기고 받는다.' }, { ko: '메기는 닭을 먼저 잡으면 받을 소리도 없다.' }],
  tier: 'grunt',
  look: {
    body: 'rooster',
    size: 38,
    palette: { body: P.henCream, tail: P.persimmon, eye: P.dawn },
    comb: 'crown',
    wattle: true,
    tail: 'flame',
    eye: 'glow',
    beak: 'long',
    pattern: 'solid',
    extras: [{ kind: 'sack', amount: 0.6 }],
    aura: { kind: 'dawn', color: P.dawn },
    gait: 0.6,
  },
  hp: 44,
  speed: 76,
  radius: 15,
  mass: 1.2,
  touch: 8,
  xp: 3,
  move: { kind: 'keepRange', min: 300, max: 440, strafe: true },
  attacks: [
    // 메기기: 화면 밖에서 울기 시작하지 않게 620 안에서만
    { kind: 'crow', cooldown: 6.5, warmup: 1.8, range: [0, 620], windup: 0.5, charge: 3.6, radius: 340, damage: 18, buff: 0.4 },
  ],
});
