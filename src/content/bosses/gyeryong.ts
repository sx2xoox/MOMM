import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import { DT } from '@/sim/types';
import type { Arena, BossCtx, BossPattern, Enemy, LText, Script, WorldView } from '@/sim/types';
import { BODY, GY, TT, pathAt, seedPath, segDist, track } from '../enemies/ttari';
import { ahead, beat, daze, first, hold, sinkAway, step } from './_kit';

/**
 * 계룡 — 오경의 우두머리, 뿌리를 감은 닭 (docs/plan/bosses.md 10장). 좁아지는 마당이다.
 *  머리만 닭이고 몸은 마디 스물넷(ttari)이 머리의 발자취를 따라온다. 몸으로 마당 가장자리를 감고 돌며, 감은 만큼 마당이 준다.
 *  고유 규칙 「똬리」:
 *   둘레 길 — 벽에서 I 만큼 들어온 둥근 네모(모서리 200). 쉼(무늬 끝의 1.0–1.6초)마다 머리가 이 길을 시곗바늘 반대로 돈다.
 *   조인 땅 — 둘레 길 바깥, 벽에서 I − 70 까지의 네 띠(shadow · 4 · 둔화 0.25). 1초마다 이어 깐다. I 가 커지면 첫 장은 전조 1.5초.
 *     주인 없는 장판이라 단계가 바뀌어도 이어진다. 이어 깔기와 발자취 적기는 모든 무늬 · enter 의 틱마다 돈다(upkeep).
 *   I — 처음 160. 용울음을 다 울면 +120, 끊기면 −120(160 아래로는 안 간다). 단계에 들 때 +80. 위 끝은 min(W, H)/2 − 300.
 *   제 꼬리 물기 — 가로지르는 동안 머리가 번호 5 이상인 산 마디와 78 안에 들면 돌진을 끊고 틈 2.0초.
 *   넘어가기 — 둘레 길을 돌던 머리가 0.5초 동안 20 도 못 갔으면 길을 따라 220 앞 점으로 뛴다.
 *  단계 0 「둘레」(66% 까지): 불 뿜기 · 가로지르기 · 비늘 비 · 꼬리 채찍 · 용울음.
 *  단계 1 「조이기」(33% 까지): 고개를 쳐들고 빈 마디가 돋는다. I += 80. 첫 무늬 옭아매기. 불 뿜기가 세 번 쓴다.
 *  단계 2 「똬리」: 같다. 첫 무늬 용울음. 비늘 비가 표적을 겨누고, 불 뿜기가 네 번 쓸고, 가로지르기가 두 번 간다.
 * 덧그림(rigs/bosses/gyeryong)이 읽는 신호: windup 목 아래가 달아오른다(불을 모은다) · crow 머리를 쳐들고 갈기가 게이지만큼 선다 ·
 * stun 머리를 떨구고 혀를 늘어뜨린다(꼬리 물기 · 어지럼 · 끊긴 울음) · hurt 고개를 쳐든다(단계 enter) · fly 넘어가기 ·
 * 단계 1 목의 세모 비늘 · 단계 2 부러진 뿔.
 * 똬리와는 b.data 의 GY 칸으로 말한다(비늘 비 시각 · 꼬리 채찍). 눈으로 읽을 것은 전부 마디의 동작 · 장판 · 탄이다.
 */

const COIL_UP: LText = { ko: '감아라.' };
const TIGHTER: LText = { ko: '한 칸 더 조인다.' };
const CHOKED: LText = { ko: '목에 비늘이 걸렸다.' };
const MY_TAIL: LText = { ko: '꼬리가 왜 거기 있나.' };
const DIZZY: LText = { ko: '어지럽다.' };

