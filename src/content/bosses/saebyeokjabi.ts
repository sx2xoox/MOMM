import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import type { BossCtx, BossPattern, LText, Script } from '@/sim/types';
import { ahead, answered, beat, daze, first, hold, reserve, rushed, sinkAway, step, stuck } from './_kit';

/**
 * 새벽잡이 — 초경의 우두머리, 마당의 장닭 (docs/plan/bosses.md 2장). 소싸움이다.
 *  고유 규칙 「박히는 돌진」: 돌진은 전조가 시작될 때 굳은 선을 따라간다. 벽이나 부서지지 않는 소품에 닿으면
 *  거기 박혀 2.2초 비틀거린다(틈). 박히지 않으면 0.5초 미끄러지고 만다. 벽을 등지고 옆으로 비키는 것이 이 싸움이다.
 *  단계 0 (체력 55% 까지): 땅 긁기 · 깃 뿌리기 · 날개치기 · 암탉 부르기.
 *  단계 1: 볏을 털고 땅을 크게 한 번 긁은 뒤, 첫 무늬는 첫울음. 삼세번 · 발톱 찍기가 더해진다.
 * 덧그림(rigs/bosses/saebyeokjabi)이 읽는 신호: windup 동안 0 / 0.3 / 0.6초에 긁힌 흙 줄이 하나씩 는다(셋이면 돌진) ·
 * crow 게이지만큼 부리 위 빛줄 · stun 때 머리 위에 도는 빠진 깃 · 단계 1 의 선 볏과 붉은 끈.
 * 그래서 틈은 전부 stun(daze)이고, 울음은 ctx.crow 로만 운다(게이지 없는 crow 몸짓에는 빛줄이 없다).
 */

const SUN: LText = { ko: '해는 내가 부른다.' };
const HOARSE: LText = { ko: '목이 잠겼다.' };
const NOT_YET: LText = { ko: '날이 새려면 멀었다고? 두고 봐라.' };
const FENCE: LText = { ko: '울타리가 왜 거기 있나.' };
const ANYONE: LText = { ko: '게 아무도 없느냐.' };
const HOW_DARE: LText = { ko: '어디서 감히.' };

/** 돌진의 판정 폭. 몸(지름 88)과 같다 */
const RUSH_WIDTH = 88;
/**
 * 깃 부채(조율 4차): 날개를 드는 전조 raise · 빠르기 · 피해. 단계 1 의 깃 뿌리기는 late 깃 · lateSpread 벌어짐 · lateRepeat 번.
 * 땅 긁기 뒤의 부채(단계 1, 미끄러졌을 때)는 after 깃 · afterSpread 벌어짐 한 번
 */
/**
 * 흙 차기(조율 4차): 무늬를 고를 때, 지난번 고른 뒤로(since 초 넘게) 1초에 최대 체력의 rate 넘게 깎였으면 하던 차례 대신
 * 되받는다: 「어디서 감히.」 → 발로 땅을 긁어(scratch 초, 흙먼지) 흙덩이 벽을 rows 번(단계별) 찬다. 벽은 count 덩이에 gap 칸이 빈다
 */
export const KICK = Object.freeze({ rate: 0.02, since: 2, rest: 4, chain: 2, scratch: 0.6, count: 9, gap: 2, speed: 150, damage: 7, every: 0.6, rows: [2, 3] as const });
export const FAN = Object.freeze({ raise: 0.5, speed: 250, damage: 8, late: 9, lateSpread: 1.4, lateRepeat: 4, after: 7, afterSpread: 1.1 });

/** 산 졸개(우두머리가 아닌 산 닭)의 수 */
function minions(ctx: BossCtx): number {
  let n = 0;
  for (const e of ctx.world.enemies) if (!e.dead && e.boss === null) n++;
  return n;
}

interface Rush {
  stuck: boolean;
  angle: number;
}

/**
 * 돌진 한 번. 표적 쪽 각도를 전조가 시작될 때 굳힌다. 전조 동안 0.3초마다 발 뒤로 흙을 긁어 낸다
 * (덧그림의 긁힌 줄과 같은 박자: 0.9초 전조면 셋). 끝나면 박혔는지 본다.
 */
