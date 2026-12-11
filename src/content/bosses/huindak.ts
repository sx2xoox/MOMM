import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import type { BossCtx, BossPattern, LText, Script } from '@/sim/types';
import { SINK_T, answered, beat, daze, first, hold, mates, rushed, step } from './_kit';

/**
 * 흰닭 — 사경의 우두머리, 계림의 흰 닭 (docs/plan/bosses.md 8장). 길 읽기다.
 *  고유 규칙 「깃보라 띠」: 제 깃을 날려 싸움터를 띠로 가른다(rect 3400 × H, 주기 500, 바람 · 피해 4 · 둔화 0.3).
 *  띠 안은 느리고 아프고, 띠 사이가 길이다. 띠의 남은 수명이 다해 가면 깃보라가 우선 무늬로 나와 다른 각도(±π/4)로
 *  새 띠를 깐다. 옛 띠가 꺼지는 틱에 새 띠가 켜진다. 그동안 "지금도 길이고 다음에도 길인 자리"가 마름모로 보인다.
 *  무늬는 띠가 꺼지기 전에 깃보라가 나올 수 있는 것만 고른다(무늬마다 걸리는 시간을 적어 둔다). 그래도 무늬가 길어져
 *  띠가 꺼지려 하면 바람이 저절로 바뀐다(깃이 흩날리고 새 띠가 깔린다). 띠는 싸움 내내 끊기지 않는다.
 *  숨기: 무늬가 끝나면 가장 가까운 띠 한가운데로 들어가 무적으로 숨는다. 다음 무늬를 시작하며 깃을 털고 나온다.
 *  깃보라와 눈울음 동안은 숨지 않는다. 띠가 없거나 곧 꺼지면 숨지 않는다. 숨은 띠가 꺼지면 드러난다.
 *  단계 0 (체력 60% 까지): 첫 무늬 깃보라. 깃보라 · 길 쓸기 · 깃살 · 회오리 · 흰 것들. 띠 200 · 길 300 · 수명 12.
 *  단계 1 (25% 까지): 꼬리깃을 턴다. 첫 무늬 눈울음. 눈울음 · 옆 가지가 더해진다. 띠 240 · 길 260 · 수명 10.
 *  단계 2: 깃이 한꺼번에 빠져 날린다. 두 방향 띠(길이 한 변 320 의 칸이 된다). 길 쓸기 · 깃살은 가로 길과 세로 길을 번갈아 쓴다.
 * 덧그림(rigs/bosses/huindak)이 읽는 신호: under 발밑에서 도는 깃 · windup 두 날개를 펴 몸을 가린다(깃보라의 틈) ·
 * crow 목을 젖히고 게이지만큼 깃이 솟는다 · stun 깃이 축 처진다 · hurt 꼬리깃을 턴다 · 단계 1 헝클어진 꼬리와 기운 볏 ·
 * 단계 2 깃이 반쯤 빠진 몸.
 */

const SHIFT: LText = { ko: '바람이 바뀐다.' };
const MY_PATH: LText = { ko: '거기는 내 길이다.' };
const FROZEN: LText = { ko: '목이 얼었다.' };
const BRANCH: LText = { ko: '옆 가지도 울어라.' };
const PLUCKED: LText = { ko: '깃을 함부로 뽑는구나.' };

/** 단계별 띠: 두께 H · 수명 L(전조 1.5초를 넣은 길이) */
const BANDS = [
  { h: 200, life: 12 },
  { h: 240, life: 10 },
  { h: 180, life: 9 },
] as const;
/** 띠의 주기(띠 한가운데에서 다음 띠 한가운데까지). 길 너비 = 주기 − H */
const PERIOD = 500;
const BAND_LEN = 3400;
const BAND_TELL = 1.5;
const BAND_HURT = Object.freeze({ tick: 0.5, damage: 2, slow: 0.3 });
/** 무늬가 끝나고 다음 무늬가 시작되기까지(엔진의 쉼 0.05 와 한 틱) */
const SEAM = 0.1;
/** 숨으러 걸어 들어가는 시간의 윗값 */
const HIDE_WALK = 1.2;
/** 숨어서 쉬는 시간(단계별) */
const HIDE_REST: ReadonlyArray<readonly [number, number]> = [
  [0.7, 1.2],
  [0.5, 0.9],
  [0.3, 0.6],
];
const SWEEP = Object.freeze({ reach: 700, windup: 0.8, speed: 600, dist: 1300, damage: 12, width: 150, gap: 1.0 });
/**
 * 깃살 줄. step 은 살깃 사이(맞는 둘레 6 + 밤손님 5 의 두 배보다 좁아 줄 사이로는 못 지난다) · spill 은 길 밖 띠까지 막는 너비 ·
 * gap 은 빈 칸 너비 · rows 는 단계별 줄 수
 */
const QUILL = Object.freeze({ reach: 560, layers: [60, -110] as const, step: 20, spill: 80, gap: 64, rows: [3, 3, 4] as const, rowGap: 0.55, damage: 6, settle: 0.8 });
const GUST = Object.freeze({ reach: 600, speed: 120, damage: 10, life: 7, gap: 0.8 });
/**
 * 깃 세우기(조율 4차): 무늬를 고를 때, 지난번 고른 뒤로(since 초 넘게) 1초에 최대 체력의 rate 넘게 깎였으면 숨지 않고
 * 되받는다. 깃을 곤두세우고(raise 초) 표적 쪽으로 솜깃 뭉치 벽을 rows 번(단계별) 턴다. 벽은 count 뭉치에 gap 칸이 빈다
 */