/** 둘레 길. start 처음 I · crow 울음 한 번에 · phase 단계마다 · wallGap I 의 위 끝은 min(W, H)/2 − wallGap · lead 걸음이 겨누는 앞 · mul 걸음 배율 */
export const LOOP = Object.freeze({ corner: 200, start: 160, crow: 120, phase: 80, wallGap: 300, lead: 120, mul: 2.0 });
/** 조인 땅: 벽에서 I − inner 까지 */
export const BAND = Object.freeze({ inner: 70, period: 1.0, delay: 0.45, first: 1.5, damage: 4, tick: 0.5, slow: 0.25, early: 0.1 });
/** 넘어가기 */
export const HOP = Object.freeze({ every: 0.5, stuck: 20, ahead: 220, airtime: 0.6, radius: 90, damage: 12 });
/** 단계별 걸음 배율 */
const PHASE_MUL = [1, 1.15, 1.25];
/** 쉼: 무늬 끝에 둘레 길을 도는 시간 */
const REST: [number, number] = [1.0, 1.6];
/** 불 뿜기 */
export const FIRE = Object.freeze({ windup: 0.7, r: 560, arc: 0.8, delay: 0.8, damage: 13, every: 0.4, sweep: 0.45 });
/** 가로지르기 */
export const CROSS = Object.freeze({ windup: 1.0, windup2: 0.7, speed: 720, damage: 20, width: 90, again: 0.4, min: 300, max: 1600 });
/** 제 꼬리 물기 */
export const BITE = Object.freeze({ from: 5, reach: 78, gap: 2.0 });
/** 비늘 비: 짝수 마디 · 홀수 마디가 쏘는 때(무늬를 시작한 뒤) */
export const RAIN = Object.freeze({ even: 0.5, odd: 1.2 });
/** 꼬리 채찍 */
export const WHIP = Object.freeze({ reach: 800, len: 650, width: 56, delay: 0.8, damage: 16, rest: 0.6, instead: 1000 });
/** 용울음 */
export const CROW = Object.freeze({ charge: 6.5, damage: 28, radius: 900, cut: 0.03, whipAt: 3.0, gap: 1.2 });
/** 옭아매기 */
export const WRAP = Object.freeze({
  need: 14,
  margin: 380,
  r: 300,
  inner: 160,
  ringR: 330,
  ringW: 60,
  approachMul: 2.2,
  approachMax: 2.0,
  loop: 5.2,
  loopMul: 3.0,
  squeeze: 2.0,
  gap: 2.0,
});

/**
 * b.data 칸 (GY 밖): gy_I 둘레 길의 I · gy_s 머리의 둘레 길 위 자리(둘레 비율) · gy_bandAt 다음 띠를 까는 때 ·
 * gy_bandEnd 지금 띠가 꺼지는 때 · gy_bandWait 1 이면 다음 띠는 전조 1.5초
 */
export const D = Object.freeze({ I: 'gy_I', s: 'gy_s', bandAt: 'gy_bandAt', bandEnd: 'gy_bandEnd', bandWait: 'gy_bandWait' });

// ── 둘레 길 ────────────────────────────────────────────────────────────────

/** 둥근 네모. hx · hy 반폭, rc 모서리 반지름, L 둘레. 길이 매개는 오른쪽 가운데에서 위로(시곗바늘 반대로) 잰다 */
export interface Loop {
  hx: number;
  hy: number;
  rc: number;
  L: number;
  parts: readonly number[];
}

export function iMax(arena: Arena): number {
  return Math.max(LOOP.start, Math.min(arena.w, arena.h) / 2 - LOOP.wallGap);
}

export function loopOf(arena: Arena, I: number): Loop {
  const hx = Math.max(40, arena.w / 2 - I);
  const hy = Math.max(40, arena.h / 2 - I);
  const rc = Math.min(LOOP.corner, hx, hy);
  const a = hx - rc;
  const c = hy - rc;
  const q = (Math.PI * rc) / 2;
  const parts = [c, q, 2 * a, q, 2 * c, q, 2 * a, q, c];
  let L = 0;
  for (const p of parts) L += p;
  return { hx, hy, rc, L, parts };
}

/** 길이 s(둘레를 넘으면 돈다)의 점 */
export function loopAt(lp: Loop, s: number): { x: number; y: number } {
  const { hx, hy, rc, L, parts } = lp;
  const a = hx - rc;
  const c = hy - rc;
  let t = ((s % L) + L) % L;
  let i = 0;
  while (i < parts.length - 1 && t > (parts[i] ?? 0)) {
    t -= parts[i] ?? 0;
    i++;
  }
  switch (i) {
    case 0:
      return { x: hx, y: -t };
    case 1: {
      const th = -t / rc;
      return { x: a + rc * Math.cos(th), y: -c + rc * Math.sin(th) };
    }
    case 2:
      return { x: a - t, y: -hy };
    case 3: {
      const th = -Math.PI / 2 - t / rc;
      return { x: -a + rc * Math.cos(th), y: -c + rc * Math.sin(th) };
    }
    case 4:
      return { x: -hx, y: -c + t };
    case 5: {
      const th = Math.PI - t / rc;
      return { x: -a + rc * Math.cos(th), y: c + rc * Math.sin(th) };
    }
    case 6:
      return { x: -a + t, y: hy };
    case 7: {
      const th = Math.PI / 2 - t / rc;
      return { x: a + rc * Math.cos(th), y: c + rc * Math.sin(th) };
    }
    default:
      return { x: hx, y: c - t };
  }
}

