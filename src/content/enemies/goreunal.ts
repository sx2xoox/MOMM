import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';

/**
 * 곯은알. 느리게 굴러와 터진다. 전조는 windup + fuse = 1.1초, 반지름 96 의 원이다.
 * 터져서 쓰러지든 맞아서 쓰러지든 그 자리에 냄새가 4초 남는다(중독). 쏴서 막을 수는 있어도 자리는 내줘야 한다.
 */
export default defineEnemy({
  id: 'goreunal',
  name: { ko: '곯은알' },
  blurb: { ko: '냄새가 먼저 온다. 알은 그다음에 온다.' },
  lore: [{ ko: '품다가 잊어버린 알이다.' }, { ko: '터뜨려도 냄새는 한동안 그 자리에 남는다.' }],
  tier: 'fodder',
  look: {
    body: 'egg',
    size: 22,
    palette: { body: P.ash, mark: P.ashDark },
    comb: 'none',
    tail: 'none',
    eye: 'cross',
    beak: 'none',
    pattern: 'speckled',
    extras: [{ kind: 'crack', amount: 0.6 }],
    aura: { kind: 'poison', color: P.ochre },
    gait: 0.3,
  },
  hp: 14,
  speed: 74,
  radius: 11,
  mass: 0.8,
  touch: 0,
  xp: 1,
  move: { kind: 'chase' },
  noLeader: true,
  resist: { poison: 0.5 },
  attacks: [
    {
      kind: 'burst',
      cooldown: 1,
      range: [0, 80],
      windup: 0.4,
      fuse: 0.7,
      radius: 96,
      damage: 12,
      status: [{ id: 'poison', power: 3, duration: 4 }],
    },
  ],
  onDeath(e, ctx) {
    // 냄새: 어떻게 쓰러지든 남는다
    ctx.zone(e, {
      x: e.x,
      y: e.y,
      shape: { kind: 'circle', r: 90 },
      visual: 'poison',
      color: P.ochre,
      element: 'poison',
      delay: 0.45,
      duration: 4,
      tick: 0.5,
      damage: 2,
      status: [{ id: 'poison', power: 2, duration: 3 }],
    });
  },
});