const RUFFLE = Object.freeze({ rate: 0.02, since: 2, rest: 4, chain: 2, raise: 0.6, count: 9, gap: 2, speed: 150, damage: 5, every: 0.6, rows: [2, 3, 3] as const });

// b.data 칸: 띠 두 벌(hd_a 지금/다음, hd_b 앞의 것) 마다 phi · off · h · two · on · until
// hd_hidden 숨어 있다 · hd_alt 단계 2 의 길 방향 번갈이 · hd_cd:<단계>:<무늬> 재사용 · hd_gust 바람이 저절로 바뀐 횟수

interface BandSet {
  phi: number;
  off: number;
  h: number;
  two: boolean;
  on: number;
  until: number;
}

function readSet(d: Record<string, number>, tag: 'a' | 'b'): BandSet | null {
  const until = d[`hd_${tag}_until`];
  if (until === undefined) return null;
  return {
    phi: d[`hd_${tag}_phi`] ?? 0,
    off: d[`hd_${tag}_off`] ?? 0,
    h: d[`hd_${tag}_h`] ?? 200,
    two: d[`hd_${tag}_two`] === 1,
    on: d[`hd_${tag}_on`] ?? 0,
    until,
  };
}

function writeSet(d: Record<string, number>, tag: 'a' | 'b', s: BandSet): void {
  d[`hd_${tag}_phi`] = s.phi;
  d[`hd_${tag}_off`] = s.off;
  d[`hd_${tag}_h`] = s.h;
  d[`hd_${tag}_two`] = s.two ? 1 : 0;
  d[`hd_${tag}_on`] = s.on;
  d[`hd_${tag}_until`] = s.until;
}

/** time 에 켜져 있을 띠(없으면 null). 새 띠는 옛 띠가 꺼지는 틱에 켜지므로 둘이 겹치지 않는다 */
function setAt(ctx: BossCtx, time: number): BandSet | null {
  for (const tag of ['a', 'b'] as const) {
    const s = readSet(ctx.boss.data, tag);
    if (s !== null && time >= s.on && time < s.until) return s;
  }
  return null;
}

/** 지금 켜져 있는 띠(없으면 null) */
function liveBands(ctx: BossCtx): BandSet | null {
  return setAt(ctx, ctx.time);
}

/** 가장 늦게 깐 띠가 꺼지기까지 남은 초(깐 적이 없으면 0) */
function bandLeft(ctx: BossCtx): number {
  const s = readSet(ctx.boss.data, 'a');
  return s === null ? 0 : Math.max(0, s.until - ctx.time);
}

/** 깃보라가 나오기 전까지 쓸 수 있는 초: 가장 늦게 깐 띠가 꺼지기 전에 깃보라가 전조(1.5초)를 걸 수 있어야 한다 */
function room(ctx: BossCtx): number {
  return bandLeft(ctx) - BAND_TELL - SEAM;
}

/** 띠 무리의 방향들 */
function dirsOf(s: BandSet): number[] {
  return s.two ? [s.phi, s.phi + Math.PI / 2] : [s.phi];
}

/** 띠를 깐다. 앞의 띠가 아직 켜져 있으면 그것이 꺼지는 틱에 켜지도록 전조를 늘인다 */
function layBands(ctx: BossCtx, phi: number, off: number): void {
  const b = ctx.boss;
  const d = b.data;
  const cfg = BANDS[Math.min(ctx.phase, BANDS.length - 1)]!;
  const two = ctx.phase >= 2;
  // 틱 셈의 끝자리 오차로 한 틱 비지 않게, 새 띠는 옛 띠보다 아주 조금 먼저 켜지도록 잡는다
  const delay = Math.max(BAND_TELL, bandLeft(ctx)) - 1e-6;
  const old = readSet(d, 'a');
  if (old !== null) writeSet(d, 'b', old);
  const set: BandSet = { phi, off, h: cfg.h, two, on: ctx.time + delay, until: ctx.time + delay + cfg.life - BAND_TELL };
  writeSet(d, 'a', set);
  const reach = Math.hypot(ctx.arena.w / 2, ctx.arena.h / 2) + cfg.h;
  for (const a of dirsOf(set)) {
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    const k0 = Math.ceil((-reach - off) / PERIOD);
    const k1 = Math.floor((reach - off) / PERIOD);
    for (let k = k0; k <= k1; k++) {
      const s = off + k * PERIOD;
      ctx.zone(b, {
        x: nx * s,
        y: ny * s,
        angle: a,
        shape: { kind: 'rect', w: BAND_LEN, h: cfg.h },
        visual: 'wind',
        color: P.white,
        delay,
        duration: cfg.life - BAND_TELL,
        tick: BAND_HURT.tick,
        damage: BAND_HURT.damage,
        slow: BAND_HURT.slow,
        // 흰닭이 쓰러져도 띠는 제 수명대로 걷힌다(힘은 그때 멎는다)
        outlive: true,
      });
    }
  }
}

