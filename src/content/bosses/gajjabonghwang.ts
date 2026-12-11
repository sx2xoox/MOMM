import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import type { BossCtx, BossPattern, LText, Script } from '@/sim/types';
import { TTAKCHONG_AIRTIME, TTAKCHONG_BLAST } from '../projectiles/eb-ttakchong';
import { ahead, beat, daze, first, hold, step, stuck } from './_kit';

/**
 * 가짜 봉황 — 오경의 우두머리, 재에서 일어나는 닭 (docs/plan/bosses.md 11장). 속임수 연극이다.
 *  고유 규칙 「일어나기」: 단계가 넷이고 until 이 0.08 / 0.06 / 0.05 / 0 이다. 띠를 다 깎으면 쓰러져 재가 되었다가
 *  (단계 1–3 의 enter, 무적 3.6초) 띠를 도로 채우며 일어난다(0.75 / 0.6 / 0.45). 일어나는 틱에 재 무더기 둘레 r 200 이
 *  탄다(전조 2.0초). enter 에서 밤손님을 치는 단 하나의 예외다. 쓰러질 때 불꽃 병아리 넷을 부른다.
 *  진짜 울음을 다 울게 두면 띠가 0.08 더 찬다. 단계 2 부터는 죽은 척(무적이 아니고 띠도 안 찬다)이 섞인다.
 * 덧그림(rigs/bosses/gajjabonghwang)이 읽는 신호: stun · spawn 때 발밑의 재 무더기, fly 때 봉황 자세(날개 · 가짜 꼬리 부채),
 * crow 때 하늘로 든 부리, 단계마다 하나씩 덧붙는 치장(가짜 꼬리 → 종이 관 → 금칠 관 · 딱총 줄 → 등에 붙은 불).
 */

const STANCE: LText = { ko: '봉황의 자태를 보아라.' };
const CRY: LText = { ko: '봉황의 울음을 들어라.' };
const CHOKE: LText = { ko: '사레들렸다.' };
const FAKE: LText = { ko: '봉황이 쓰러진다.' };
const CRACKER: LText = { ko: '경사로다.' };
const TAILFIRE: LText = { ko: '꽁지에 불이 붙었다.' };
/** 일어나기 bark (단계 1, 2, 3) */
const RISE: readonly LText[] = [{ ko: '봉황은 재에서 일어난다.' }, { ko: '두 번 일어나야 진짜다.' }, { ko: '이번에는 진짜 봉황이다.' }];
/** 일어나며 띠가 도로 차는 목표 (단계 1, 2, 3) */
export const RISE_TO: readonly number[] = [0.75, 0.6, 0.45];
/** 일어나기: 쓰러진 뒤 일어나는 때와 끝 */
export const RISE_AT = 3.0;
export const RISE_LEN = 3.6;
/** 재 무더기 둘레의 불길 */
export const ASH_BLAST = Object.freeze({ r: 200, at: 1.0, damage: 20 });
/** 단계 3 의 몸에 붙은 불 */
export const BODY_FIRE = Object.freeze({ r: 110, tick: 0.5, damage: 6 });
/** 진짜 울음 */
export const CROW = Object.freeze({ charge: 5.0, chargeLate: 4.2, damage: 26, radius: 700, cut: 0.04, heal: 0.08 });
/** 꽁지 불 */
const RUN = Object.freeze({ r: 260, mul: 2.4, every: 40, arc: (5 / 6) * Math.PI * 2 });

// ── 조각 ───────────────────────────────────────────────────────────────────

/** 불꽃 부채 한 번(무늬 안에서 기다린다) */
function* fireFan(ctx: BossCtx, angle?: number): Script {
  const b = ctx.boss;
  const late = ctx.phase >= 2;
  yield* ctx.patternAndWait({
    shape: 'fan',
    proj: 'eb.ember',
    count: late ? 9 : 7,
    spread: 1.0,
    speed: 260,
    damage: 9,
    repeat: late ? 3 : 2,
    interval: 0.4,
    rotate: 0.07,
    angle: angle ?? ctx.aim(b),
  });
  ctx.fx('sfx', b.x, b.y, { str: 'swish' });
}