function dist2(lp: Loop, s: number, x: number, y: number): number {
  const p = loopAt(lp, s);
  return (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
}

/** (x, y) 에서 가장 가까운 둘레 길의 길이 매개. hint 를 주면 그 둘레에서 먼저 찾는다 */
export function nearestS(lp: Loop, x: number, y: number, hint?: number): number {
  let best = 0;
  let bd = Infinity;
  if (hint !== undefined) {
    for (let s = hint - 160; s <= hint + 160; s += 8) {
      const d = dist2(lp, s, x, y);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
  }
  if (hint === undefined || bd > 80 * 80) {
    bd = Infinity;
    for (let s = 0; s < lp.L; s += 12) {
      const d = dist2(lp, s, x, y);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
  }
  for (let s = best - 8; s <= best + 8; s += 1) {
    const d = dist2(lp, s, x, y);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return ((best % lp.L) + lp.L) % lp.L;
}

function insetOf(ctx: BossCtx): number {
  const I = ctx.boss.data[D.I] ?? LOOP.start;
  return Math.min(iMax(ctx.arena), Math.max(LOOP.start, I));
}

/** I 를 바꾼다. 커지면 다음 이어 깔기의 첫 장이 전조 1.5초다(곧바로 깐다) */
function setInset(ctx: BossCtx, I: number): void {
  const d = ctx.boss.data;
  const was = insetOf(ctx);
  const now = Math.min(iMax(ctx.arena), Math.max(LOOP.start, I));
  d[D.I] = now;
  if (now > was + 1e-6) {
    d[D.bandWait] = 1;
    delete d[D.bandAt];
  }
}

function loopNow(ctx: BossCtx): Loop {
  return loopOf(ctx.arena, insetOf(ctx));
}

/** 머리의 둘레 길 위 자리(길이 매개). 적어 둔 자리 둘레에서 찾는다 */
function here(ctx: BossCtx, lp: Loop): number {
  const b = ctx.boss;
  const u = b.data[D.s];
  const s = nearestS(lp, b.x, b.y, u !== undefined ? u * lp.L : undefined);
  b.data[D.s] = s / lp.L;
  return s;
}

// ── 늘 도는 일 ─────────────────────────────────────────────────────────────

/**
 * 이음매: 앞 장이 꺼지는 틱과 뒷 장이 켜지는 틱이 소수점 끝자리 때문에 한 틱 어긋나지 않게 둘 다 이만큼 당긴다
 * (앞 장은 그 틱에 꺼지고 뒷 장은 그 틱에 켜진다. 겹치는 틱도, 비는 틱도 없다)
 */
const SEAM = 1e-6;

/** 조인 땅 네 장 */
function layBand(ctx: BossCtx, I: number, delay: number): void {
  const T = I - BAND.inner;
  if (T < 10) return;
  const { w, h } = ctx.arena;
  const lay = (x: number, y: number, rw: number, rh: number): void => {
    ctx.zone(null, {
      x,
      y,
      shape: { kind: 'rect', w: rw, h: rh },
      visual: 'shadow',
      delay,
      duration: BAND.period - SEAM,
      tick: BAND.tick,
      damage: BAND.damage,
      slow: BAND.slow,
      // 계룡이 늘어져도 조인 땅은 제 수명대로 걷힌다
      outlive: true,
    });
  };
  lay(0, -h / 2 + T / 2, w, T);
  lay(0, h / 2 - T / 2, w, T);
  lay(-w / 2 + T / 2, 0, T, h - 2 * T);
  lay(w / 2 - T / 2, 0, T, h - 2 * T);
}

/**
 * 이어 깔기: 앞 장이 꺼지는 틱에 뒷 장이 켜진다. 뒷 장은 early 만큼 일찍 깔고 전조를 앞 장이 꺼지는 때까지로 잡는다
 * (무늬 사이의 쉼 0.05초에는 스크립트가 돌지 않으니, 그 틱들에 깔 차례가 걸려도 틈이 나지 않게).
 * I 가 커지면 첫 장은 전조 1.5초다.
 */
function band(ctx: BossCtx): void {
  const d = ctx.boss.data;
  const at = d[D.bandAt];
  if (at !== undefined && ctx.time < at - 1e-6) return;
  const end = d[D.bandEnd];
  let delay: number = BAND.delay;
  if (d[D.bandWait] === 1) delay = BAND.first;
  else if (end !== undefined) delay = Math.max(BAND.delay, end - ctx.time - SEAM);
  d[D.bandWait] = 0;
  layBand(ctx, insetOf(ctx), delay);
  const on = ctx.time + delay;
  d[D.bandEnd] = on + BAND.period;
  d[D.bandAt] = on + BAND.period - BAND.delay - BAND.early;
}

/** 틱마다: 발자취를 적고 조인 땅을 잇는다 */
function upkeep(ctx: BossCtx): void {
  track(ctx.boss);
  band(ctx);
}

/** 무늬 · enter 를 틱마다 upkeep 과 함께 돌린다 */
function kept(ctx: BossCtx, gen: Script): Script {
  return step(gen, () => upkeep(ctx));
}

// ── 몸 ─────────────────────────────────────────────────────────────────────

/** 산 마디 전부 */
export function segments(world: WorldView): Enemy[] {
  const out: Enemy[] = [];
  for (const e of world.enemies) if (!e.dead && e.defId === 'ttari' && e.data[TT.k] !== undefined) out.push(e);
  return out;
}

/** 꼬리: 번호가 가장 큰 산 마디 */
export function tailOf(world: WorldView): Enemy | null {
  let best: Enemy | null = null;
  for (const e of segments(world)) if (best === null || (e.data[TT.k] ?? 0) > (best.data[TT.k] ?? 0)) best = e;
  return best;
}

/** 머리가 번호 5 이상인 산 마디와 78 안에 있는가 */
function biting(ctx: BossCtx): boolean {
  const b = ctx.boss;
  for (const e of segments(ctx.world)) {
    if ((e.data[TT.k] ?? 0) < BITE.from) continue;
    if (Math.hypot(e.x - b.x, e.y - b.y) < BITE.reach) return true;
  }
  return false;
}

/** 빈 번호의 마디를 발자취 위에 0.05초 간격으로 돋운다 */
function* sprout(ctx: BossCtx): Script {
  const b = ctx.boss;
  const have = new Set<number>();
  for (const e of segments(ctx.world)) have.add(e.data[TT.k] ?? -1);
  for (let k = 0; k < BODY.count; k++) {
    if (have.has(k)) continue;
    const p = pathAt(b, segDist(k));
    const e = ctx.spawn('ttari', p.x, p.y, { spawnT: 0.6 });
    if (e !== null) e.data[TT.k] = k;
    yield* hold(ctx, 0.05);
  }
}

// ── 걸음 ───────────────────────────────────────────────────────────────────

/** 바라보는 쪽만 x 로 돌린다(걷지 않는다). 거의 곧게 위아래로 갈 때는 돌리지 않는다(틱마다 뒤집히지 않게) */
function face(ctx: BossCtx, x: number): void {
  const dx = x - ctx.boss.x;
  if (Math.abs(dx) > 2) ctx.lockFacing(ctx.boss, 0, dx > 0 ? 1 : -1);
}

/** (x, y) 쪽으로 이번 틱을 걷는다. 지나치지 않게 그 자리에 꼭 맞춰 선다(배율은 most 까지) */
function ride(ctx: BossCtx, x: number, y: number, most: number): void {
  const b = ctx.boss;
  face(ctx, x);
  const d = Math.hypot(x - b.x, y - b.y);
  const stepLen = Math.max(1, b.def.speed * DT);
  ctx.moveToward(b, x, y, Math.min(most, d / stepLen));
  if (b.anim !== 'walk') ctx.setAnim(b, 'walk');
}

function phaseMul(ctx: BossCtx): number {
  return PHASE_MUL[Math.min(PHASE_MUL.length - 1, ctx.phase)] ?? 1;
}

/** 쉼: 둘레 길을 sec 초 돈다. 0.5초 동안 20 도 못 갔으면 220 앞으로 넘어간다 */
function* circling(ctx: BossCtx, sec: number): Script {
  const b = ctx.boss;
  const mul = LOOP.mul * phaseMul(ctx);
  const ticks = Math.round(sec / DT);
  const every = Math.round(HOP.every / DT);
  let cx = b.x;
  let cy = b.y;
  for (let n = 1; n <= ticks; n++) {
    const lp = loopNow(ctx);
    const s = here(ctx, lp);
    const p = loopAt(lp, s + LOOP.lead);
    face(ctx, p.x);
    ctx.moveToward(b, p.x, p.y, mul);
    if (b.anim !== 'walk') ctx.setAnim(b, 'walk');
    if (n % every === 0) {
      if (Math.hypot(b.x - cx, b.y - cy) < HOP.stuck) {
        const q = loopAt(lp, s + HOP.ahead);
        yield* ctx.leap(q.x, q.y, { airtime: HOP.airtime, radius: HOP.radius, damage: HOP.damage });
        b.data[D.s] = nearestS(lp, b.x, b.y) / lp.L;
      }
      cx = b.x;
      cy = b.y;
    }
    yield 0;
  }
  ctx.stop(b);
  ctx.setAnim(b, 'idle');
}

function rest(ctx: BossCtx): number {
  return ctx.rng.range(REST[0], REST[1]);
}

/** 돌진을 한 틱씩 돌리다 stop() 이 참이면 그 틱에 끊는다. 끊었으면 true */
function* drive(gen: Script, stop: () => boolean): Generator<number, boolean, void> {
  let r = gen.next();
  while (r.done !== true) {
    let wait = r.value;
    do {
      if (stop()) {
        gen.return();
        return true;
      }
      yield 0;
      wait -= DT;
    } while (wait > 1e-6);
    r = gen.next();
  }
  return false;
}

/** 머리에서 angle 로 곧게 가면 둘레 길(네모로 본다)의 맞은편에 닿는 거리 */
function crossLen(ctx: BossCtx, angle: number): number {
  const b = ctx.boss;
  const lp = loopNow(ctx);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let t = Infinity;
  if (dx > 1e-6) t = Math.min(t, (lp.hx - b.x) / dx);
  else if (dx < -1e-6) t = Math.min(t, (-lp.hx - b.x) / dx);
  if (dy > 1e-6) t = Math.min(t, (lp.hy - b.y) / dy);
  else if (dy < -1e-6) t = Math.min(t, (-lp.hy - b.y) / dy);
  return Math.min(CROSS.max, Math.max(CROSS.min, t));
}

// ── 무늬 ───────────────────────────────────────────────────────────────────

/** 불 뿜기: 서서 표적 쪽으로 돈다 → windup 0.7초 → 부채꼴 불(전조 0.8). 단계 1 은 0.4초 간격으로 둘 더, 단계 2 는 셋 더 쓴다 */
function* bulppumgi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  const t0 = ctx.target(b);
  if (t0 !== null) face(ctx, t0.x);
  ctx.setAnim(b, 'windup');
  yield* hold(ctx, FIRE.windup, (t) => {
    ctx.stop(b);
    if (beat(t, 0.25)) ctx.fx('ember', b.x + b.facing * b.radius * 0.6, b.y - b.radius * 0.3, { s: 0.6 });
  });
  const a = ctx.aim(b);
  const more = ctx.phase >= 2 ? 3 : ctx.phase >= 1 ? 2 : 0;
  // 표적이 걷는 쪽: 겨눈 방향에 견준 표적 걸음의 옆
  const tg = ctx.target(b);
  let side = ctx.rng.chance(0.5) ? 1 : -1;
  if (tg !== null) {
    const cr = Math.cos(a) * tg.vy - Math.sin(a) * tg.vx;
    if (Math.abs(cr) > 20) side = cr > 0 ? 1 : -1;
  }
  const x0 = b.x;
  const y0 = b.y;
  let laid = 0;
  yield* hold(ctx, more * FIRE.every + FIRE.delay + 0.15, (t) => {
    ctx.stop(b);
    while (laid <= more && t >= laid * FIRE.every - 1e-6) {
      const ang = a + side * FIRE.sweep * laid;
      ctx.zone(b, { x: x0, y: y0, angle: ang, shape: { kind: 'cone', r: FIRE.r, arc: FIRE.arc }, visual: 'fire', delay: FIRE.delay, duration: 0, damage: FIRE.damage });
      laid++;
    }
    if (t >= FIRE.delay - 1e-6) {
      if (b.anim !== 'attack') ctx.setAnim(b, 'attack');
      if (beat(t - FIRE.delay, FIRE.every)) ctx.fx('ember', b.x + b.facing * b.radius, b.y - b.radius * 0.2, { s: 1.2 });
    }
  });
  ctx.setAnim(b, 'idle');
  yield* circling(ctx, rest(ctx));
}

/** 가로지르기: 표적을 지나 맞은편 둘레 길까지 달린다. 제 몸(번호 5 이상)을 물면 끊고 틈 2.0초. 단계 2 는 0.4초 뒤 한 번 더 */
function* garojireugi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  const n = ctx.phase >= 2 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    if (i > 0) yield* hold(ctx, CROSS.again, () => ctx.stop(b));
    const a = ctx.aim(b);
    const dist = crossLen(ctx, a);
    const o = { windup: i === 0 ? CROSS.windup : CROSS.windup2, speed: CROSS.speed, dist, damage: CROSS.damage, width: CROSS.width };
    const bit = yield* drive(ctx.charge(a, o), () => b.anim === 'attack' && biting(ctx));
    if (bit) {
      ctx.stop(b);
      ctx.fx('shake', b.x, b.y, { s: 0.4 });
      ctx.fx('feathers', b.x, b.y, { n: 14, c: P.henRust });
      ctx.fx('sfx', b.x, b.y, { str: 'squawk' });
      yield* daze(ctx, BITE.gap, MY_TAIL);
      break;
    }
  }
  b.data[D.s] = nearestS(loopNow(ctx), b.x, b.y) / loopNow(ctx).L;
  yield* circling(ctx, rest(ctx));
}

/** 비늘 비: 짝수 마디가 0.5초 뒤, 홀수 마디가 1.2초 뒤 한 발씩(단계 2 는 표적을 겨눈다). 그동안 머리는 둘레 길을 돈다 */
function* binulbi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const d = b.data;
  for (let k = 0; k < BODY.count; k++) d[`${GY.scale}${k}`] = ctx.time + (k % 2 === 0 ? RAIN.even : RAIN.odd);
  d[GY.scaleMode] = ctx.phase >= 2 ? 1 : 0;
  yield* circling(ctx, RAIN.odd + 0.1 + rest(ctx));
}