/** 새 바람: 앞의 각에서 ±π/4, 어긋남도 새로 */
function shiftWind(ctx: BossCtx): void {
  const prev = readSet(ctx.boss.data, 'a');
  const phi = prev === null ? ctx.rng.angle() : prev.phi + (ctx.rng.chance(0.5) ? 1 : -1) * (Math.PI / 4);
  layBands(ctx, phi, ctx.rng.range(0, PERIOD));
}

/**
 * 무늬가 길어져(울음이 늦게 끊겨 비틀거리는 동안 같은) 띠가 꺼지려는데 새 띠가 없으면, 바람이 저절로 바뀐다:
 * 깃이 흩날리고 새 띠가 깔린다(전조 1.5초 · 옛 띠가 꺼지는 틱에 켜진다). 깃보라가 아닌 무늬 동안 틱마다 부른다.
 */
function keepWind(ctx: BossCtx): void {
  const a = readSet(ctx.boss.data, 'a');
  if (a === null || a.on > ctx.time) return;
  // 한 틱 먼저 깔아야 전조(1.5초)가 옛 띠의 남은 수명 안에 든다
  if (a.until - ctx.time > BAND_TELL + ctx.dt + 1e-6) return;
  const b = ctx.boss;
  b.data.hd_gust = (b.data.hd_gust ?? 0) + 1;
  ctx.fx('feathers', b.x, b.y - 50, { n: 12, c: P.white });
  ctx.fx('sfx', b.x, b.y, { str: 'swish' });
  shiftWind(ctx);
}

function clampIn(ctx: BossCtx, x: number, y: number, margin: number): { x: number; y: number } {
  const hw = Math.max(0, ctx.arena.w / 2 - margin);
  const hh = Math.max(0, ctx.arena.h / 2 - margin);
  return { x: Math.max(-hw, Math.min(hw, x)), y: Math.max(-hh, Math.min(hh, y)) };
}

/** (x, y) 에서 가장 가까운 띠 한가운데(싸움터 안). 띠 무리 s 를 주지 않으면 지금 켜진 띠. 띠가 없으면 null */
function bandSpot(ctx: BossCtx, x: number, y: number, s: BandSet | null = liveBands(ctx)): { x: number; y: number } | null {
  if (s === null) return null;
  const m = ctx.boss.radius + 20;
  let best: { x: number; y: number } | null = null;
  let bd = Infinity;
  for (const a of dirsOf(s)) {
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    const at = x * nx + y * ny;
    const k = Math.round((at - s.off) / PERIOD);
    for (const kk of [k, k - 1, k + 1]) {
      const sc = s.off + kk * PERIOD;
      const p = clampIn(ctx, x + nx * (sc - at), y + ny * (sc - at), m);
      // 벽에 밀려 띠 밖으로 나갔으면 쓰지 않는다
      if (Math.abs(p.x * nx + p.y * ny - sc) > s.h / 2 - 10) continue;
      const dd = Math.hypot(p.x - x, p.y - y);
      if (dd < bd) {
        bd = dd;
        best = p;
      }
    }
  }
  return best;
}

/** (x, y) 가 켜진 띠 안인가 */
function inBand(ctx: BossCtx, x: number, y: number): boolean {
  const s = liveBands(ctx);
  if (s === null) return false;
  for (const a of dirsOf(s)) {
    const at = x * -Math.sin(a) + y * Math.cos(a) - s.off;
    const k = Math.round(at / PERIOD);
    if (Math.abs(at - k * PERIOD) <= s.h / 2) return true;
  }
  return false;
}

/** 깐 띠를 잊는다(단계가 바뀌면 엔진이 띠를 걷는다) */
function forgetBands(ctx: BossCtx): void {
  const d = ctx.boss.data;
  for (const k of Object.keys(d)) if (k.startsWith('hd_a_') || k.startsWith('hd_b_')) delete d[k];
}

/** 길 쓸기 · 깃살 · 회오리가 쓸 길 방향. 단계 2 는 가로 길과 세로 길을 번갈아 쓴다. 띠가 없으면 표적 쪽 */
function pathDir(ctx: BossCtx): { a: number; off: number } | null {
  const s = liveBands(ctx);
  if (s === null) return null;
  if (!s.two) return { a: s.phi, off: s.off };
  const d = ctx.boss.data;
  const k = d.hd_alt ?? 0;
  d.hd_alt = k + 1;
  return { a: s.phi + (k % 2 === 1 ? Math.PI / 2 : 0), off: s.off };
}

/**
 * 표적이 선 길을 따라 reach 떨어진 길 한가운데 자리와, 거기서 표적 쪽으로 길을 따라가는 각.
 * 길 양 끝 가운데 덜 막힌 쪽을 고른다. 띠가 없으면 우두머리 쪽에서 표적을 잇는 줄을 길로 친다.
 */
