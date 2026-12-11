import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 호객꾼. 옆걸음으로 거리를 재다가 운다. 울음닭보다 빨리 찬다(4.6초).
 * 우는 사이사이 옆으로 빠지니 앞질러 쏴야 한다. 이경의 울음 끊기 길목에 선다.
 */
export default defineEnemy({
  id: 'hogaekkun',
  name: { ko: '호객꾼' },
  blurb: { ko: '목청이 좋다. 손님은 안 오고 새벽이 온다.' },
  lore: [{ ko: '한자리에 서서 부르는 법이 없다.' }, { ko: '쫓아가면 옆걸음으로 빠진다.' }],
  tier: 'grunt',
  look: {
    body: 'rooster',
    size: 34,
    palette: { body: P.henRust, tail: P.henBlack },
    comb: 'rose',
    wattle: true,
    tail: 'fan',
    eye: 'angry',
    beak: 'long',
    pattern: 'solid',
    extras: [
      { kind: 'scarf', color: P.persimmon },
      { kind: 'sack', amount: 0.5 },
    ],
    aura: { kind: 'dawn', color: P.dawn },
    gait: 0.7,
  },
  hp: 40,
  speed: 84,
  radius: 14,
  mass: 1,
  touch: 6,
  xp: 3,
  move: { kind: 'keepRange', min: 320, max: 480, strafe: true },
  attacks: [
    // 화면 밖에서 울기 시작하지 않게 620 안에서만 운다
    { kind: 'crow', cooldown: 8, warmup: 2, range: [0, 620], windup: 0.5, charge: 4.6, radius: 280, damage: 16, buff: 0.35 },
  ],
});