/** 쓰러진다: stun + 깃 + 흔들림 (일어나기 · 죽은 척 · 쓰러질 때가 같다) */
function fall(ctx: BossCtx, shake: number): void {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'stun');
  ctx.fx('feathers', b.x, b.y, { n: 14, s: 1.2, c: P.henWhite });
  ctx.fx('feathers', b.x, b.y - 30, { n: 6, c: P.persimmon });
  ctx.fx('sfx', b.x, b.y, { str: 'squawk' });
  if (shake > 0) ctx.fx('shake', b.x, b.y, { s: shake });
}

/** 재가 된다: 재 먼지 하나 */
function ash(ctx: BossCtx, s = 1.4): void {
  const b = ctx.boss;
  ctx.fx('dust', b.x + ctx.rng.range(-30, 30), b.y + 14, { s, c: P.ashDark });
}

/** 재 무더기 둘레의 불길 전조. delay 뒤 한 번 탄다 */
function ashRing(ctx: BossCtx, delay: number): void {
  const b = ctx.boss;
  ctx.zone(b, { x: b.x, y: b.y, shape: { kind: 'circle', r: ASH_BLAST.r }, visual: 'fire', color: P.dawnHot, delay, duration: 0, damage: ASH_BLAST.damage });
}

/** 일어난다: spawn 동작 + 불씨 고리 */
function riseUp(ctx: BossCtx, count: number): void {
  const b = ctx.boss;
  ctx.setAnim(b, 'spawn');
  ctx.pattern(b, { shape: 'ring', proj: 'eb.ember', count, speed: 180, damage: 8, angle: ctx.rng.angle() });
  ctx.fx('flash', b.x, b.y, { s: 0.6, c: P.dawn });
  ctx.fx('ember', b.x, b.y - 20, { n: 10, s: 1.2, c: P.dawnHot });
  ctx.fx('sfx', b.x, b.y, { str: 'bawk_big' });
}

/** 단계 1–3 의 enter: 일어나기 (무적 3.6초). n = 1 · 2 · 3 */
function rise(n: number): (ctx: BossCtx) => Script {
  return function* (ctx: BossCtx): Script {
    const b = ctx.boss;
    fall(ctx, 0.4);
    ctx.summonFlock([{ enemy: 'bulti', count: 4 }], { x: b.x, y: b.y, r: 260 });
    yield* hold(ctx, RISE_AT, (t) => {
      ctx.stop(b);
      if (t >= 0.5 - 1e-6 && t < 1.0 && beat(t - 0.5, 0.2)) ash(ctx);
      if (Math.abs(t - ASH_BLAST.at) < ctx.dt / 2) ashRing(ctx, RISE_AT - ASH_BLAST.at);
    });
    riseUp(ctx, n >= 3 ? 24 : 16);
    ctx.heal(b, (RISE_TO[n - 1] ?? 0.45) * b.maxHp - b.hp);
    ctx.bark(RISE[n - 1] ?? RISE[0]!);
    if (n >= 3) {
      ctx.fx('ember', b.x, b.y - b.radius, { n: 12, s: 1.4, c: P.dawnHot });
      ctx.fx('ring', b.x, b.y, { s: BODY_FIRE.r, c: P.dawnHot });
    }
    yield RISE_LEN - RISE_AT;
    ctx.setAnim(b, 'idle');
    if (n >= 3) {
      ctx.zone(b, {
        x: b.x,
        y: b.y,
        shape: { kind: 'circle', r: BODY_FIRE.r },
        visual: 'fire',
        color: P.dawnHot,
        delay: 0.45,
        duration: 999,
        tick: BODY_FIRE.tick,
        damage: BODY_FIRE.damage,
        follow: true,
      });
    }
  };
}

// ── 무늬 ───────────────────────────────────────────────────────────────────

/** 1. 불꽃 부채: windup 0.5 → 부채 7 × 2 (단계 2–3: 9 × 3) */
function* bulkkotbuchae(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  yield 0.5;
  yield* fireFan(ctx);
  ctx.setAnim(b, 'idle');
}