function pathEnd(ctx: BossCtx, reach: number): { x: number; y: number; angle: number } {
  const b = ctx.boss;
  const t = ctx.target(b);
  const tx = t !== null ? t.x : 0;
  const ty = t !== null ? t.y : 0;
  const m = b.radius + 10;
  const dir = pathDir(ctx);
  if (dir === null) {
    let a = Math.atan2(b.y - ty, b.x - tx);
    if (Math.hypot(b.x - tx, b.y - ty) < 1) a = 0;
    const p = clampIn(ctx, tx + Math.cos(a) * reach, ty + Math.sin(a) * reach, m);
    return { x: p.x, y: p.y, angle: Math.atan2(ty - p.y, tx - p.x) };
  }
  const ux = Math.cos(dir.a);
  const uy = Math.sin(dir.a);
  const nx = -uy;
  const ny = ux;
  const at = tx * nx + ty * ny;
  const k = Math.round((at - dir.off - PERIOD / 2) / PERIOD);
  const sp = dir.off + PERIOD / 2 + k * PERIOD;
  const along = tx * ux + ty * uy;
  let best = { x: 0, y: 0, angle: 0 };
  let room = -Infinity;
  for (const sg of [1, -1]) {
    const raw = { x: nx * sp + ux * (along + sg * reach), y: ny * sp + uy * (along + sg * reach) };
    const p = clampIn(ctx, raw.x, raw.y, m);
    const got = Math.abs((p.x - tx) * ux + (p.y - ty) * uy) - Math.hypot(raw.x - p.x, raw.y - p.y);
    if (got > room) {
      room = got;
      best = { x: p.x, y: p.y, angle: sg > 0 ? dir.a + Math.PI : dir.a };
    }
  }
  return best;
}

/** 숨어 있었으면 깃을 털고 나온다 */
function unhide(ctx: BossCtx): void {
  const b = ctx.boss;
  if (b.data.hd_hidden !== 1) return;
  b.data.hd_hidden = 0;
  ctx.setInvuln(false);
  ctx.fx('feathers', b.x, b.y - 40, { n: 10, c: P.white });
}

/** 켜진 띠 안에 섰으면 숨고(무적, 부적이 접힌다), 숨어 있던 띠가 꺼졌으면 드러난다 */
function cover(ctx: BossCtx): void {
  const b = ctx.boss;
  const inside = inBand(ctx, b.x, b.y);
  if (inside && b.data.hd_hidden !== 1) {
    ctx.setInvuln(true);
    b.data.hd_hidden = 1;
    ctx.fx('feathers', b.x, b.y - 40, { n: 6, c: P.white });
  } else if (!inside && b.data.hd_hidden === 1) unhide(ctx);
}

/**
 * 무늬 끝: 가장 가까운 띠 한가운데로 들어가(1.6배, 1.2초 안) 숨는다. 쉬는 동안 켜져 있을 띠를 고른다(깃보라가 막 깐 띠가
 * 곧 켜지면 그쪽으로 가서 켜지는 틱에 숨는다). 띠가 없거나 곧 꺼지면 숨지 않는다: 깃보라가 띠가 꺼지기 전에 나와야 한다.
 */
function* hide(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'idle');
  const budget = room(ctx);
  if (budget < 0.3) return;
  const r = HIDE_REST[Math.min(ctx.phase, HIDE_REST.length - 1)]!;
  const rest = ctx.rng.range(r[0], r[1]);
  const walk = Math.min(HIDE_WALK, budget * 0.6);
  const s = setAt(ctx, ctx.time + walk + rest / 2) ?? liveBands(ctx);
  const p = bandSpot(ctx, b.x, b.y, s);
  if (p !== null) yield* ctx.moveTo(p.x, p.y, 1.6, walk);
  ctx.stop(b);
  ctx.setAnim(b, 'idle');
  cover(ctx);
  const left = Math.min(rest, room(ctx));
  if (left > 0) yield* hold(ctx, left, () => cover(ctx));
}

// ── 무늬 ───────────────────────────────────────────────────────────────────

/** 깃보라(우선 무늬): 두 날개를 펴고 선다(windup 1.5초 = 틈, 숨지 않는다). 새 띠를 깐다 */
function* gitbora(ctx: BossCtx): Script {
  const b = ctx.boss;
  unhide(ctx);
  ctx.stop(b);
  if (first(ctx, 'wind')) ctx.bark(SHIFT);
  shiftWind(ctx);
  ctx.setAnim(b, 'windup');
  ctx.fx('feathers', b.x, b.y - 50, { n: 14, c: P.white });
  ctx.fx('sfx', b.x, b.y, { str: 'swish' });
  yield* hold(ctx, BAND_TELL, (t) => {
    if (t > 0 && beat(t, 0.75)) ctx.fx('feathers', b.x, b.y - 50, { n: 8, c: P.white });
  });
  ctx.setAnim(b, 'idle');
  yield* hide(ctx);
}

/**
 * 길 쓸기: 표적이 선 길을 고르고, 표적에서 길을 따라 700 떨어진 길 한가운데로 나온다(2.4배, 1.6초 안) →
 * 길 방향으로 돌진(전조 0.8초 · 600 · 1300 · 피해 12 · 폭 150) → 미끄러져 선 자리에서 틈 1.0초 → 숨기.
 */
function* gilsseulgi(ctx: BossCtx): Script {
  const b = ctx.boss;
  unhide(ctx);
  const s = pathEnd(ctx, SWEEP.reach);
  yield* ctx.moveTo(s.x, s.y, 2.4, 1.6);
  ctx.stop(b);
  yield* ctx.charge(s.angle, { windup: SWEEP.windup, speed: SWEEP.speed, dist: SWEEP.dist, damage: SWEEP.damage, width: SWEEP.width });
  ctx.stop(b);
  ctx.fx('feathers', b.x, b.y - 30, { n: 8, c: P.white });
  yield* daze(ctx, SWEEP.gap);
  yield* hide(ctx);
}