function* rush(ctx: BossCtx, windup: number, speed: number, dist: number): Generator<number, Rush, void> {
  const b = ctx.boss;
  const x0 = b.x;
  const y0 = b.y;
  const angle = ctx.aim(b);
  const back = angle + Math.PI;
  yield* step(ctx.charge(angle, { windup, speed, dist, damage: 16, width: RUSH_WIDTH }), (t) => {
    if (t < windup - 1e-6 && beat(t, 0.3)) ctx.fx('dust', b.x + Math.cos(back) * b.radius * 0.7, b.y + 12, { a: back, s: 0.8 });
  });
  return { stuck: stuck(x0, y0, b, dist), angle };
}

/** 박혔다: 흔들림 + 깃 + 틈 */
function* jammed(ctx: BossCtx, sec: number): Script {
  const b = ctx.boss;
  ctx.fx('shake', b.x, b.y, { s: 0.6 });
  ctx.fx('feathers', b.x, b.y - b.radius, { n: 8, c: P.henRust });
  yield* daze(ctx, sec, FENCE);
}

/** 박히지 않았다: 달리던 쪽으로 0.5초 미끄러지고 만다 */
function* slide(ctx: BossCtx, angle: number): Script {
  const b = ctx.boss;
  ctx.impulse(b, Math.cos(angle), Math.sin(angle), 300);
  ctx.fx('dust', b.x, b.y + 12, { a: angle + Math.PI, s: 1.2 });
  yield 0.5;
}

// ── 무늬 ───────────────────────────────────────────────────────────────────

/**
 * 땅 긁기: 세 번 긁고 달린다. 단계 1 은 더 빠르고(660) 박힌 틈이 짧다(2.0초).
 * 단계 1 에서 박히지 않고 미끄러졌으면 돌아서서 날개를 들었다가(0.5초) 비킨 쪽으로 깃 부채를 한 번 뿌린다(조율 4차)
 */
function* ttanggeulgi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const late = ctx.phase >= 1;
  const r = yield* rush(ctx, 0.9, late ? 660 : 620, 900);
  if (r.stuck) {
    yield* jammed(ctx, late ? 2.0 : 2.2);
    return;
  }
  yield* slide(ctx, r.angle);
  if (!late) return;
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  yield FAN.raise;
  ctx.setAnim(b, 'attack');
  yield* ctx.patternAndWait({ shape: 'fan', proj: 'eb.feather', angle: ctx.aim(b), count: FAN.after, spread: FAN.afterSpread, speed: FAN.speed, damage: FAN.damage });
  ctx.setAnim(b, 'idle');
  yield 0.3;
}

/** 깃 뿌리기: 날개를 들었다가(0.5초) 깃 부채를 두 번(단계 1: 아홉 깃 부채 네 번). 부채마다 반 칸 어긋난다 */
function* gitppurigi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const late = ctx.phase >= 1;
  ctx.setAnim(b, 'windup');
  yield FAN.raise;
  yield* ctx.patternAndWait({
    shape: 'fan',
    proj: 'eb.feather',
    angle: ctx.aim(b),
    count: late ? FAN.late : 5,
    spread: late ? FAN.lateSpread : 0.9,
    speed: FAN.speed,
    damage: FAN.damage,
    repeat: late ? FAN.lateRepeat : 2,
    interval: 0.45,
    rotate: 0.11,
  });
  ctx.setAnim(b, 'idle');
  yield 0.4;
}

/** 날개치기: 붙어서 쏘는 밤손님을 앞쪽 부채꼴로 떼어 낸다. 뒤와 옆은 빈다 */
function* nalgaechigi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const angle = ctx.aim(b);
  ctx.setAnim(b, 'windup');
  ctx.zone(b, { x: b.x, y: b.y, angle, shape: { kind: 'cone', r: 190, arc: 1.8 }, visual: 'slam', delay: 0.6, duration: 0, damage: 14 });
  yield 0.6;
  ctx.setAnim(b, 'attack');
  ctx.fx('feathers', b.x + Math.cos(angle) * 70, b.y + Math.sin(angle) * 70, { n: 5, a: angle, c: P.henBlack });
  yield 0.4;
}

