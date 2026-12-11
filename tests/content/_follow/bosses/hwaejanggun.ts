import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import type { BossCtx, Script } from '@/sim/types';

/**
 * 홰장군. 닭장 횃대 맨 윗자리를 지키는 장닭.
 *  1단계: 불씨를 부채꼴로 뿌리고, 멀어지면 들이받고, 이따금 운다.
 *  2단계(체력 절반): 불러 모으는 말과 함께 목청닭과 병아리를 부른 뒤, 불씨를 돌려 뿌리고, 뛰어내려 찍고, 불씨 벽을 민다.
 */

function* spray(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'windup');
  yield 0.6;
  for (let i = 0; i < 3; i++) {
    ctx.pattern(b, { shape: 'aimed', proj: 'follow-eb.bulssi', count: 5, spread: 0.8, speed: 220, damage: 8 });
    ctx.setAnim(b, 'attack');
    yield 0.4;
  }
  yield 0.3;
}

function* rush(ctx: BossCtx): Script {
  yield* ctx.charge(ctx.aim(ctx.boss), { windup: 0.7, speed: 620, dist: 560, damage: 18 });
  yield 0.6;
}

function* crow(ctx: BossCtx): Script {
  // 끊기면 엔진이 1.4초 비틀거리게 한다
  yield* ctx.crow({ charge: 2.4, damage: 20, radius: 300 });
  yield 0.5;
}

function* rally(ctx: BossCtx): Script {
  ctx.bark({ ko: '횃대에서 내려온 놈이 누구냐.' }, 3);
  ctx.setAnim(ctx.boss, 'crow');
  yield 1;
  ctx.summonFlock([
    { enemy: 'follow-mokcheongdak', count: 1 },
    { enemy: 'follow-byeongari', count: 4 },
  ]);
  yield 0.6;
}

function* swirl(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'windup');
  yield 0.6;
  ctx.setAnim(b, 'attack');
  yield* ctx.patternAndWait({ shape: 'spiral', proj: 'follow-eb.bulssi', count: 8, repeat: 4, interval: 0.25, rotate: 0.2, speed: 180, damage: 8 });
  yield 0.4;
}

function* drop(ctx: BossCtx): Script {
  const at = ctx.pointNearTarget(0);
  yield* ctx.leap(at.x, at.y, { airtime: 0.8, radius: 120, damage: 20 });
  yield 0.7;
}

function* wall(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'windup');
  yield 0.7;
  ctx.setAnim(b, 'attack');
  ctx.pattern(b, { shape: 'wall', proj: 'follow-eb.bulssi', count: 12, gap: 2, spread: 1.4, angle: ctx.aim(b), speed: 160, damage: 10 });
  yield 0.8;
}

export default defineBoss({
  id: 'follow-hwaejanggun',
  name: { ko: '홰장군' },
  title: { ko: '횃대 맨 윗자리' },
  act: 1,
  look: {
    body: 'rooster',
    size: 130,
    palette: { body: P.henRust, wing: P.henBrown, tail: P.henBlack, comb: P.comb },
    comb: 'crown',
    wattle: true,
    tail: 'sickle',
    eye: 'angry',
    beak: 'hook',
    extras: [{ kind: 'spurs', color: P.bone }],
    gait: 0.4,
  },
  hp: 2600,
  speed: 80,
  radius: 44,
  touch: 12,
  bar: { paper: P.paperAged, ink: P.vermilion, seal: '홰', edge: 'ember' },
  phases: [
    {
      until: 0.5,
      patterns: [
        { id: 'spray', weight: 3, run: spray },
        { id: 'rush', weight: 2, cooldown: 4, range: [200, 1000], run: rush },
        { id: 'crow', weight: 1, cooldown: 10, run: crow },
      ],
      rest: [1, 1.5],
      move: { kind: 'keepRange', min: 220, max: 360, strafe: true },
    },
    {
      until: 0,
      enter: rally,
      patterns: [
        { id: 'swirl', weight: 2, run: swirl },
        { id: 'drop', weight: 2, cooldown: 5, run: drop },
        { id: 'wall', weight: 1, cooldown: 4, run: wall },
      ],
      rest: [0.8, 1.2],
      move: { kind: 'chase' },
      speedMul: 1.15,
    },
  ],
  intro: [{ ko: '횃대 맨 위에서 장닭이 내려다본다.' }, { ko: '자리를 비킬 생각이 없다.' }],
  outro: { ko: '횃대 맨 윗자리가 비었다.' },
  blurb: { ko: '횃대 맨 윗자리에서 내려온 적이 없다.' },
  lore: [{ ko: '밤마다 횃대를 세 번 쓸었다. 깃털 한 닢 남기지 않았다.' }],
  theme: 0,
});