/** 꼬리에서 표적 쪽으로 채찍 선(셋, 단계 2 다섯). 꼬리 마디가 전조 동안 windup 이다 */
function whip(ctx: BossCtx, tail: Enemy, tx: number, ty: number): void {
  const b = ctx.boss;
  const a = Math.atan2(ty - tail.y, tx - tail.x);
  const fan = ctx.phase >= 2 ? [-0.6, -0.3, 0, 0.3, 0.6] : [-0.3, 0, 0.3];
  for (const o of fan) {
    ctx.zone(b, {
      x: tail.x,
      y: tail.y,
      angle: a + o,
      shape: { kind: 'line', len: WHIP.len, width: WHIP.width },
      visual: 'slam',
      delay: WHIP.delay,
      duration: 0,
      damage: WHIP.damage,
    });
  }
  b.data[GY.whipK] = tail.data[TT.k] ?? -1;
  b.data[GY.whipAt] = ctx.time + WHIP.delay;
  ctx.fx('sfx', tail.x, tail.y, { str: 'swish' });
}

/** 꼬리 채찍 대신: 머리에서 표적까지 d 에 맞는 무늬를 무늬 표의 무게(불 뿜기 3 · 가로지르기 2 · 비늘 비 2)로 고른다 */
function* instead(ctx: BossCtx, d: number): Script {
  const runs: ((c: BossCtx) => Script)[] = [binulbi];
  const weights = [2];
  if (d <= WHIP.instead) {
    runs.push(bulppumgi);
    weights.push(3);
  }
  if (d >= 300 && d <= 1600) {
    runs.push(garojireugi);
    weights.push(2);
  }
  yield* ctx.rng.weighted(runs, weights)(ctx);
}

