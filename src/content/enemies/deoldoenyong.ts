import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Zone } from '@/sim/types';

/** 제가 뿜고 있는 불(부채꼴 장판). 없으면 null */
function breath(e: Enemy, ctx: EnemyCtx): Zone | null {
  const zones = ctx.world.zones;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (!z.dead && z.team === 1 && z.ownerId === e.id && z.shape.kind === 'cone') return z;
  }
  return null;
}

/**
 * 덜된용. 갈지자로 다가와 서서 부채꼴로 불을 뿜는다.
 * 각도는 전조가 시작될 때 굳는다. 장판의 전조 0.8초와 불 1.4초 동안 그 자리에 서 있으니, 옆이나 뒤로 돌면 등을 내준다.
 */
export default defineEnemy({
  id: 'deoldoenyong',
  name: { ko: '덜된용' },
  blurb: { ko: '여의주 대신 모이를 물었다. 불은 뿜는다.' },
  lore: [{ ko: '계룡이 되려다 만 것이다.' }, { ko: '왜 못 됐느냐고 물으면 불부터 뿜는다.' }],
  tier: 'heavy',
  look: {
    body: 'serpent',
    size: 48,
    palette: { body: P.henRust, mark: P.henBlack },
    comb: 'spike',
    wattle: true,
    tail: 'long',
    eye: 'angry',
    beak: 'hook',
    pattern: 'barred',
    extras: [{ kind: 'horn', amount: 0.5 }],
    gait: 0.5,
  },
  hp: 115,
  speed: 58,
  radius: 20,
  mass: 2.8,
  touch: 12,
  xp: 7,
  move: { kind: 'zigzag', period: 1.6, width: 70 },
  attacks: [
    {
      kind: 'zone',
      at: 'self',
      cooldown: 5,
      warmup: 2,
      range: [0, 320],
      windup: 0.5,
      // 장판의 전조 0.8초 + 불 1.4초 동안 서서 뿜는다
      recover: 2.2,
      zone: {
        shape: { kind: 'cone', r: 300, arc: 0.9 },
        visual: 'fire',
        element: 'fire',
        delay: 0.8,
        duration: 1.4,
        tick: 0.35,
        damage: 6,
        status: [{ id: 'burn', power: 3, duration: 3 }],
        follow: true,
      },
    },
  ],
  resist: { fire: 0.4, frost: 1.3 },
  onTick(e, ctx) {
    // 서서 뿜는 동안의 몸짓: 불이 붙기 전에는 숨을 들이켜고(전조), 붙으면 뿜는다.
    // 장판의 시계는 이 틱에 닭보다 나중에 간다: 이번 틱에 붙을 불이면 벌써 뿜는다
    const z = breath(e, ctx);
    if (z !== null) ctx.setAnim(e, z.age + ctx.dt < z.delay ? 'windup' : 'attack');
    // 불의 각도는 굳어 있다: 등 뒤로 돈 밤손님을 몸이 따라 돌지 않고 불 쪽을 본다
    if (z !== null) ctx.lockFacing(e, 2 * ctx.dt, Math.cos(z.angle) >= 0 ? 1 : -1);
  },
});