/** 2. 날개 펴기: 좌우 cone 둘 (단계 2–3: 0.3초 뒤 앞으로 하나 더) */
function* nalgaepyeogi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  ctx.fx('sfx', b.x, b.y, { str: 'swish' });
  yield 0.6;
  const a = ctx.aim(b);
  for (const s of [-1, 1]) {
    ctx.zone(b, { x: b.x, y: b.y, angle: a + (s * Math.PI) / 2, shape: { kind: 'cone', r: 280, arc: 1.7 }, visual: 'fire', color: P.persimmon, delay: 0.7, duration: 0, damage: 16 });
  }
  ctx.setAnim(b, 'fly');
  if (ctx.phase >= 2) {
    yield 0.3;
    ctx.zone(b, { x: b.x, y: b.y, angle: a, shape: { kind: 'cone', r: 320, arc: 1.0 }, visual: 'fire', color: P.persimmon, delay: 0.5, duration: 0, damage: 16 });
    yield 0.5;
  } else {
    yield 0.7;
  }
  ctx.setAnim(b, 'attack');
  ctx.fx('feathers', b.x, b.y - 20, { n: 8, c: P.dawn });
  yield 0.3;
  ctx.setAnim(b, 'idle');
}

/** 4. 진짜 울음 (단계 1 첫 무늬) */
function* jinjjaureum(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.bark(CRY);
  const done = yield* ctx.crow({ charge: ctx.phase >= 3 ? CROW.chargeLate : CROW.charge, damage: CROW.damage, radius: CROW.radius, cut: CROW.cut });
  if (!done) {
    ash(ctx, 1.2);
    ash(ctx, 1.2);
    yield* daze(ctx, 1.8, CHOKE);
    return;
  }
  ctx.heal(b, CROW.heal * b.maxHp);
  ctx.fx('ember', b.x, b.y - b.radius, { n: 8, c: P.dawnHot });
  ctx.setAnim(b, 'windup');
  yield 0.4;
  yield* fireFan(ctx);
  ctx.setAnim(b, 'idle');
}

/** 3. 봉황 자세: 2.0초 날개를 펴고 선다(틈). 단계 2–3 은 셋에 하나꼴로 진짜 울음이 이어진다 */
function* bonghwangjase(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.bark(STANCE);
  ctx.setAnim(b, 'fly');
  yield* hold(ctx, 2.0, () => ctx.stop(b));
  ctx.setAnim(b, 'idle');
  if (ctx.phase >= 2 && ctx.rng.chance(1 / 3)) yield* jinjjaureum(ctx);
}

/** 5. 꽁지 불: 표적 자리 T 둘레를 260 으로 5/6 바퀴 뛰며 불 자국을 남긴다 */
function* kkongjibul(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.bark(TAILFIRE);
  const t = ctx.target(b);
  const hw = ctx.arena.w / 2 - RUN.r - 60;
  const hh = ctx.arena.h / 2 - RUN.r - 60;
  const T = {
    x: Math.max(-hw, Math.min(hw, t !== null ? t.x : b.x)),
    y: Math.max(-hh, Math.min(hh, t !== null ? t.y : b.y)),
  };
  const phi0 = Math.atan2(b.y - T.y, b.x - T.x);
  const dir = ctx.rng.sign();
  ctx.fx('ember', b.x - b.facing * b.radius, b.y - 10, { n: 6, c: P.persimmon });
  ctx.fx('sfx', b.x, b.y, { str: 'squawk' });
  // 고리 위로 들어선다
  yield* ctx.moveTo(T.x + Math.cos(phi0) * RUN.r, T.y + Math.sin(phi0) * RUN.r, RUN.mul, 1.6);
  const w = (b.def.speed * RUN.mul) / RUN.r;
  const total = RUN.arc / w;
  let lx = b.x;
  let ly = b.y;
  let gone = 0;
  let laid = 0;
  yield* hold(ctx, total, (s) => {
    const phi = phi0 + dir * Math.min(RUN.arc, w * (s + 0.25));
    ctx.moveTo(T.x + Math.cos(phi) * RUN.r, T.y + Math.sin(phi) * RUN.r, RUN.mul, ctx.dt).next();
    gone += Math.hypot(b.x - lx, b.y - ly);
    lx = b.x;
    ly = b.y;
    if (gone - laid >= RUN.every) {
      laid += RUN.every;
      ctx.zone(b, { x: b.x, y: b.y, shape: { kind: 'circle', r: 40 }, visual: 'fire', color: P.persimmon, delay: 0.45, duration: 4, tick: 0.5, damage: 5 });
    }
  });
  ctx.stop(b);
  if (ctx.phase >= 3) {
    ctx.setAnim(b, 'windup');
    yield 0.4;
    yield* fireFan(ctx, Math.atan2(T.y - b.y, T.x - b.x));
  }
  ctx.setAnim(b, 'idle');
}