/** 첫울음: 6초를 모은다. 3.8초쯤 쏘면 끊긴다. 다 울면 암탉 무리가 하나 더 선다 */
function* cheotureum(ctx: BossCtx): Script {
  ctx.bark(SUN);
  const done = yield* ctx.crow({ charge: 6.0, damage: 24, radius: 600, cut: 0.045 });
  if (!done) {
    // 엔진의 비틀거림 1.4초에 이어 모두 3.0초
    yield* daze(ctx, 1.6, HOARSE);
    return;
  }
  if (minions(ctx) < 8) {
    ctx.summonFlock([
      { enemy: 'amtak', count: 1 },
      { enemy: 'byeongari', count: 5 },
    ]);
  }
  ctx.bark(NOT_YET);
}

/** 삼세번: 돌진 셋. 전조가 점점 짧다(0.8 / 0.6 / 0.5). 어느 것이든 박히면 남은 돌진을 버리고 틈 2.0초 */
function* samsebeon(ctx: BossCtx): Script {
  let last = 0;
  for (const windup of [0.8, 0.6, 0.5]) {
    const r = yield* rush(ctx, windup, 640, 760);
    if (r.stuck) {
      yield* jammed(ctx, 2.0);
      return;
    }
    last = r.angle;
    if (windup > 0.5) yield 0.25;
  }
  yield* slide(ctx, last);
}

/** 발톱 찍기: 표적 자리로 뛰어 내려찍고, 내려앉으며 모이 여덟 알을 사방으로 뿌린 뒤 잠깐 선다 */
function* baltopjjikgi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const t = ctx.target(b);
  const x = t !== null ? t.x : b.x;
  const y = t !== null ? t.y : b.y;
  yield* ctx.leap(x, y, { airtime: 0.9, radius: 120, damage: 18 });
  ctx.pattern(b, { shape: 'ring', proj: 'eb.pellet', count: 8, speed: 200, damage: 7, angle: ctx.rng.angle() });
  yield* daze(ctx, 0.7);
}

/** 암탉 부르기: 짧게 불러 암탉 하나와 병아리 넷을 세운다. 서열의 첫 수업: 암탉을 먼저 잡으면 병아리가 흩어진다 */
function* amtakbureugi(ctx: BossCtx): Script {
  if (minions(ctx) >= 4) return;
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'crow');
  ctx.bark(ANYONE);
  ctx.fx('sfx', b.x, b.y, { str: 'bawk_big' });
  yield 0.8;
  ctx.summonFlock([
    { enemy: 'amtak', count: 1 },
    { enemy: 'byeongari', count: 4 },
  ]);
  ctx.setAnim(b, 'idle');
  yield 0.3;
}

/**
 * 흙 차기(서두른 손에 되받기): 「어디서 감히.」 → 선 자리에서 표적을 보고 발로 땅을 긁는다(windup 0.6초, 0.2초마다 흙먼지) →
 * 흙덩이 벽을 두 번(단계 1: 세 번) 찬다. 벽마다 표적을 다시 겨누고 빈 칸을 새로 고른다
 */
function* heukchagi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.bark(HOW_DARE);
  ctx.setAnim(b, 'windup');
  yield* hold(ctx, KICK.scratch, (t) => {
    if (beat(t, 0.2)) ctx.fx('dust', b.x, b.y + 14, { s: 0.9, c: P.paperShade });
  });
  const rows = KICK.rows[Math.min(ctx.phase, KICK.rows.length - 1)]!;
  for (let r = 0; r < rows; r++) {
    if (r > 0) yield KICK.every;
    ctx.setAnim(b, 'attack');
    const a = ctx.aim(b);
    ctx.pattern(b, { shape: 'wall', proj: 'eb.clod', angle: a, count: KICK.count, gap: KICK.gap, speed: KICK.speed, damage: KICK.damage });
    ctx.fx('dust', b.x + Math.cos(a) * 50, b.y + Math.sin(a) * 50 + 10, { a, s: 1.4 });
    ctx.fx('sfx', b.x, b.y, { str: 'swish' });
  }
  ctx.setAnim(b, 'idle');
  yield 0.5;
  answered(ctx, 'sb');
}
/** 흙 차기는 kick 만 돌린다. 표에는 자리(reserve)만 둔다: 엔진이 그 자리를 골라도 아무것도 하지 않는다(조율 5차) */
const KICK_P: BossPattern = { id: 'heukchagi', run: heukchagi };
const kick = (c: BossCtx): BossPattern | null => (rushed(c, 'sb', KICK.rate, KICK.since, KICK.rest, KICK.chain) ? KICK_P : null);

