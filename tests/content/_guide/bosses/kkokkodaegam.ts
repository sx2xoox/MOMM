import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import type { BossCtx, Script } from '@/sim/types';

/**
 * 꼬꼬대감. 장터의 우두머리, 갓 쓴 늙은 장닭.
 *  1단계: 감씨를 좌우로 휘게 뿌리고, 멀어지면 달려든다.
 *  2단계(체력 절반): 방아닭을 부르고, 뛰어올라 내려찍는다.
 * 무늬는 제너레이터다. yield 한 숫자만큼(초) 기다린다. 전조는 BossCtx 의 charge · leap 가 알아서 깐다.
 */

function* seeds(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'windup');
  yield 0.5;
  for (let i = 0; i < 3; i++) {
    // args[0] 이 휘는 세기: 부호를 바꿔 좌우 번갈아 휜다
    ctx.pattern(b, { shape: 'aimed', proj: 'guide-eb.gamssi', count: 5, spread: 0.9, speed: 210, damage: 8, args: [i % 2 === 0 ? 0.9 : -0.9] });
    ctx.setAnim(b, 'attack');
    yield 0.45;
  }
  yield 0.3;
}

function* rush(ctx: BossCtx): Script {
  // width 는 몸 지름(84) + speed / 30 이상으로 준다. 좁으면 몸(touch 12)이 한 틱 먼저 닿고, 그 뒤의 무적에 돌진(16)이 묻힌다
  yield* ctx.charge(ctx.aim(ctx.boss), { windup: 0.7, speed: 600, dist: 520, damage: 16, width: 104 });
  yield 0.6;
}

function* scold(ctx: BossCtx): Script {
  ctx.bark({ ko: '어허, 예가 어디라고.' }, 2.5);
  ctx.setAnim(ctx.boss, 'crow');
  yield 0.8;
  ctx.summonFlock([{ enemy: 'guide-bangadak', count: 3 }]);
  yield 0.5;
}

function* stomp(ctx: BossCtx): Script {
  const at = ctx.pointNearTarget(0);
  yield* ctx.leap(at.x, at.y, { airtime: 0.8, radius: 110, damage: 18 });
  yield 0.7;
}

export default defineBoss({
  id: 'guide-kkokkodaegam',
  name: { ko: '꼬꼬대감' },
  title: { ko: '장터의 어르신' },
  act: 2,
  look: {
    body: 'rooster',
    size: 120,
    palette: { body: P.henWhite, wing: P.henGrey, tail: P.henBlack, comb: P.comb },
    comb: 'droop',
    wattle: true,
    tail: 'long',
    eye: 'sleepy',
    beak: 'hook',
    extras: [{ kind: 'gat', color: P.henBlack }],
    gait: 0.3,
  },
  hp: 2200,
  speed: 70,
  radius: 42,
  touch: 12,
  bar: { paper: P.paperAged, ink: P.cinnabar, seal: '令', edge: 'ink' },
  phases: [
    {
      until: 0.5,
      patterns: [
        { id: 'seeds', weight: 3, run: seeds },
        { id: 'rush', weight: 2, cooldown: 4, range: [200, 900], run: rush },
      ],
      rest: [1, 1.6],
      move: { kind: 'keepRange', min: 200, max: 340, strafe: true },
    },
    {
      until: 0,
      enter: scold,
      patterns: [
        { id: 'seeds', weight: 2, run: seeds },
        { id: 'stomp', weight: 2, cooldown: 5, run: stomp },
      ],
      rest: [0.8, 1.3],
      move: { kind: 'chase' },
      speedMul: 1.1,
    },
  ],
  intro: [{ ko: '장터 끝에 갓 쓴 장닭이 앉아 있다.' }, { ko: '자리를 내줄 생각이 없다.' }],
  outro: { ko: '갓이 바닥에 굴렀다.' },
  blurb: { ko: '장터에서 자릿세를 받던 늙은 장닭이다.' },
  lore: [{ ko: '자릿세는 낟알로 받았다. 셈은 늘 틀렸다.' }],
  theme: 1,
});
