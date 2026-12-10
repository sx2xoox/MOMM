import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import type { BossCtx, Script } from '@/sim/types';
import { EGG_BLAST } from '../projectiles/eb-egg';

/**
 * 새벽잡이 — 초경의 우두머리. 마당의 장닭.
 *  1단계: 깃 부채, 모이알 고리, 돌진. 무늬 하나하나를 따로 읽게 한다.
 *  2단계(체력 절반): 병아리 떼를 부르고 운다. 울음은 가장 위험한 순간이자 가장 큰 틈이다 —
 *  모으는 동안 체력의 5%를 깎으면 끊기고, 끊기면 한동안 비틀거린다.
 */

function* fans(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'windup');
  yield 0.55;
  yield* ctx.patternAndWait({ shape: 'aimed', proj: 'eb.feather', count: 5, spread: 0.72, speed: 250, damage: 9, repeat: 3, interval: 0.42 });
  yield 0.3;
}

function* rings(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'windup');
  ctx.fx('ring', b.x, b.y, { s: 90, c: P.dawn });
  yield 0.6;
  // 두 번째 고리는 반 칸 돌려서, 첫 고리의 빈틈에 서 있던 밤손님을 움직이게 한다
  yield* ctx.patternAndWait({ shape: 'spiral', proj: 'eb.pellet', count: 14, speed: 165, damage: 8, repeat: 2, interval: 0.7, rotate: Math.PI / 14 });
  yield 0.4;
}

function* rush(ctx: BossCtx): Script {
  yield* ctx.charge(ctx.aim(ctx.boss), { windup: 0.75, speed: 640, dist: 560, damage: 16 });
  yield 0.6;
}

function* enrage(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.bark({ ko: '날이 새려면 멀었다고? 두고 봐라.' }, 3);
  ctx.setAnim(b, 'crow');
  ctx.fx('shake', b.x, b.y, { s: 0.5 });
  ctx.fx('feathers', b.x, b.y, { n: 14 });
  yield 1;
  ctx.summonFlock([
    { enemy: 'amtak', count: 1 },
    { enemy: 'byeongari', count: 6 },
  ]);
  yield 0.6;
}

function* crow(ctx: BossCtx): Script {
  ctx.bark({ ko: '해는 내가 부른다.' }, 3);
  const done = yield* ctx.crow({ charge: 5.5, damage: 24, radius: 560, cut: 0.05 });
  if (!done) ctx.bark({ ko: '목이 잠겼다.' }, 2);
  yield 0.4;
}

function* twinRush(ctx: BossCtx): Script {
  const b = ctx.boss;
  yield* ctx.charge(ctx.aim(b), { windup: 0.7, speed: 680, dist: 520, damage: 16 });
  yield 0.25;
  yield* ctx.charge(ctx.aim(b), { windup: 0.5, speed: 680, dist: 520, damage: 16 });
  yield 0.8;
}

function* eggs(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'windup');
  yield 0.5;
  for (let i = 0; i < 4; i++) {
    const t = ctx.target(b);
    if (t === null) break;
    // 첫 알은 발밑에, 나머지는 달아날 자리에
    const a = ctx.rng.angle();
    const d = i === 0 ? 0 : ctx.rng.range(50, 130);
    const tx = t.x + Math.cos(a) * d;
    const ty = t.y + Math.sin(a) * d;
    ctx.zone(null, { x: tx, y: ty, shape: { kind: 'circle', r: EGG_BLAST }, visual: 'telegraph', delay: 0.9, duration: 0, damage: 0 });
    ctx.shoot(b, { proj: 'eb.egg', angle: Math.atan2(ty - b.y, tx - b.x), speed: 0, damage: 12, tx, ty });
    ctx.setAnim(b, 'attack');
    yield 0.28;
  }
  yield 0.5;
}

function* storm(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'windup');
  yield 0.5;
  ctx.pattern(b, { shape: 'spiral', proj: 'eb.pellet', count: 12, speed: 150, damage: 8, repeat: 3, interval: 0.55, rotate: Math.PI / 12 });
  yield* ctx.patternAndWait({ shape: 'aimed', proj: 'eb.feather', count: 3, spread: 0.4, speed: 270, damage: 9, repeat: 4, interval: 0.4 });
  yield 0.4;
}

function* callFlock(ctx: BossCtx): Script {
  const b = ctx.boss;
  // 마당이 이미 붐비면 부르지 않는다
  if (ctx.world.enemies.length > 12) return;
  ctx.setAnim(b, 'crow');
  ctx.fx('feathers', b.x, b.y, { n: 8 });
  yield 0.7;
  ctx.summonFlock([
    { enemy: 'amtak', count: 1 },
    { enemy: 'byeongari', count: 5 },
  ]);
  yield 0.4;
}

export default defineBoss({
  id: 'saebyeokjabi',
  name: { ko: '새벽잡이' },
  title: { ko: '초경의 문지기' },
  act: 1,
  look: {
    body: 'rooster',
    size: 132,
    palette: { body: P.henRust, wing: P.henBlack, tail: P.henBlack, mark: P.henBlack, comb: P.comb },
    comb: 'crown',
    wattle: true,
    tail: 'sickle',
    eye: 'angry',
    beak: 'hook',
    pattern: 'laced',
    extras: [{ kind: 'spurs', amount: 0.8 }],
    aura: { kind: 'dawn', color: P.dawn },
    gait: 0.5,
  },
  hp: 2600,
  speed: 84,
  radius: 44,
  touch: 14,
  bar: { paper: P.paperAged, ink: P.cinnabar, seal: '曉', edge: 'ember' },
  phases: [
    {
      until: 0.5,
      patterns: [
        { id: 'fans', weight: 3, run: fans },
        { id: 'rings', weight: 2, cooldown: 4, run: rings },
        { id: 'rush', weight: 2, cooldown: 3, range: [160, 800], run: rush },
      ],
      rest: [0.9, 1.5],
      move: { kind: 'keepRange', min: 180, max: 320, strafe: true },
    },
    {
      until: 0,
      enter: enrage,
      patterns: [
        { id: 'crow', weight: 2, cooldown: 15, run: crow },
        { id: 'twinRush', weight: 2, cooldown: 5, range: [160, 800], run: twinRush },
        { id: 'eggs', weight: 2, cooldown: 6, run: eggs },
        { id: 'storm', weight: 3, cooldown: 4, run: storm },
        { id: 'callFlock', weight: 1, cooldown: 18, run: callFlock },
      ],
      rest: [0.7, 1.2],
      move: { kind: 'keepRange', min: 160, max: 300, strafe: true },
      speedMul: 1.15,
    },
  ],
  intro: [{ ko: '마당 한가운데 장닭이 서 있다.' }, { ko: '비켜 줄 생각은 없어 보인다.' }],
  outro: { ko: '마당이 조용해졌다.' },
  blurb: { ko: '새벽을 제가 불러온다고 믿는 장닭이다.' },
  lore: [{ ko: '울 때마다 날이 밝았으니 틀린 말도 아니다.' }, { ko: '밤손님들은 그 믿음부터 꺾기로 했다.' }],
  theme: 0,
});
