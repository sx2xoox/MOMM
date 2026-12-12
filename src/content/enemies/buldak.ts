import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 불닭. 달려와 터진다. 전조는 windup + fuse = 0.95초, 반지름 84 의 원이다.
 * 터지기 전에 쏘아 잡으면 아무 일도 없다. 불에는 질기고 얼음에는 약하다.
 */
export default defineEnemy({
  id: 'buldak',
  name: { ko: '불닭' },
  blurb: { ko: '맵다. 얼마나 매운지는 터져 봐야 안다.' },
  lore: [{ ko: '달려오는 동안에도 계속 타고 있다.' }, { ko: '찬 것을 끼얹으면 금방 풀이 죽는다.' }],
  tier: 'fodder',
  look: {
    body: 'hen',
    size: 24,
    palette: { body: P.henRust, mark: P.henBlack },
    comb: 'flame',
    tail: 'flame',
    eye: 'crazed',
    beak: 'short',
    pattern: 'charred',
    aura: { kind: 'flame', color: P.vermilion },
    gait: 1,
  },
  hp: 16,
  speed: 118,
  radius: 11,
  mass: 0.7,
  touch: 0,
  xp: 1,
  move: { kind: 'chase' },
  noLeader: true,
  resist: { fire: 0.5, frost: 1.5 },
  attacks: [
    {
      kind: 'burst',
      cooldown: 1,
      range: [0, 70],
      windup: 0.35,
      fuse: 0.6,
      radius: 84,
      damage: 18,
      status: [{ id: 'burn', power: 4, duration: 3 }],
    },
  ],
});