/**
 * 깃살: 길 끝(표적에서 560)에 서서 날개를 편다(0.5초) → 줄 셋(단계 2: 넷). 줄마다 살깃을 20 간격으로 촘촘히 세워
 * 길 너비와 양쪽 띠 80 까지 막고, 길 안에 빈 칸(64) 하나만 둔다. 빈 칸은 길 한쪽 끝에서 시작해 줄마다 반대쪽 끝으로
 * 옮겨 간다(조율 4차: 옆으로 한 번 비킨 자리를 다음 줄이 막는다). 제 앞 60 에 늘어놓으면 0.8초 떠 있다가 560 으로
 * 길을 따라 간다. 줄 사이 0.55초 → 0.8초 깃을 고른다(짧은 틈) → 숨기.
 */
function* gitsal(ctx: BossCtx): Script {
  const b = ctx.boss;
  unhide(ctx);
  const s = pathEnd(ctx, QUILL.reach);
  yield* ctx.moveTo(s.x, s.y, 2.0, 1.4);
  ctx.stop(b);
  const cfg = BANDS[Math.min(ctx.phase, BANDS.length - 1)]!;
  const width = PERIOD - cfg.h;
  const ux = Math.cos(s.angle);
  const uy = Math.sin(s.angle);
  const rows = QUILL.rows[Math.min(ctx.phase, QUILL.rows.length - 1)]!;
  // 빈 칸이 지나는 자리: 길 한쪽 끝 → 다른 쪽 끝을 줄 수만큼 고르게 나눈다(어느 끝에서 시작할지는 고른다)
  const edge = width / 2 - QUILL.gap / 2;
  const from = ctx.rng.chance(0.5) ? -edge : edge;
  const half = width / 2 + QUILL.spill;
  // 길 방향을 본다
  yield* ctx.moveTo(b.x + ux * 14, b.y + uy * 14, 0.2, 0.15);
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  yield* hold(ctx, 0.5);
  for (let row = 0; row < rows; row++) {
    if (row > 0) yield* hold(ctx, QUILL.rowGap);
    const open = from - (2 * from * row) / (rows - 1);
    ctx.setAnim(b, 'attack');
    quillRow(ctx, s.angle, half, open);
  }
  ctx.setAnim(b, 'idle');
  yield* hold(ctx, QUILL.settle);
  yield* hide(ctx);
}

/** 깃살 한 줄: (x, y) 앞 QUILL.ahead 에 angle 쪽으로 살깃을 촘촘히 세운다. 가로 반너비 half, 빈 칸 가운데 open */
function quillRow(ctx: BossCtx, angle: number, half: number, open: number): void {
  const b = ctx.boss;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const n = Math.floor((2 * half) / QUILL.step + 1e-6);
  for (const ahead of QUILL.layers) {
    for (let k = 0; k <= n; k++) {
      const side = -half + k * QUILL.step;
      if (Math.abs(side - open) < QUILL.gap / 2 - 1e-6) continue;
      const x = b.x + ux * ahead - uy * side;
      const y = b.y + uy * ahead + ux * side;
      ctx.shoot(b, { proj: 'eb.quill', x, y, angle, speed: 10, damage: QUILL.damage, life: 3.2 });
    }
  }
  ctx.fx('sfx', b.x, b.y, { str: 'swish' });
}

/** 깃 세우기의 벽 수(단계별) */
function ruffleRows(ctx: BossCtx): number {
  return RUFFLE.rows[Math.min(ctx.phase, RUFFLE.rows.length - 1)]!;
}

/**
 * 깃 세우기(서두른 손에 되받기): 「깃을 함부로 뽑는구나.」 → 선 자리에서 깃을 곤두세운다(windup 0.6초, 깃이 인다) →
 * 솜깃 뭉치 벽을 두 번(단계 1–2: 세 번) 턴다. 벽마다 표적을 다시 겨누고 빈 칸을 새로 고른다 → 숨기
 */
function* gitseugi(ctx: BossCtx): Script {
  const b = ctx.boss;
  unhide(ctx);
  ctx.stop(b);
  ctx.bark(PLUCKED);
  ctx.setAnim(b, 'windup');
  yield* hold(ctx, RUFFLE.raise, (k) => {
    if (beat(k, 0.2)) ctx.fx('feathers', b.x, b.y - 50, { n: 6, c: P.white });
  });
  const rows = ruffleRows(ctx);
  for (let row = 0; row < rows; row++) {
    if (row > 0) yield* hold(ctx, RUFFLE.every);
    ctx.setAnim(b, 'attack');
    const a = ctx.aim(b);
    ctx.pattern(b, { shape: 'wall', proj: 'eb.down', angle: a, count: RUFFLE.count, gap: RUFFLE.gap, speed: RUFFLE.speed, damage: RUFFLE.damage });
    ctx.fx('feathers', b.x + Math.cos(a) * 60, b.y + Math.sin(a) * 60 - 30, { n: 8, a, c: P.white });
    ctx.fx('sfx', b.x, b.y, { str: 'swish' });
  }
  ctx.setAnim(b, 'idle');
  yield* hold(ctx, QUILL.settle);
  answered(ctx, 'hd');
  yield* hide(ctx);
}