/**
 * 꼬리 채찍: 꼬리가 표적에서 800 안일 때. 머리는 선이 터질 때까지 서 있다 → 0.6초 돈다.
 * 꼬리가 멀면 차례를 그냥 흘려보내지 않는다: 표적과의 거리가 맞는 다른 무늬(불 뿜기 · 가로지르기 · 비늘 비)를 표의 무게대로 골라 친다
 */
function* kkorichaejjik(ctx: BossCtx): Script {
  const b = ctx.boss;
  const tail = tailOf(ctx.world);
  const t = ctx.target(b);
  if (tail === null || t === null || Math.hypot(tail.x - t.x, tail.y - t.y) > WHIP.reach) {
    yield* instead(ctx, t === null ? Infinity : Math.hypot(t.x - b.x, t.y - b.y));
    return;
  }
  ctx.stop(b);
  ctx.setAnim(b, 'idle');
  whip(ctx, tail, t.x, t.y);
  yield* hold(ctx, WHIP.delay, () => ctx.stop(b));
  yield* circling(ctx, WHIP.rest);
}

/** 용울음: 머리가 선다(몸도 선다). 울면서 3.0초에 꼬리 채찍. 끊기면 I −120 + 틈 1.2초, 다 울면 I +120 */
function* yongureum(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.bark(COIL_UP);
  let whipped = false;
  let choked = false;
  const done = yield* step(ctx.crow({ charge: CROW.charge, damage: CROW.damage, radius: CROW.radius, cut: CROW.cut }), (t) => {
    ctx.stop(b);
    // 끊긴 그 틱에(엔진이 stun 으로 비틀거리게 한다) 똬리를 한 칸 풀고 말한다
    if (!choked && b.anim === 'stun') {
      choked = true;
      setInset(ctx, insetOf(ctx) - LOOP.crow);
      ctx.bark(CHOKED);
    }
    if (whipped || t < CROW.whipAt - 1e-6 || b.anim !== 'crow') return;
    whipped = true;
    const tail = tailOf(ctx.world);
    const tg = ctx.target(b);
    if (tail !== null && tg !== null) whip(ctx, tail, tg.x, tg.y);
  });
  if (done) {
    setInset(ctx, insetOf(ctx) + LOOP.crow);
    ctx.bark(TIGHTER);
  } else {
    if (!choked) {
      setInset(ctx, insetOf(ctx) - LOOP.crow);
      ctx.bark(CHOKED);
    }
    yield* daze(ctx, CROW.gap);
  }
  yield* circling(ctx, rest(ctx));
}

