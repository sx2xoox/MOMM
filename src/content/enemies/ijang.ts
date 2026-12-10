import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx, Script } from '@/sim/types';

/** 휘는 씨앗을 좌우로 갈라 뿌린다. 가운데가 비어 있어 가만히 서 있으면 맞지 않는다 */
function* sow(e: Enemy, ctx: EnemyCtx): Script {
  for (let wave = 0; wave < 3; wave++) {
    const aim = ctx.aim(e);
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const fan = 0.5 + 0.22 * Math.floor(i / 2);
      ctx.shoot(e, { proj: 'eb.seed', angle: aim + side * fan, speed: 190, damage: 7, life: 3.2, args: [-side * 0.55] });
    }
    yield 0.45;
  }
}

/** 이장. 초경의 사냥감. 모이알 부채와 휘는 씨앗을 번갈아 쓰고, 틈틈이 병아리를 부른다. */
export default defineEnemy({
  id: 'ijang',
  name: { ko: '이장' },
  blurb: { ko: '마을 닭은 다 이 닭 말을 듣는다. 듣는 척은 한다.' },
  lore: [{ ko: '갓은 어디서 났는지 아무도 묻지 않는다.' }, { ko: '물어볼 만큼 가까이 간 닭이 없다.' }],
  tier: 'elite',
  look: {
    body: 'rooster',
    size: 54,
    palette: { body: P.henBlack, wing: P.henGrey, tail: P.henRust, mark: P.henGrey },
    comb: 'rose',
    wattle: true,
    tail: 'sickle',
    eye: 'angry',
    beak: 'hook',
    pattern: 'laced',
    extras: [{ kind: 'gat', amount: 0.6 }, { kind: 'spurs', amount: 0.6 }],
    gait: 0.3,
  },
  hp: 460,
  speed: 62,
  radius: 22,
  mass: 4,
  touch: 12,
  xp: 40,
  move: { kind: 'keepRange', min: 200, max: 330, strafe: true },
  attacks: [
    {
      kind: 'shoot',
      cooldown: 3.4,
      warmup: 1.4,
      range: [0, 520],
      windup: 0.6,
      recover: 0.4,
      weight: 3,
      pattern: { shape: 'aimed', proj: 'eb.pellet', count: 5, spread: 0.7, speed: 220, damage: 8, repeat: 2, interval: 0.4, rotate: 0.09 },
    },
    { kind: 'script', cooldown: 6.5, warmup: 3, range: [120, 520], windup: 0.7, recover: 0.5, weight: 2, run: sow },
    { kind: 'summon', cooldown: 11, warmup: 5, windup: 0.8, recover: 0.5, enemy: 'byeongari', count: 4, max: 8 },
    { kind: 'charge', cooldown: 7, warmup: 4, range: [0, 150], windup: 0.6, speed: 460, dist: 260, damage: 15, recover: 0.8 },
  ],
});