/** 회오리: 길 끝에 서서 0.7초 → 회오리 둘(단계 1: 셋, 단계 2: 넷)을 표적 쪽 길을 따라 굴린다(물결이 엇갈린다) → 숨기 */
function* hoeori(ctx: BossCtx): Script {
  const b = ctx.boss;
  unhide(ctx);
  const s = pathEnd(ctx, GUST.reach);
  yield* ctx.moveTo(s.x, s.y, 2.0, 1.2);
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  ctx.fx('feathers', b.x, b.y - 40, { n: 8, c: P.white });
  yield* hold(ctx, 0.7);
  const count = 2 + Math.min(2, ctx.phase);
  for (let k = 0; k < count; k++) {
    if (k > 0) yield* hold(ctx, GUST.gap);
    ctx.setAnim(b, 'attack');
    ctx.shoot(b, { proj: 'eb.gust', x: b.x, y: b.y, angle: s.angle, speed: GUST.speed, damage: GUST.damage, life: GUST.life, args: [k % 2 === 0 ? 0 : Math.PI] });
    ctx.fx('sfx', b.x, b.y, { str: 'swish' });
  }
  ctx.setAnim(b, 'idle');
  yield* hold(ctx, 0.4);
  yield* hide(ctx);
}

/**
 * 눈울음(단계 1 · 2 첫 무늬): 띠 속에 선 채(무적 아님) 운다. 울음 빛이 자리를 알려 준다. 길에서 쏴서 끊는다.
 * 끊기면 틈 2.6초 + 「목이 얼었다.」. 다 울면 홰치기 둘이 옆 가지에서 받아 운다.
 */
function* nunureum(ctx: BossCtx): Script {
  const b = ctx.boss;
  unhide(ctx);
  ctx.stop(b);
  const late = ctx.phase >= 2;
  const done = yield* step(ctx.crow({ charge: late ? 4.8 : 6.0, damage: 26, radius: 600, cut: late ? 0.04 : 0.045 }), (t) => {
    if (b.anim === 'crow' && t > 0 && beat(t, 0.8)) ctx.fx('snow', b.x, b.y - 60, { n: 6 });
  });
  if (!done) {
    yield* daze(ctx, 2.6, FROZEN);
    yield* hide(ctx);
    return;
  }
  ctx.summonFlock([{ enemy: 'hwaechigi', count: 2 }]);
  yield* hide(ctx);
}

/** 옆 가지(산 홰치기 2 미만): 「옆 가지도 울어라.」 → 다른 자리에 홰치기 둘. 홰치기는 띠를 날아서 넘는다 */
function* yeopgaji(ctx: BossCtx): Script {
  const b = ctx.boss;
  unhide(ctx);
  ctx.stop(b);
  ctx.bark(BRANCH);
  ctx.setAnim(b, 'windup');
  yield* hold(ctx, 0.5);
  ctx.setAnim(b, 'attack');
  const p = ctx.randomPoint(200);
  ctx.fx('leaf', p.x, p.y - 40, { n: 8 });
  ctx.summonFlock([{ enemy: 'hwaechigi', count: 2 }], { x: p.x, y: p.y, r: 60 });
  yield* hold(ctx, 0.4);
  ctx.setAnim(b, 'idle');
  yield* hide(ctx);
}

/** 흰 것들(산 백봉 3 미만): 띠 속 자리에 백봉 셋. 솜털이 길에 깔려 길이 더 좁아진다 */
function* huingeotdeul(ctx: BossCtx): Script {
  const b = ctx.boss;
  unhide(ctx);
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  yield* hold(ctx, 0.5);
  ctx.setAnim(b, 'attack');
  const t = ctx.target(b);
  const near = t !== null ? ctx.pointNearTarget(260) : ctx.randomPoint(200);
  const p = bandSpot(ctx, near.x, near.y) ?? near;
  ctx.fx('feathers', p.x, p.y - 20, { n: 12, c: P.white });
  ctx.summonFlock([{ enemy: 'baekbong', count: 3 }], { x: p.x, y: p.y, r: 40 });
  yield* hold(ctx, 0.4);
  ctx.setAnim(b, 'idle');
  yield* hide(ctx);
}

// ── 고르기 ─────────────────────────────────────────────────────────────────

interface Move {
  p: BossPattern;
  /** 숨기를 빼고 무늬가 걸리는 시간의 윗값(걸어 나오기는 제한 시간으로 센다) */
  body: (ctx: BossCtx) => number;
  ok?: (ctx: BossCtx) => boolean;
}

const GITBORA: Move = { p: { id: 'gitbora', weight: 0.01, cooldown: 0, run: gitbora }, body: () => BAND_TELL };
const GIL: Move = {
  p: { id: 'gilsseulgi', weight: 2, cooldown: 5, run: gilsseulgi },
  body: () => 1.6 + SWEEP.windup + SWEEP.dist / SWEEP.speed + SWEEP.gap,
};
const GITSAL: Move = {
  p: { id: 'gitsal', weight: 5, cooldown: 4, run: gitsal },
  body: (c) => 1.4 + 0.15 + 0.5 + (QUILL.rows[Math.min(c.phase, QUILL.rows.length - 1)]! - 1) * QUILL.rowGap + QUILL.settle,
};
const HOEORI: Move = {
  p: { id: 'hoeori', weight: 2, cooldown: 9, run: hoeori },
  body: (c) => 1.2 + 0.7 + (1 + Math.min(2, c.phase)) * GUST.gap + 0.4,
};
const SEUGI: Move = { p: { id: 'gitseugi', weight: 0.01, cooldown: 0, run: gitseugi }, body: (c) => RUFFLE.raise + (ruffleRows(c) - 1) * RUFFLE.every + QUILL.settle };
const NUN: Move = { p: { id: 'nunureum', weight: 1, cooldown: 20, range: [0, 620], run: nunureum }, body: (c) => (c.phase >= 2 ? 4.8 : 6.0) + 0.7 };
const YEOP: Move = {
  p: { id: 'yeopgaji', weight: 1, cooldown: 16, run: yeopgaji },
  body: () => 0.9,
  ok: (c) => mates(c.world, 'hwaechigi').length < 2,
};
const HUIN: Move = {
  p: { id: 'huingeotdeul', weight: 1, cooldown: 15, run: huingeotdeul },
  body: () => 0.9,
  ok: (c) => mates(c.world, 'baekbong').length < 3,
};