/**
 * 옭아매기: T(표적 자리를 조인 땅에서 380 안쪽으로 당긴 점)에 전조 고리 → 머리가 T 에서 300 떨어진 점으로 가서(2초 안)
 * T 둘레를 한 바퀴(5.2초) 돈다 → 반지름 300 → 160 으로 2.0초 감아 든다 → 틈 2.0초(어지럽다). 산 마디가 14 아래면 돌기만 한다.
 */
function* olgamaegi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const t = ctx.target(b);
  if (t === null || segments(ctx.world).length < WRAP.need) {
    yield* circling(ctx, WHIP.rest);
    return;
  }
  const I = insetOf(ctx);
  const { w, h } = ctx.arena;
  const limX = Math.max(0, w / 2 - (I - BAND.inner) - WRAP.margin);
  const limY = Math.max(0, h / 2 - (I - BAND.inner) - WRAP.margin);
  const tx = Math.max(-limX, Math.min(limX, t.x));
  const ty = Math.max(-limY, Math.min(limY, t.y));
  let th = Math.atan2(b.y - ty, b.x - tx);
  const sx = tx + Math.cos(th) * WRAP.r;
  const sy = ty + Math.sin(th) * WRAP.r;
  const approach = Math.min(WRAP.approachMax, Math.hypot(sx - b.x, sy - b.y) / (b.def.speed * WRAP.approachMul));
  ctx.zone(b, {
    x: tx,
    y: ty,
    shape: { kind: 'ring', r: WRAP.ringR, width: WRAP.ringW },
    visual: 'telegraph',
    delay: approach + WRAP.loop + 0.6,
    duration: 0,
    damage: 0,
  });
  yield* ctx.moveTo(sx, sy, WRAP.approachMul, WRAP.approachMax);
  th = Math.atan2(b.y - ty, b.x - tx);
  // 시곗바늘 반대로(둘레 길과 같은 쪽) 한 바퀴
  const omega = (Math.PI * 2) / WRAP.loop;
  const most = WRAP.loopMul * 1.5;
  yield* hold(ctx, WRAP.loop, () => {
    th -= omega * DT;
    ride(ctx, tx + Math.cos(th) * WRAP.r, ty + Math.sin(th) * WRAP.r, most);
  });
  yield* hold(ctx, WRAP.squeeze, (el) => {
    th -= omega * DT;
    const r = WRAP.r - (WRAP.r - WRAP.inner) * Math.min(1, (el + DT) / WRAP.squeeze);
    ride(ctx, tx + Math.cos(th) * r, ty + Math.sin(th) * r, most);
  });
  ctx.stop(b);
  yield* daze(ctx, WRAP.gap, DIZZY);
  yield* circling(ctx, rest(ctx));
}