/** 6. 불새 돌진: 돌진 둘이 불길로 X 를 그린다. 박히면 틈 1.2초 */
function* bulsaedoljin(ctx: BossCtx): Script {
  const b = ctx.boss;
  for (let k = 0; k < 2; k++) {
    const x0 = b.x;
    const y0 = b.y;
    const a = ctx.aim(b);
    yield* ctx.charge(a, { windup: 0.8, speed: 760, dist: 900, damage: 20, width: 80 });
    const len = Math.hypot(b.x - x0, b.y - y0);
    if (len > 20) {
      ctx.zone(b, { x: x0, y: y0, angle: a, shape: { kind: 'line', len, width: 60 }, visual: 'fire', color: P.persimmon, delay: 0.45, duration: 3, tick: 0.5, damage: 5 });
    }
    if (stuck(x0, y0, b, 900)) {
      ctx.fx('feathers', b.x, b.y, { n: 8, c: P.henWhite });
      yield* daze(ctx, 1.2);
      return;
    }
    yield 0.3;
  }
}

/** 7. 딱총: 표적 둘레에 딱총 다섯(단계 3: 일곱). 자리마다 전조 원 */
function* ttakchong(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.bark(CRACKER);
  ctx.setAnim(b, 'windup');
  yield 0.6;
  const t = ctx.target(b);
  const cx = t !== null ? t.x : b.x;
  const cy = t !== null ? t.y : b.y;
  const n = ctx.phase >= 3 ? 7 : 5;
  const hw = ctx.arena.w / 2 - 40;
  const hh = ctx.arena.h / 2 - 40;
  const spots: Array<{ x: number; y: number }> = [];
  for (let tries = 0; spots.length < n && tries < 80; tries++) {
    const a = ctx.rng.angle();
    const d = ctx.rng.range(80, 260);
    const x = Math.max(-hw, Math.min(hw, cx + Math.cos(a) * d));
    const y = Math.max(-hh, Math.min(hh, cy + Math.sin(a) * d));
    if (spots.every((s) => Math.hypot(s.x - x, s.y - y) > 90) || tries >= 60) spots.push({ x, y });
  }
  ctx.setAnim(b, 'attack');
  for (const s of spots) {
    ctx.zone(b, { x: s.x, y: s.y, shape: { kind: 'circle', r: TTAKCHONG_BLAST }, visual: 'telegraph', color: P.dawnHot, delay: TTAKCHONG_AIRTIME, duration: 0, damage: 0 });
    const far = Math.hypot(s.x - b.x, s.y - b.y);
    ctx.shoot(b, { proj: 'eb.ttakchong', x: b.x, y: b.y - b.radius * 0.5, angle: Math.atan2(s.y - b.y, s.x - b.x), speed: Math.max(60, far / TTAKCHONG_AIRTIME), damage: 10, tx: s.x, ty: s.y });
  }
  ctx.fx('sfx', b.x, b.y, { str: 'swish' });
  yield 0.5;
  ctx.setAnim(b, 'idle');
  yield 0.6;
}

/** 8. 죽은 척: 일어나기와 똑같이 쓰러지지만 무적이 아니고 띠도 안 찬다. 틈 2.5초 */
function* jugeuncheok(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.bark(FAKE);
  fall(ctx, 0);
  yield* hold(ctx, 2.5, (t) => {
    ctx.stop(b);
    if (t >= 0.3 - 1e-6 && t < 0.8 && beat(t - 0.3, 0.2)) ash(ctx);
    if (Math.abs(t - 0.9) < ctx.dt / 2) ashRing(ctx, 1.6);
  });
  riseUp(ctx, 12);
  yield 0.6;
  ctx.setAnim(b, 'idle');
}

const P_FAN: BossPattern = { id: 'bulkkotbuchae', weight: 3, cooldown: 2.5, range: [0, 800], run: bulkkotbuchae };
const P_WINGS: BossPattern = { id: 'nalgaepyeogi', weight: 2, cooldown: 4, range: [0, 300], run: nalgaepyeogi };
const P_STANCE: BossPattern = { id: 'bonghwangjase', weight: 2, cooldown: 7, run: bonghwangjase };
const P_CRY: BossPattern = { id: 'jinjjaureum', weight: 1, cooldown: 14, range: [0, 700], run: jinjjaureum };
const P_TAIL: BossPattern = { id: 'kkongjibul', weight: 2, cooldown: 6, range: [0, 1000], run: kkongjibul };
const P_DASH: BossPattern = { id: 'bulsaedoljin', weight: 2, cooldown: 6, range: [250, 1000], run: bulsaedoljin };
const P_CRACK: BossPattern = { id: 'ttakchong', weight: 2, cooldown: 7, range: [200, 900], run: ttakchong };
const P_FAKE: BossPattern = { id: 'jugeuncheok', weight: 1, cooldown: 16, run: jugeuncheok };