function cdKey(ctx: BossCtx, id: string): string {
  return `hd_cd:${ctx.phase}:${id}`;
}

/** 지금 쓸 수 있는 무늬인가(깃보라 빼고). cool 이 거짓이면 재사용은 보지 않는다 */
function usable(ctx: BossCtx, m: Move, cool = true): boolean {
  if (m === GITBORA) return false;
  if (cool && ctx.time < (ctx.boss.data[cdKey(ctx, m.p.id)] ?? -1) - 1e-6) return false;
  const r = m.p.range;
  if (r !== undefined) {
    const dist = ctx.distToTarget(ctx.boss);
    if (dist < r[0] || dist > r[1]) return false;
  }
  return m.ok === undefined || m.ok(ctx);
}

/** 들어맞는 무늬가 없어 깃보라가 이보다 일찍 나오게 되면(새 띠의 전조가 길어지면), 재사용 중인 무늬라도 들어맞는 것을 쓴다 */
const SLACK = 2.0;

/**
 * 무엇을 할지 고른다. 단계의 첫 무늬(lead)가 먼저다. 그다음은 띠가 꺼지기 전에 끝나는 무늬만 고른다:
 * 엔진이 고른 무늬가 들어맞으면 그것, 아니면 들어맞는 것 가운데 가중치로. 들어맞는 것이 없는데 띠가 한참 남았으면
 * 재사용 중인 것까지 본다. 그래도 없으면(띠가 없을 때도) 깃보라다. 앞서 서두른 손에 맞았으면(rushed) 깃 세우기가 먼저다(첫 무늬 다음).
 */
function choose(ctx: BossCtx, moves: Move[], m: Move, lead?: Move): Move {
  const hasty = rushed(ctx, 'hd', RUFFLE.rate, RUFFLE.since, RUFFLE.rest, RUFFLE.chain);
  if (lead !== undefined && first(ctx)) return lead;
  const budget = room(ctx);
  if (hasty && SEUGI.body(ctx) <= budget) return SEUGI;
  const fit = (cool: boolean): Move | null => {
    const items: Move[] = [];
    const weights: number[] = [];
    for (const q of moves) {
      if (!usable(ctx, q, cool) || q.body(ctx) > budget) continue;
      if (q === m) return m;
      items.push(q);
      weights.push(q.p.weight ?? 1);
    }
    return items.length > 0 ? ctx.rng.weighted(items, weights) : null;
  };
  return fit(true) ?? (budget > SLACK ? fit(false) : null) ?? GITBORA;
}

/**
 * 단계의 무늬 표. 엔진이 고른 무늬는 고르기의 실마리일 뿐이고, 실제로 도는 것은 choose 가 정한다(재사용도 따로 센다).
 * 깃보라가 아닌 무늬가 도는 동안은 틱마다 keepWind 로 띠가 끊기지 않게 지킨다.
 */
function table(moves: Move[], lead?: Move): BossPattern[] {
  return moves.map((m) => ({
    ...m.p,
    *run(ctx: BossCtx): Script {
      const pick = choose(ctx, moves, m, lead);
      if (pick === GITBORA) yield* pick.p.run(ctx);
      else yield* step(pick.p.run(ctx), () => keepWind(ctx));
      ctx.boss.data[cdKey(ctx, pick.p.id)] = ctx.time + (pick.p.cooldown ?? 0);
    },
  }));
}

// ── 단계 ───────────────────────────────────────────────────────────────────

/** 단계 0 에 들 때(1.0초): 가지 위에서 날개를 펴고 내려앉는다 */
function* alight(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'windup');
  ctx.fx('leaf', b.x, b.y - 120, { n: 10 });
  yield 0.5;
  ctx.setAnim(b, 'idle');
  ctx.fx('dust', b.x, b.y + 10, { s: 1.6, c: P.paperShade });
  ctx.fx('feathers', b.x, b.y - 30, { n: 6, c: P.white });
  yield 0.5;
}

/** 단계 1 에 들 때(2.0초): 꼬리깃을 턴다(hurt 0.6초, 깃 세 번) + 「거기는 내 길이다.」. 바람이 바뀐다(새 띠 한 방향) */
function* shake(ctx: BossCtx): Script {
  const b = ctx.boss;
  b.data.hd_hidden = 0;
  forgetBands(ctx);
  ctx.stop(b);
  ctx.setAnim(b, 'hurt');
  ctx.bark(MY_PATH);
  for (let k = 0; k < 3; k++) {
    ctx.fx('feathers', b.x + (k - 1) * 20, b.y - 40, { n: 10, c: P.white });
    yield 0.2;
  }
  ctx.setAnim(b, 'idle');
  shiftWind(ctx);
  yield 1.4;
}