/** 엔진이 쓸 무늬가 없을 때 끼는 쉼: 둘레 길을 돈다 */
function* dulle(ctx: BossCtx): Script {
  yield* circling(ctx, rest(ctx));
}

// ── 단계 ───────────────────────────────────────────────────────────────────

/**
 * 단계 0 (2.4초): 머리가 둘레 길의 가장 가까운 점으로 간다 → 그 뒤 길(이미 돌아온 길로 깐다) 위에 마디 스물넷이
 * 0.05초 간격으로 돋는다 → 마지막 틱에 조인 땅을 전조 1.5초로 처음 깐다.
 */
function* coil(ctx: BossCtx): Script {
  const b = ctx.boss;
  const t0 = ctx.time;
  b.data[D.I] = LOOP.start;
  const lp = loopNow(ctx);
  const s0 = nearestS(lp, b.x, b.y);
  const p0 = loopAt(lp, s0);
  yield* step(ctx.moveTo(p0.x, p0.y, LOOP.mul, 1.0), () => track(b));
  ctx.stop(b);
  ctx.setAnim(b, 'idle');
  b.data[D.s] = s0 / lp.L;
  const back: Array<{ x: number; y: number }> = [];
  const span = segDist(BODY.count) + 100;
  for (let j = Math.ceil(span / 8); j >= 1; j--) back.push(loopAt(lp, s0 - 8 * j));
  seedPath(b, back);
  yield* sprout(ctx);
  yield* hold(ctx, Math.max(DT, 2.4 - DT - (ctx.time - t0)), () => ctx.stop(b));
  b.data[D.bandWait] = 1;
  delete b.data[D.bandAt];
  band(ctx);
}