/** 단계 1 에 들 때(1.5초): 볏을 털고(hurt 0.5초) 땅을 한 번 크게 긁는다 */
function* rouse(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'hurt');
  ctx.fx('feathers', b.x, b.y - b.radius * 1.6, { n: 6, c: P.henRust });
  yield 0.5;
  // 긁힌 줄 하나만 그어지게 짧게 웅크린다
  ctx.setAnim(b, 'windup');
  ctx.fx('dust', b.x - b.facing * b.radius * 0.7, b.y + 12, { a: b.facing > 0 ? Math.PI : 0, s: 1.8 });
  ctx.fx('shake', b.x, b.y, { s: 0.3 });
  yield 0.25;
  ctx.setAnim(b, 'idle');
  yield 0.75;
}

/** 쓰러질 때(2.7초): 목을 길게 뺀다(소리 없는 울음 몸짓) → 옆으로 눕는다 → 누운 몸이 땅에 잠긴다(0.9초) */
function* fall(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'crow');
  yield 0.8;
  // 쓰러진 몸의 stun 은 옆으로 눕는 자세다(리그) → 땅에 가라앉는다
  ctx.setAnim(b, 'stun');
  ctx.fx('feathers', b.x, b.y, { n: 12, c: P.henRust });
  ctx.fx('dust', b.x, b.y + 10, { s: 1.4 });
  yield 1.0;
  yield* sinkAway(ctx);
}

const TTANG: BossPattern = { id: 'ttanggeulgi', weight: 3, cooldown: 2.5, range: [220, 1100], run: ttanggeulgi };
const GIT: BossPattern = { id: 'gitppurigi', weight: 2, cooldown: 3, range: [0, 720], run: gitppurigi };
const NALGAE: BossPattern = { id: 'nalgaechigi', weight: 3, cooldown: 3, range: [0, 230], run: nalgaechigi };
const CROW: BossPattern = { id: 'cheotureum', weight: 1, cooldown: 16, range: [0, 700], run: cheotureum };
const SAMSE: BossPattern = { id: 'samsebeon', weight: 3, cooldown: 6, range: [220, 1100], run: samsebeon };
const BALTOP: BossPattern = { id: 'baltopjjikgi', weight: 2, cooldown: 5, range: [260, 900], run: baltopjjikgi };

export default defineBoss({
  id: 'saebyeokjabi',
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
  overlay: 'saebyeokjabi',
  hp: 2600,
  speed: 84,
  radius: 44,
  touch: 14,
  bar: { paper: P.paperAged, ink: P.cinnabar, seal: '새', edge: 'ember' },
  phases: [
    {
      until: 0.55,
      patterns: ahead(kick, [TTANG, GIT, NALGAE, { id: 'amtakbureugi', weight: 1, cooldown: 16, run: amtakbureugi }, reserve('heukchagi')]),
      rest: [1.1, 1.7],
      move: { kind: 'chase' },
    },
    {
      until: 0,
      enter: rouse,
      // 단계 1 의 첫 무늬는 첫울음. 그 뒤로는 첫울음도 cd 16 의 보통 무늬다
      patterns: ahead((c) => (kick(c) ?? (first(c) ? CROW : null)), [
        TTANG,
        GIT,
        NALGAE,
        { id: 'amtakbureugi', weight: 1, cooldown: 14, run: amtakbureugi },
        CROW,
        SAMSE,
        BALTOP,
        reserve('heukchagi'),
      ]),
      rest: [0.8, 1.3],
      move: { kind: 'chase' },
      speedMul: 1.15,
    },
  ],
  intro: [{ ko: '마당 한가운데 장닭이 서 있다.' }, { ko: '비켜 줄 생각은 없어 보인다.' }],
  outro: { ko: '마당이 조용해졌다.' },
  blurb: { ko: '새벽을 제가 불러온다고 믿는 장닭이다.' },
  lore: [
    { ko: '울 때마다 날이 밝았으니 틀린 말도 아니다.' },
    { ko: '밤손님들은 그 믿음부터 꺾기로 했다.' },
    { ko: '달리기 전에 땅을 세 번 긁는다. 세어 두면 좋다.' },
  ],
  death: fall,
  theme: 0,
});