/** 단계 2 에 들 때(2.0초): 깃이 한꺼번에 빠져 날린다(큰 깃, 흰 번쩍임) → 두 방향 띠가 바로 깔린다(전조 1.5초) */
function* moult(ctx: BossCtx): Script {
  const b = ctx.boss;
  b.data.hd_hidden = 0;
  forgetBands(ctx);
  ctx.stop(b);
  ctx.setAnim(b, 'hurt');
  ctx.fx('flash', b.x, b.y, { s: 0.5, c: P.white });
  ctx.fx('feathers', b.x, b.y - 40, { n: 30, s: 2, c: P.white });
  ctx.fx('sfx', b.x, b.y, { str: 'squawk' });
  shiftWind(ctx);
  yield 0.6;
  ctx.setAnim(b, 'idle');
  yield 1.4;
}

/** 깃눈: 쓰러지는 동안 흰 깃이 몸 위로 내려앉는 때(초)와 간격 */
const SNOW_UNTIL = 2.1;
const SNOW_EVERY = 0.3;

/**
 * 쓰러질 때(2.8초): 남은 깃이 전부 내려앉는다(흰 깃눈이 2초 남짓 몸 위로 천천히 내린다) → 깃 무더기 위에 눕는다
 * → 무더기 속으로 잠긴다(0.9초). 잠기는 동안에도 마지막 깃 몇 개가 내려앉는다
 */
function* settle(ctx: BossCtx): Script {
  const b = ctx.boss;
  const t0 = ctx.time;
  ctx.stop(b);
  ctx.setAnim(b, 'stun');
  ctx.fx('feathers', b.x, b.y - 40, { n: 24, s: 1.6, c: P.white });
  // 눕는 동안(stun) 덧그림이 몸 밑에 깃 무더기를 쌓는다 → 무더기 속으로 가라앉는다
  const snow = (t: number): void => {
    if (t > SNOW_UNTIL || !beat(t, SNOW_EVERY)) return;
    const k = Math.round(t / SNOW_EVERY);
    const dx = ((k * 37) % 5 - 2) * 34;
    ctx.fx('leaf', b.x + dx, b.y - 70, { n: 4, s: 1.3, c: P.white });
    ctx.fx('snow', b.x - dx * 0.6, b.y - 90, { n: 5, s: 1.4, c: P.white });
  };
  yield* hold(ctx, 1.2, snow);
  ctx.fx('feathers', b.x, b.y + 10, { n: 16, s: 1.2, c: P.white });
  const left = 1.9 - (ctx.time - t0);
  if (left > 0) yield* hold(ctx, left, (t) => snow(1.2 + t));
  ctx.stop(b);
  ctx.setAnim(b, 'burrow');
  yield* hold(ctx, SINK_T, (t) => snow(1.9 + t));
}

const P0 = [GITBORA, GIL, GITSAL, HOEORI, HUIN];
const P1 = [GITBORA, GIL, GITSAL, HOEORI, HUIN, NUN, YEOP];

export default defineBoss({
  id: 'huindak',
  name: { ko: '흰닭' },
  title: { ko: '계림의 흰 닭' },
  act: 4,
  look: {
    body: 'rooster',
    size: 150,
    palette: { body: P.white, wing: P.henWhite, tail: P.white, mark: P.paperShade },
    comb: 'crown',
    wattle: true,
    tail: 'long',
    eye: 'closed',
    beak: 'long',
    pattern: 'solid',
    aura: { kind: 'glow', color: P.white },
    gait: 0.4,
  },
  overlay: 'huindak',
  hp: 4600,
  speed: 96,
  radius: 46,
  touch: 12,
  resist: { wind: 0.5, fire: 1.25 },
  bar: { paper: P.white, ink: P.ashDark, seal: '흰', edge: 'feather' },
  phases: [
    { until: 0.6, enter: alight, patterns: table(P0), rest: [0.05, 0.05], move: { kind: 'static' } },
    { until: 0.25, enter: shake, patterns: table(P1, NUN), rest: [0.05, 0.05], move: { kind: 'static' } },
    // 깃이 반쯤 빠져 몸이 여위었다
    { until: 0, enter: moult, patterns: table(P1, NUN), rest: [0.05, 0.05], move: { kind: 'static' }, look: { size: 132 } },
  ],
  intro: [{ ko: '흰 닭이 가지 위에서 내려다본다.' }, { ko: '깃이 날린다. 눈은 아니다.' }],
  outro: { ko: '바람이 잤다. 깃만 쌓였다.' },
  blurb: { ko: '제 깃을 날려 길을 숨긴다. 깃은 또 난다.' },
  lore: [
    { ko: '계림에서 이 닭이 울자 금궤가 내려왔다고 한다.' },
    { ko: '그 뒤로는 울 때마다 뭔가 내려오길 기다린다.' },
    { ko: '깃보라는 바람이 바뀔 때 한 줄씩 통째로 옮겨 간다.' },
  ],
  death: settle,
  theme: 0,
});

/** 시험이 읽는 수 */
export const HUINDAK = Object.freeze({ bands: BANDS, period: PERIOD, bandLen: BAND_LEN, tell: BAND_TELL, hurt: BAND_HURT, sweep: SWEEP, quill: QUILL, gust: GUST });