/** 쓰러질 때 (3.0초): 일어나기를 흉내 내다 만다 */
function* death(ctx: BossCtx): Script {
  const b = ctx.boss;
  fall(ctx, 0.3);
  yield* hold(ctx, 3.0, (t) => {
    ctx.stop(b);
    if (Math.abs(t - 0.8) < ctx.dt / 2) {
      ash(ctx, 1.8);
      ash(ctx, 1.4);
    }
    if (Math.abs(t - 1.4) < ctx.dt / 2) ctx.fx('ember', b.x, b.y - 6, { n: 1, s: 0.8, c: P.dawnHot });
    if (Math.abs(t - 2.4) < ctx.dt / 2) ctx.fx('dust', b.x, b.y - 6, { s: 0.5, c: P.ash });
  });
}

/** 단계 1 은 진짜 울음부터 */
const crowFirst = (c: BossCtx): BossPattern | null => (c.phase === 1 && first(c) ? P_CRY : null);

export default defineBoss({
  id: 'gajjabonghwang',
  name: { ko: '가짜 봉황' },
  title: { ko: '재에서 일어나는 닭' },
  act: 5,
  look: {
    body: 'rooster',
    size: 160,
    palette: { body: P.henWhite, wing: P.dawn, tail: P.persimmon, mark: P.dawnHot, comb: P.cinnabar },
    comb: 'flame',
    wattle: true,
    tail: 'flame',
    eye: 'crazed',
    beak: 'short',
    pattern: 'patchy',
    aura: { kind: 'glow', color: P.dawn },
    gait: 0.7,
  },
  overlay: 'gajjabonghwang',
  hp: 2400,
  speed: 140,
  radius: 42,
  touch: 14,
  resist: { fire: 0.3, frost: 1.3 },
  theme: 3,
  bar: { paper: P.paperLit, ink: P.cinnabar, seal: '척', edge: 'gold' },
  phases: [
    {
      until: 0.08,
      patterns: [P_FAN, P_WINGS, P_STANCE, P_CRY],
      rest: [1.0, 1.5],
      move: { kind: 'keepRange', min: 280, max: 480, strafe: true },
    },
    {
      until: 0.06,
      enter: rise(1),
      patterns: ahead(crowFirst, [P_FAN, P_WINGS, P_STANCE, P_CRY, P_TAIL]),
      rest: [0.9, 1.4],
      move: { kind: 'keepRange', min: 280, max: 480, strafe: true },
      speedMul: 1.1,
    },
    {
      until: 0.05,
      enter: rise(2),
      patterns: [P_FAN, P_WINGS, P_STANCE, P_CRY, P_TAIL, P_DASH, P_CRACK, P_FAKE],
      rest: [0.8, 1.2],
      move: { kind: 'keepRange', min: 280, max: 480, strafe: true },
      speedMul: 1.2,
    },
    {
      until: 0,
      enter: rise(3),
      patterns: [P_FAN, P_WINGS, P_STANCE, P_CRY, P_TAIL, P_DASH, P_CRACK, P_FAKE],
      rest: [0.6, 1.0],
      move: { kind: 'keepRange', min: 280, max: 480, strafe: true },
      speedMul: 1.3,
    },
  ],
  intro: [{ ko: '봉황 한 마리가 마당에 내려앉았다.' }, { ko: '발은 닭발이다.' }],
  outro: { ko: '재가 식었다. 이번에는 정말이다.' },
  blurb: { ko: '봉황이라고 한다. 본인이 그렇게 말했다.' },
  lore: [
    { ko: '흰 닭이 감물을 뒤집어쓰고 봉황이 되었다.' },
    { ko: '쓰러지면 재에서 일어난다. 세 번까지는 그렇다.' },
    { ko: '진짜 울음을 다 울게 두면 또 일어날 힘이 난다.' },
  ],
  death,
});
