import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import type { BossCtx, BossPattern, Script } from '@/sim/types';
import { ahead, beat, daze, first, step, stuck } from '@/content/bosses/_kit';

/**
 * 새벽잡이 (docs/plan/bosses.md 2장) 가운데 돌진 · 날개치기 · 첫울음 · 삼세번 조각. 우두머리 도우미(_kit)의 본보기.
 * 설계서의 졸개(암탉 · 병아리)는 이 시험 세상에 없어서 싸움닭 · 방아닭으로 갈음했다. 깃 뿌리기 · 발톱 찍기 · 암탉 부르기는 뺐다.
 */

/** 표적 쪽으로 돌진한다. 전조 동안 0.3초마다 땅을 긁는다(셋). 벽이나 소품에 박혔으면 true */
function* dash(ctx: BossCtx, windup: number, speed: number, dist: number): Generator<number, boolean, void> {
  const b = ctx.boss;
  const x0 = b.x;
  const y0 = b.y;
  yield* step(ctx.charge(ctx.aim(b), { windup, speed, dist, damage: 16, width: 88 }), (t) => {
    if (t < windup && beat(t, 0.3)) ctx.fx('dust', b.x, b.y, { s: 0.6 });
  });
  return stuck(x0, y0, b, dist);
}

/** 박혔다: 흔들림 + 깃 + 틈 */
function* jammed(ctx: BossCtx, sec: number): Script {
  const b = ctx.boss;
  ctx.fx('shake', b.x, b.y, { s: 0.6 });
  ctx.fx('feathers', b.x, b.y, { n: 6 });
  yield* daze(ctx, sec, { ko: '울타리가 왜 거기 있나.' });
}

function* ttanggeulgi(ctx: BossCtx): Script {
  const late = ctx.phase >= 1;
  if (yield* dash(ctx, 0.9, late ? 660 : 620, 900)) yield* jammed(ctx, late ? 2.0 : 2.2);
  else yield 0.5;
}

function* nalgaechigi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'windup');
  ctx.zone(b, { x: b.x, y: b.y, angle: ctx.aim(b), shape: { kind: 'cone', r: 190, arc: 1.8 }, visual: 'slam', delay: 0.6, duration: 0, damage: 14 });
  yield 0.6;
  ctx.setAnim(b, 'attack');
  yield 0.4;
}

function* cheotureum(ctx: BossCtx): Script {
  ctx.bark({ ko: '해는 내가 부른다.' });
  const done = yield* ctx.crow({ charge: 6.0, damage: 24, radius: 600, cut: 0.045 });
  if (!done) {
    yield* daze(ctx, 1.6, { ko: '목이 잠겼다.' });
    return;
  }
  const minions = ctx.world.enemies.filter((e) => !e.dead && e.boss === null).length;
  if (minions < 8) {
    ctx.summonFlock([
      { enemy: 'verify-ssaumdak', count: 1 },
      { enemy: 'guide-bangadak', count: 5 },
    ]);
  }
  ctx.bark({ ko: '날이 새려면 멀었다고? 두고 봐라.' });
}

function* samsebeon(ctx: BossCtx): Script {
  for (const windup of [0.8, 0.6, 0.5]) {
    if (yield* dash(ctx, windup, 640, 760)) {
      yield* jammed(ctx, 2.0);
      return;
    }
    yield 0.25;
  }
}

/** 단계 1 에 들 때: 볏을 털고 땅을 크게 한 번 긁는다 */
function* rouse(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'hurt');
  yield 0.5;
  ctx.setAnim(b, 'idle');
  ctx.fx('dust', b.x, b.y, { s: 1.4 });
  ctx.fx('shake', b.x, b.y, { s: 0.3 });
  yield 1.0;
}

const TTANG: BossPattern = { id: 'ttanggeulgi', weight: 3, cooldown: 2.5, range: [220, 1100], run: ttanggeulgi };
const NALGAE: BossPattern = { id: 'nalgaechigi', weight: 3, cooldown: 3, range: [0, 230], run: nalgaechigi };
const CROW: BossPattern = { id: 'cheotureum', weight: 1, cooldown: 16, range: [0, 700], run: cheotureum };

export default defineBoss({
  id: 'verify-saebyeokjabi',
  name: { ko: '새벽잡이' },
  title: { ko: '초경의 문지기' },
  act: 1,
  look: {
    body: 'rooster',
    size: 132,
    palette: { body: P.henRust, wing: P.henBlack, tail: P.henBlack, mark: P.henBlack },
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
  bar: { paper: P.paperAged, ink: P.cinnabar, seal: '새', edge: 'ember' },
  phases: [
    {
      until: 0.55,
      patterns: [TTANG, NALGAE],
      rest: [1.1, 1.7],
      move: { kind: 'chase' },
    },
    {
      until: 0,
      enter: rouse,
      // 단계 1 의 첫 무늬는 첫울음. 그 뒤로는 첫울음도 cd 16 의 보통 무늬다
      patterns: ahead((c) => (first(c) ? CROW : null), [TTANG, NALGAE, CROW, { id: 'samsebeon', weight: 3, cooldown: 6, range: [220, 1100], run: samsebeon }]),
      rest: [0.8, 1.3],
      move: { kind: 'chase' },
      speedMul: 1.15,
    },
  ],
  intro: [{ ko: '마당 한가운데 장닭이 서 있다.' }, { ko: '비켜 줄 생각은 없어 보인다.' }],
  outro: { ko: '마당이 조용해졌다.' },
  blurb: { ko: '새벽을 제가 불러온다고 믿는 장닭이다.' },
  lore: [{ ko: '울 때마다 날이 밝았으니 틀린 말도 아니다.' }, { ko: '밤손님들은 그 믿음부터 꺾기로 했다.' }, { ko: '달리기 전에 땅을 세 번 긁는다. 세어 두면 좋다.' }],
  theme: 0,
});