/** 단계 1 · 2 (2.2초): 고개를 쳐든다(hurt 0.6초) + 흔들림 → 빈 마디가 돋는다 → I += 80 + bark */
function* tighten(ctx: BossCtx): Script {
  const b = ctx.boss;
  const t0 = ctx.time;
  ctx.stop(b);
  ctx.setAnim(b, 'hurt');
  ctx.fx('shake', b.x, b.y, { s: 0.3 });
  ctx.fx('sfx', b.x, b.y, { str: 'bawk_big' });
  yield* hold(ctx, 0.6, () => ctx.stop(b));
  ctx.setAnim(b, 'idle');
  yield* sprout(ctx);
  setInset(ctx, insetOf(ctx) + LOOP.phase);
  ctx.bark(TIGHTER);
  yield* hold(ctx, Math.max(DT, 2.2 - (ctx.time - t0)), () => ctx.stop(b));
}

/** 쓰러짐(3.3초): 머리가 늘어진다 → 꼬리부터 마디가 0.08초 간격으로 내려앉는다(마디마다 흙먼지) → 머리가 땅에 잠긴다(0.9초) */
function* unwind(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'stun');
  ctx.fx('sfx', b.x, b.y, { str: 'bawk_big' });
  const segs = segments(ctx.world).sort((p, q) => (q.data[TT.k] ?? 0) - (p.data[TT.k] ?? 0));
  let used = 0;
  for (const s of segs) {
    ctx.fx('dust', s.x, s.y, { s: 1.1 });
    yield 0.08;
    used += 0.08;
  }
  yield Math.max(0.1, 2.4 - used);
  yield* sinkAway(ctx);
}

function pat(id: string, weight: number, cooldown: number, range: [number, number] | undefined, run: (ctx: BossCtx) => Script): BossPattern {
  const wrapped = (ctx: BossCtx): Script => kept(ctx, run(ctx));
  return range === undefined ? { id, weight, cooldown, run: wrapped } : { id, weight, cooldown, range, run: wrapped };
}

const base = (crowCd: number): BossPattern[] => [
  pat('bulppumgi', 3, 3, [0, 1000], bulppumgi),
  pat('garojireugi', 2, 7, [300, 1600], garojireugi),
  pat('binulbi', 2, 6, undefined, binulbi),
  pat('kkorichaejjik', 2, 5, undefined, kkorichaejjik),
  pat('yongureum', 1, crowCd, undefined, yongureum),
  pat('dulle', 0.01, 0, undefined, dulle),
];

const OLGA1 = pat('olgamaegi', 2, 14, [0, 900], olgamaegi);
const OLGA2 = pat('olgamaegi', 2, 14, [0, 900], olgamaegi);

function phase2(): BossPattern[] {
  const list = base(14);
  const crow = list.find((p) => p.id === 'yongureum');
  list.push(OLGA2);
  return ahead((c) => (first(c) && crow !== undefined ? crow : null), list);
}

export default defineBoss({
  id: 'gyeryong',
  name: { ko: '계룡' },
  title: { ko: '뿌리를 감은 닭' },
  act: 5,
  look: {
    body: 'serpent',
    size: 150,
    palette: { body: P.henRust, wing: P.henBrown, tail: P.henRust, mark: P.persimmon, comb: P.cinnabar },
    comb: 'crown',
    wattle: true,
    tail: 'none',
    eye: 'glow',
    beak: 'hook',
    pattern: 'laced',
    aura: { kind: 'glow', color: P.persimmon },
    gait: 0.6,
  },
  overlay: 'gyeryong',
  hp: 5600,
  speed: 120,
  radius: 40,
  touch: 16,
  resist: { fire: 0.6, frost: 1.3 },
  theme: 3,
  bar: { paper: P.paperShade, ink: P.henRust, seal: '용', edge: 'ink' },
  intro: [{ ko: '닭 머리에 몸이 끝도 없이 길다.' }, { ko: '뿌리를 감은 채 마당을 돈다.' }],
  outro: { ko: '똬리가 풀렸다. 마당이 도로 넓다.' },
  blurb: { ko: '몸으로 마당을 감아 조인다. 마디는 끊긴다.' },
  lore: [
    { ko: '부상의 뿌리를 감고 자다가 자정의 울음에 깼다.' },
    { ko: '제 몸을 넘어 달려들면 제 꼬리를 문다.' },
    { ko: '울음을 끊으면 똬리가 한 칸 풀린다.' },
  ],
  phases: [
    {
      until: 0.66,
      enter: coil,
      patterns: base(18),
      rest: [0.05, 0.05],
      move: { kind: 'static' },
    },
    {
      until: 0.33,
      enter: (ctx) => kept(ctx, tighten(ctx)),
      patterns: ahead((c) => (first(c) ? OLGA1 : null), [...base(18), OLGA1]),
      rest: [0.05, 0.05],
      move: { kind: 'static' },
      speedMul: 1.15,
    },
    {
      until: 0,
      enter: (ctx) => kept(ctx, tighten(ctx)),
      patterns: phase2(),
      rest: [0.05, 0.05],
      move: { kind: 'static' },
      speedMul: 1.25,
    },
  ],
  death: unwind,
});
