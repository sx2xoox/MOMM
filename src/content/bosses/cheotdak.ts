import { P } from '@/render/palette';
import { defineBoss } from '@/sim/registry';
import { DT } from '@/sim/types';
import type { BossCtx, BossPattern, Enemy, LText, Script } from '@/sim/types';
import { EGG_IDS } from '../enemies/_egg';
import { GA, SLOT_ARC, SLOTS, phiOf, shellOf, spin, sprout } from '../enemies/gyeotal';
import { CHEOTDAK_BLURB, CHEOTDAK_LOOK, CHEOTDAK_NAME, CHEOTDAK_RADIUS, HC, TURN } from '../enemies/heotcheotdak';
import { LID, LID_FRONT, LID_ORBIT, LID_REACH } from '../enemies/ttukkeongjabi';
import { ahead, beat, daze, first, hold, mates, perches, relay, relayReset, sinkAway, step, stuck } from './_kit';

/**
 * 첫닭 — 끝 우두머리, 첫 가지의 닭 (docs/plan/bosses.md 12장). 새벽과의 줄다리기다.
 *  고유 규칙 「동쪽 볕」: 새벽 눈금 D(b.data.dawn, 0–1). 홰울음을 다 울면 +0.25, 끊기면 −0.125. 동쪽 벽에서 서쪽으로
 *  너비 D × (W − 700) 의 볕 띠를 1초마다 이어 깐다(넓어질 때는 새로 볕이 드는 자리에 1.5초 전조를 먼저 깐다).
 *  D 가 1 이면 「날이 밝는다」가 우선 무늬로 나온다(세로 줄 열둘이 동쪽에서 서쪽으로. 줄마다 그늘 한 칸).
 *  홰 다섯(perches)에 표식을 30초마다 깐다. 울 때는 반드시 홰 위에 있다.
 *  「받기」: 울음마다 앞에서 만난 우두머리의 규칙 하나를 받아 운다. 단계마다 A · B 를 번갈아 쓴다
 *  (0 알 · 뚜껑, 1 헛것 · 껍질, 2 띠 · 칼, 3 똬리 · 맞울음). 껍질은 그 홰에 남아, 첫닭이 여덟이 다 선 껍질 홰에 앉으면 무적이다.
 *  단계 3 의 enter 는 「옮겨 앉기」다(옛 첫닭이 떨어지고 다음 가지의 닭이 P0 에 옮겨 앉는다). 첫 무늬 첫 울음(8초, 똬리 + 맞울음).
 * 모든 기다림은 hold · step 으로 하고, 그 each 가 동쪽 볕 · 홰 표식(무늬 안에서는 껍질 무적도)을 이어 간다.
 * 덧그림(rigs/bosses/cheotdak)이 읽는 신호: crow 게이지만큼의 해와 빛줄 셋 · 동쪽 가장자리, windup 때 발 긁기,
 * stun 때 퍼덕이며 주저앉기, 단계마다 빠진 꼬리깃 · 해진 볏 · 물려받은 닭(단계 3, spawn 만은 단계 2 모습).
 * 헛첫닭(heotcheotdak)과 뚜껑잡이 · 곁알과는 b.data 의 HC · LID · GA 칸으로 말한다(곁닭 파일 참고).
 */

const SUN: LText = { ko: '내가 울어야 해가 뜬다.' };
const BRIGHT: LText = { ko: '봐라, 밝아 온다.' };
const CHOKE: LText = { ko: '목이 막혔다.' };
const CALL: LText = { ko: '옆 가지, 받아라.' };
const CLAW: LText = { ko: '발톱이 박혔다.' };
const DAYBREAK: LText = { ko: '날이 밝는다.' };
const FELL: LText = { ko: '첫닭이 떨어졌다.' };
const HEIR: LText = { ko: '이제 내가 첫닭이다.' };

/** 새벽 눈금 */
export const DAWN = Object.freeze({ done: 0.25, cut: 0.125, creep: 0.05, after: 0.5, west: 700 });
/** 동쪽 볕 띠 */
export const BAND = Object.freeze({ period: 1.0, grow: 1.5, damage: 4, tick: 0.5, slow: 0.25 });
/** 홰 표식 */
export const MARK = Object.freeze({ r: 44, every: 30 });
/** 홰울음 */
export const HWAE = Object.freeze({ charge: 6.0, chargeLong: 7.0, chargeLate: 4.8, chargeLateLong: 5.6, damage: 24, radius: 900, cut: 0.03, cutLate: 0.026 });
/** 첫 울음 */
export const FIRST_CROW = Object.freeze({ charge: 8.0, damage: 30, radius: 1200, cut: 0.045 });
/** 날이 밝는다: 세로 줄 열둘 */
export const WAVE = Object.freeze({ lines: 12, width: 200, step: 180, delay: 1.2, every: 0.3, damage: 28, gap: 160, drift: 50 });
/** 홰에 앉았다고 치는 거리 */
const ON_PERCH = 40;

/** b.data 칸 */
export const K = Object.freeze({
  dawn: 'dawn',
  /** 지금 이어 까는 볕 띠의 너비 */
  armed: 'cd_armW',
  /** 넓어지는 중인 너비와 그 장이 타기 시작하는 때 */
  pend: 'cd_pendW',
  pendAt: 'cd_pendAt',
  /** 1 = 첫 울음 동안 볕이 번진다(전조 없이 너비를 따라간다) */
  creep: 'cd_creep',
  hops: 'cd_hops',
  rx: (phase: number): string => `cd_rx${phase}`,
  shell: (k: number): string => `cd_shell${k}`,
  px: (k: number): string => `cd_px${k}`,
  py: (k: number): string => `cd_py${k}`,
});

type RxKind = 'egg' | 'lid' | 'ghost' | 'shell' | 'band' | 'blade' | 'coil' | 'match';
/** 단계마다 받기 A · B */
export const RX_TABLE: ReadonlyArray<readonly [RxKind, RxKind]> = [
  ['egg', 'lid'],
  ['ghost', 'shell'],
  ['band', 'blade'],
  ['coil', 'match'],
];

// ── 작은 셈 ────────────────────────────────────────────────────────────────

function at(t: number, s: number): boolean {
  return Math.abs(t - s) < DT / 2;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dawnOf(b: Enemy): number {
  return clamp(b.data[K.dawn] ?? 0, 0, 1);
}

function setDawn(ctx: BossCtx, v: number): void {
  ctx.boss.data[K.dawn] = clamp(v, 0, 1);
}

/** 볕 띠의 너비 */
export function bandWidth(b: Enemy, arenaW: number): number {
  return dawnOf(b) * Math.max(0, arenaW - DAWN.west);
}

/** 홰 다섯 (처음 한 번 셈해 b.data 에 둔다: 표식과 앉는 자리가 어긋나지 않게) */
function spots(ctx: BossCtx): Array<{ x: number; y: number }> {
  const d = ctx.boss.data;
  if (d[K.px(0)] === undefined) {
    perches(ctx.world).forEach((p, i) => {
      d[K.px(i)] = p.x;
      d[K.py(i)] = p.y;
    });
  }
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 5; i++) out.push({ x: d[K.px(i)] ?? 0, y: d[K.py(i)] ?? 0 });
  return out;
}

/** 지금 앉은 홰 번호(없으면 −1) */
function perchAt(ctx: BossCtx): number {
  const b = ctx.boss;
  const ps = spots(ctx);
  for (let i = 0; i < ps.length; i++) if (Math.hypot(ps[i]!.x - b.x, ps[i]!.y - b.y) < ON_PERCH) return i;
  return -1;
}

/** (x, y) 에서 가장 가까운 산 밤손님까지 */
function nearDist(ctx: BossCtx, x: number, y: number): number {
  let best = Infinity;
  for (const p of ctx.world.players) if (p.alive && !p.downed) best = Math.min(best, Math.hypot(p.x - x, p.y - y));
  return best;
}

function nearestPlayer(ctx: BossCtx, x: number, y: number): { x: number; y: number } | null {
  let best = Infinity;
  let out: { x: number; y: number } | null = null;
  for (const p of ctx.world.players) {
    if (!p.alive || p.downed) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < best) {
      best = d;
      out = p;
    }
  }
  return out;
}

/** 볕 속 홰는 가중치에 1 + 2D 를 곱한다 */
function sunWeight(ctx: BossCtx, x: number): number {
  const b = ctx.boss;
  return x >= ctx.arena.w / 2 - bandWidth(b, ctx.arena.w) ? 1 + 2 * dawnOf(b) : 1;
}

/** 홰울음의 홰: 가장 가까운 밤손님에게서 500–1000. 지금 홰가 맞으면 그대로 */
function crowPerch(ctx: BossCtx): number {
  const ps = spots(ctx);
  const ok = (i: number): boolean => {
    const dd = nearDist(ctx, ps[i]!.x, ps[i]!.y);
    return dd >= 500 && dd <= 1000;
  };
  const cur = perchAt(ctx);
  if (cur >= 0 && ok(cur)) return cur;
  const items: number[] = [];
  const weights: number[] = [];
  for (let i = 0; i < ps.length; i++) {
    if (!ok(i)) continue;
    items.push(i);
    weights.push(sunWeight(ctx, ps[i]!.x));
  }
  if (items.length > 0) return ctx.rng.weighted(items, weights);
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < ps.length; i++) {
    const dd = nearDist(ctx, ps[i]!.x, ps[i]!.y);
    const off = Math.abs(clamp(dd, 500, 1000) - dd);
    if (off < bd) {
      bd = off;
      best = i;
    }
  }
  return best;
}

function nearestPerch(ctx: BossCtx): number {
  const b = ctx.boss;
  const ps = spots(ctx);
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < ps.length; i++) {
    const d = Math.hypot(ps[i]!.x - b.x, ps[i]!.y - b.y);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

function farthestPerch(ctx: BossCtx): number {
  const b = ctx.boss;
  const ps = spots(ctx);
  let best = 0;
  let bd = -1;
  for (let i = 0; i < ps.length; i++) {
    const d = Math.hypot(ps[i]!.x - b.x, ps[i]!.y - b.y);
    if (d > bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

// ── 동쪽 볕 · 홰 표식 · 껍질 무적 ─────────────────────────────────────────────

function layBand(ctx: BossCtx, width: number): void {
  if (width < 4) return;
  const W = ctx.arena.w;
  ctx.zone(null, {
    x: W / 2 - width / 2,
    y: 0,
    angle: 0,
    shape: { kind: 'rect', w: width, h: ctx.arena.h + 40 },
    visual: 'dawn',
    color: P.dawnHot,
    delay: 0.45,
    duration: BAND.period,
    tick: BAND.tick,
    damage: BAND.damage,
    slow: BAND.slow,
    // 첫닭이 엎드려도 동쪽 볕은 제 수명대로 걷힌다
    outlive: true,
  });
}

/** 동쪽 볕을 이어 간다. 넓어지면 새로 드는 자리에 1.5초 전조를 먼저 깔고, 그때부터 넓은 장을 깐다. 줄면 다음 장부터 좁다 */
function band(ctx: BossCtx): void {
  const b = ctx.boss;
  const d = b.data;
  const W = ctx.arena.w;
  const want = bandWidth(b, W);
  const armed = d[K.armed] ?? 0;
  const pend = d[K.pend];
  if (d[K.creep] === 1 || want < armed - 0.5) {
    d[K.armed] = want;
    if (pend !== undefined && pend > want) {
      delete d[K.pend];
      delete d[K.pendAt];
    }
  } else if (want > (pend ?? armed) + 0.5) {
    const from = pend ?? armed;
    const w = want - from;
    ctx.zone(null, {
      x: W / 2 - from - w / 2,
      y: 0,
      angle: 0,
      shape: { kind: 'rect', w, h: ctx.arena.h + 40 },
      visual: 'dawn',
      color: P.dawnHot,
      delay: BAND.grow,
      duration: 0,
      damage: 0,
    });
    d[K.pend] = want;
    d[K.pendAt] = ctx.time + BAND.grow;
  }
  const p2 = d[K.pend];
  if (p2 !== undefined && ctx.time + 0.45 >= (d[K.pendAt] ?? 0) - 1e-6) {
    d[K.armed] = p2;
    delete d[K.pend];
    delete d[K.pendAt];
    relayReset(ctx, 'east');
  }
  relay(ctx, 'east', BAND.period, () => layBand(ctx, d[K.armed] ?? 0));
}

function marks(ctx: BossCtx): void {
  relay(ctx, 'marks', MARK.every, () => {
    for (const p of spots(ctx)) {
      ctx.zone(null, { x: p.x, y: p.y, shape: { kind: 'circle', r: MARK.r }, visual: 'slam', color: P.ashDark, delay: 0.45, duration: MARK.every, damage: 0 });
    }
  });
}

/** 여덟이 다 선 껍질 홰에 앉아 있으면 무적이다 */
function shellGuard(ctx: BossCtx): void {
  const k = perchAt(ctx);
  let on = false;
  if (k >= 0 && ctx.boss.data[K.shell(k)] === 1) on = shellOf(ctx.world, k).every((g) => g !== null);
  ctx.setInvuln(on);
}

/** 무늬 안에서 틱마다 */
function keep(ctx: BossCtx): void {
  band(ctx);
  marks(ctx);
  shellGuard(ctx);
}

/** enter 안에서 틱마다(무적은 엔진 몫) */
function keepEnter(ctx: BossCtx): void {
  band(ctx);
  marks(ctx);
}

function* wait(ctx: BossCtx, sec: number, each: (ctx: BossCtx) => void = keep): Script {
  yield* hold(ctx, sec, () => {
    ctx.stop(ctx.boss);
    each(ctx);
  });
}

function* leapTo(ctx: BossCtx, k: number, opts: { airtime: number; radius: number; damage: number }, each: (ctx: BossCtx) => void = keep): Script {
  const p = spots(ctx)[k]!;
  yield* step(ctx.leap(p.x, p.y, opts), () => each(ctx));
}

/**
 * 단계의 빠르기(BossPhase.speedMul 과 같은 값). 첫닭은 걷지 않으니(move static) 엔진의 걸음 배율이 보이지 않는다:
 * 홰 위의 쉼과 홰 사이를 뛰는 시간을 이만큼 줄여 단계가 오를수록 박자가 빨라지게 한다
 */
const PACE = [1, 1.1, 1.2, 1.25] as const;

function pace(ctx: BossCtx): number {
  return PACE[Math.min(PACE.length - 1, Math.max(0, ctx.phase))]!;
}

/** 무늬 안에서 홰 사이를 뛰는 시간(단계의 빠르기를 따른다. 전조 원은 엔진의 최소 0.45초를 지킨다) */
function paced(ctx: BossCtx, airtime: number): number {
  return Math.max(0.45, airtime / pace(ctx));
}

/** 쉼: 홰 위의 hold 1.0–1.6초(단계의 빠르기로 나눈다) */
function* rest(ctx: BossCtx): Script {
  ctx.setAnim(ctx.boss, 'idle');
  yield* wait(ctx, ctx.rng.range(1.0, 1.6) / pace(ctx));
}

/** 받는 소리 무리를 첫닭에서 가장 먼 홰에 */
function callChoir(ctx: BossCtx): void {
  const p = spots(ctx)[farthestPerch(ctx)]!;
  ctx.summonFlock(
    [
      { enemy: 'seonsori', count: 1 },
      { enemy: 'dwitsori', count: 2 },
    ],
    { x: p.x, y: p.y, r: 80 },
  );
  ctx.fx('feathers', p.x, p.y - 20, { n: 10, c: P.henRust });
}

/** 단계에 들어설 때 받기의 남은 칸을 치운다(끊긴 무늬가 남긴 것) */
function tidy(ctx: BossCtx): void {
  const d = ctx.boss.data;
  d[HC.turn] = -1;
  d[LID.key] = LID_FRONT;
  delete d[K.creep];
}

// ── 받기 ───────────────────────────────────────────────────────────────────

interface RxRun {
  tick(t: number): void;
  close(): void;
}

/** 맏이알 하나 + 품은알 n (알할멈의 알 낳기와 같은 꼴) */
function layBrood(ctx: BossCtx, x: number, y: number, n: number): void {
  let before = -1;
  for (const e of mates(ctx.world, 'majial')) before = Math.max(before, e.id);
  ctx.summonFlock([{ enemy: 'majial', count: 1 }], { x, y, r: 0 });
  let head: Enemy | null = null;
  for (const e of mates(ctx.world, 'majial')) if (e.id > before && (head === null || e.id > head.id)) head = e;
  if (head === null) return;
  const turn = ctx.rng.angle();
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2;
    ctx.spawn('pumeunal', head.x + Math.cos(a) * 58, head.y + Math.sin(a) * 58, { flockId: head.flockId, spawnT: 0.4 });
  }
  ctx.fx('dust', x, y + 8, { s: 1.4, c: P.paperAged });
}

/** 알 받기: 첫닭과 가장 가까운 밤손님 사이(220 보다 가깝지 않게)에 한 배 */
function rxEgg(ctx: BossCtx): RxRun {
  const b = ctx.boss;
  let x = b.x;
  let y = b.y;
  return {
    tick(t) {
      if (at(t, 0.3)) {
        const p = nearestPlayer(ctx, b.x, b.y);
        const a = p !== null ? Math.atan2(p.y - b.y, p.x - b.x) : b.facing > 0 ? 0 : Math.PI;
        const dist = p !== null ? Math.max(220, Math.hypot(p.x - b.x, p.y - b.y) / 2) : 220;
        x = clamp(b.x + Math.cos(a) * dist, -ctx.arena.w / 2 + 100, ctx.arena.w / 2 - 100);
        y = clamp(b.y + Math.sin(a) * dist, -ctx.arena.h / 2 + 100, ctx.arena.h / 2 - 100);
        ctx.zone(b, { x, y, shape: { kind: 'circle', r: 80 }, visual: 'telegraph', delay: 0.6, duration: 0, damage: 0 });
      }
      if (at(t, 0.9)) layBrood(ctx, x, y, 5);
    },
    close() {},
  };
}

/** 뚜껑 받기: 홰 둘레 108 에 뚜껑잡이 셋, 돌며 가린다 */
function rxLid(ctx: BossCtx): RxRun {
  const b = ctx.boss;
  return {
    tick(t) {
      if (!at(t, 0.3)) return;
      b.data[LID.key] = LID_ORBIT;
      const have = mates(ctx.world, 'ttukkeongjabi').length;
      for (let i = have; i < 3; i++) {
        const th = i * 2.09;
        ctx.spawn('ttukkeongjabi', b.x + Math.cos(th) * LID_REACH, b.y + Math.sin(th) * LID_REACH, { spawnT: 0.5 });
      }
    },
    close() {
      b.data[LID.key] = LID_FRONT;
    },
  };
}

/** 헛것 받기: 나머지 홰 셋에 헛첫닭. 홰 번호 순으로 0.6초마다 차례 쏘기 */
function rxGhost(ctx: BossCtx, k: number): RxRun {
  const b = ctx.boss;
  const ps = spots(ctx);
  const others: number[] = [];
  for (let i = 0; i < ps.length; i++) if (i !== k) others.push(i);
  others.splice(ctx.rng.int(0, others.length - 1), 1);
  for (const i of others) {
    const p = ps[i]!;
    const e = ctx.spawn('heotcheotdak', p.x, p.y, { elite: true, spawnT: 0.6 });
    if (e !== null) e.data[HC.perch] = i;
    ctx.fx('feathers', p.x, p.y - 30, { n: 8, c: P.henBrown });
  }
  const order = [k, ...others].sort((a, c) => a - c);
  b.data[HC.turn] = -1;
  let n = 0;
  let mine = -1;
  return {
    tick(t) {
      if (t >= 0.6 - 1e-6 && beat(t - 0.6, TURN.every)) {
        const i = order[n % order.length]!;
        n++;
        b.data[HC.turn] = i;
        b.data[HC.turnAt] = ctx.time;
        if (i === k) {
          mine = ctx.time;
          ctx.setAnim(b, 'windup');
        }
      }
      if (mine >= 0 && ctx.time >= mine + TURN.windup - 1e-6) {
        mine = -1;
        ctx.pattern(b, { shape: 'aimed', proj: 'eb.feather', count: TURN.count, spread: TURN.spread, speed: TURN.speed, damage: TURN.damage });
        ctx.setAnim(b, 'crow');
      }
    },
    close() {
      b.data[HC.turn] = -1;
    },
  };
}

/** 껍질 칸 i 의 각 */
function slotAngle(ctx: BossCtx, k: number, i: number): number {
  return i * SLOT_ARC + phiOf(ctx.boss.data, k, ctx.time);
}

function openSlots(ctx: BossCtx, k: number): number[] {
  const out: number[] = [];
  const s = shellOf(ctx.world, k);
  for (let i = 0; i < SLOTS; i++) if (s[i] === null) out.push(i);
  return out;
}

/** 칸 안에 밤손님이 있으면 그쪽으로(가장자리에서 0.08 안쪽), 없으면 칸 한가운데로 */
function aimIn(ctx: BossCtx, k: number, i: number): number {
  const b = ctx.boss;
  const c = slotAngle(ctx, k, i);
  const half = SLOT_ARC / 2;
  let best = Infinity;
  let off = 0;
  for (const p of ctx.world.players) {
    if (!p.alive || p.downed) continue;
    let diff = Math.atan2(p.y - b.y, p.x - b.x) - c;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > half) continue;
    const dist = Math.hypot(p.x - b.x, p.y - b.y);
    if (dist < best) {
      best = dist;
      off = diff;
    }
  }
  const lim = half - 0.08;
  return c + clamp(off, -lim, lim);
}

function shareOf(n: number): number {
  if (n <= 1) return 7;
  if (n === 2) return 5;
  if (n <= 4) return 4;
  return 3;
}

/** 껍질 받기: 홰 둘레 115 에 곁알 여덟(그 홰에 처음일 때만). 열린 칸으로 1.6초마다 틈새 쏘기 */
function rxShell(ctx: BossCtx, k: number): RxRun {
  const b = ctx.boss;
  let next = 0.4;
  let fireAt = Infinity;
  let aimed: number[] = [];
  return {
    tick(t) {
      if (at(t, 0.3) && b.data[K.shell(k)] !== 1) {
        const p = spots(ctx)[k]!;
        b.data[GA.ax(k)] = p.x;
        b.data[GA.ay(k)] = p.y;
        spin(b, k, 0, ctx.time);
        for (let i = 0; i < SLOTS; i++) sprout(ctx, k, i, 0.6);
        b.data[K.shell(k)] = 1;
        ctx.fx('dust', p.x, p.y + 10, { s: 1.6, c: P.paperShade });
      }
      if (b.data[K.shell(k)] !== 1) return;
      if (t >= fireAt - 1e-6) {
        fireAt = Infinity;
        const open = new Set(openSlots(ctx, k));
        const live = aimed.filter((i) => open.has(i));
        const c = shareOf(aimed.length);
        for (const i of live) {
          const a = aimIn(ctx, k, i);
          for (let j = 0; j < c; j++) {
            const ang = c <= 1 ? a : a + (j / (c - 1) - 0.5) * 0.5;
            ctx.shoot(b, { proj: 'eb.shard', x: b.x + Math.cos(ang) * 40, y: b.y + Math.sin(ang) * 40, angle: ang, speed: 240, damage: 8 });
          }
        }
        if (live.length > 0) ctx.fx('sfx', b.x, b.y, { str: 'hit_soft' });
      }
      if (t >= next - 1e-6) {
        next += 1.6;
        aimed = openSlots(ctx, k);
        if (aimed.length > 0) {
          for (const i of aimed) {
            ctx.zone(b, { x: b.x, y: b.y, angle: aimIn(ctx, k, i), shape: { kind: 'cone', r: 520, arc: 0.6 }, visual: 'telegraph', delay: 0.6, duration: 0, damage: 0 });
          }
          fireAt = t + 0.6;
        }
      }
    },
    close() {},
  };
}

/** 띠 받기: "홰 → 한가운데" 와 나란한 깃보라 띠 넷. 길 너비 300, 홰는 한가운데 길 끝 */
function rxBand(ctx: BossCtx, k: number): RxRun {
  const b = ctx.boss;
  const p = spots(ctx)[k]!;
  const a = Math.atan2(-p.y, -p.x);
  const L = 2600;
  let firstLay = true;
  relayReset(ctx, 'rxband');
  return {
    tick() {
      relay(ctx, 'rxband', 1.0, () => {
        const delay = firstLay ? 1.2 : 0.45;
        firstLay = false;
        for (const off of [-780, -260, 260, 780]) {
          ctx.zone(b, {
            x: p.x + Math.cos(a) * (L / 2) - Math.sin(a) * off,
            y: p.y + Math.sin(a) * (L / 2) + Math.cos(a) * off,
            angle: a,
            shape: { kind: 'rect', w: L, h: 220 },
            visual: 'wind',
            color: P.white,
            delay,
            duration: 1.0,
            tick: 0.5,
            damage: 4,
            slow: 0.3,
          });
        }
      });
    },
    close() {},
  };
}

/** 칼 받기: 1.8초마다 늦은 칼. 붉은 선(0.9초) → 표적의 지금 자리로 다시 놓인 선(0.6초 뒤 벤다) */
function rxBlade(ctx: BossCtx): RxRun {
  const b = ctx.boss;
  let next = 0.3;
  let cutAt = Infinity;
  const line = (delay: number, damage: number): void => {
    ctx.zone(b, {
      x: b.x,
      y: b.y,
      angle: ctx.aim(b),
      shape: { kind: 'line', len: 1400, width: 44 },
      visual: damage > 0 ? 'ink' : 'telegraph',
      color: P.cinnabar,
      delay,
      duration: 0,
      damage,
    });
  };
  return {
    tick(t) {
      if (t >= next - 1e-6) {
        next += 1.8;
        line(0.9, 0);
        cutAt = t + 0.9;
      }
      if (t >= cutAt - 1e-6) {
        cutAt = Infinity;
        line(0.6, 22);
        ctx.fx('sfx', b.x, b.y, { str: 'swish' });
      }
    },
    close() {},
  };
}

/** 똬리 받기: 홰를 가운데 둔 바깥 고리가 1100 에서 320 까지 조여 온다 */
function rxCoil(ctx: BossCtx, k: number, len: number): RxRun {
  const b = ctx.boss;
  const p = spots(ctx)[k]!;
  let firstLay = true;
  relayReset(ctx, 'coil');
  return {
    tick(t) {
      relay(ctx, 'coil', 0.5, () => {
        const R = 1100 - (1100 - 320) * Math.min(1, t / Math.max(0.1, len));
        const delay = firstLay ? 1.0 : 0.45;
        firstLay = false;
        ctx.zone(b, { x: p.x, y: p.y, shape: { kind: 'ring', r: 2600, width: 2600 - R }, visual: 'shadow', delay, duration: 0.5, tick: 0.5, damage: 8, slow: 0.3 });
      });
    },
    close() {},
  };
}

function openRx(ctx: BossCtx, kind: RxKind, k: number, len: number): RxRun {
  switch (kind) {
    case 'egg':
      return rxEgg(ctx);
    case 'lid':
      return rxLid(ctx);
    case 'ghost':
      return rxGhost(ctx, k);
    case 'shell':
      return rxShell(ctx, k);
    case 'band':
      return rxBand(ctx, k);
    case 'blade':
      return rxBlade(ctx);
    case 'coil':
      return rxCoil(ctx, k, len);
    case 'match':
      if (mates(ctx.world, 'seonsori').length === 0) callChoir(ctx);
      return { tick() {}, close() {} };
  }
}

/** 홰 k 에서 받기를 차리고 운다. 받기는 울음과 함께 걷는다. 다 울었으면 true */
function* crowWith(
  ctx: BossCtx,
  k: number,
  kinds: readonly RxKind[],
  opts: { charge: number; damage: number; radius: number; cut: number },
  creep = false,
): Generator<number, boolean, void> {
  const b = ctx.boss;
  ctx.stop(b);
  const runs = kinds.map((kind) => openRx(ctx, kind, k, opts.charge));
  let live = true;
  if (creep) b.data[K.creep] = 1;
  const done = yield* step(ctx.crow(opts), (t) => {
    ctx.stop(b);
    if (live && b.crow <= 0) {
      live = false;
      for (const r of runs) r.close();
      delete b.data[K.creep];
    }
    if (live) {
      if (creep) setDawn(ctx, dawnOf(b) + DAWN.creep * DT);
      for (const r of runs) r.tick(t);
    }
    keep(ctx);
  });
  if (live) for (const r of runs) r.close();
  delete b.data[K.creep];
  return done;
}

// ── 무늬 ───────────────────────────────────────────────────────────────────

/** 끊긴 울음 뒤: 홰에서 떨어져 홰 밑에 주저앉는다 */
function* fallOff(ctx: BossCtx, sec: number): Script {
  const b = ctx.boss;
  ctx.impulse(b, 0, 1, 260);
  ctx.fx('feathers', b.x, b.y - 20, { n: 8, c: P.henRust });
  ctx.fx('dust', b.x, b.y + 30, { s: 1.2 });
  yield* step(daze(ctx, sec, CHOKE), () => keep(ctx));
}

/** 1. 홰울음 */
function* hwaeureum(ctx: BossCtx): Script {
  const b = ctx.boss;
  const d = b.data;
  const k = crowPerch(ctx);
  if (perchAt(ctx) !== k) yield* leapTo(ctx, k, { airtime: paced(ctx, 0.8), radius: 80, damage: 12 });
  const hops = d[K.hops] ?? 0;
  d[K.hops] = hops + 1;
  if (hops % 3 === 0) ctx.bark(SUN);
  const slot = K.rx(ctx.phase);
  const n = d[slot] ?? 0;
  d[slot] = n + 1;
  const row = RX_TABLE[Math.min(ctx.phase, RX_TABLE.length - 1)]!;
  const kind = row[n % 2]!;
  const late = ctx.phase >= 3;
  const long = kind === 'lid' || kind === 'shell';
  const charge = late ? (long ? HWAE.chargeLateLong : HWAE.chargeLate) : long ? HWAE.chargeLong : HWAE.charge;
  const done = yield* crowWith(ctx, k, [kind], { charge, damage: HWAE.damage, radius: HWAE.radius, cut: late ? HWAE.cutLate : HWAE.cut });
  if (!done) {
    setDawn(ctx, dawnOf(b) - DAWN.cut);
    yield* fallOff(ctx, 2.4);
    yield* leapTo(ctx, nearestPerch(ctx), { airtime: paced(ctx, 0.8), radius: 80, damage: 12 });
  } else {
    setDawn(ctx, dawnOf(b) + DAWN.done);
    ctx.bark(BRIGHT);
  }
  yield* rest(ctx);
}

/** 2. 가지 옮기기: 다른 홰로 뛰어 내려앉으며 깃 고리 */
function* gajiomgigi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const ps = spots(ctx);
  const cur = perchAt(ctx);
  const items: number[] = [];
  const weights: number[] = [];
  for (let i = 0; i < ps.length; i++) {
    if (i === cur) continue;
    items.push(i);
    weights.push(sunWeight(ctx, ps[i]!.x));
  }
  const k = ctx.rng.weighted(items, weights);
  yield* leapTo(ctx, k, { airtime: paced(ctx, 0.8), radius: 90, damage: 14 });
  ctx.pattern(b, { shape: 'ring', proj: 'eb.feather', count: 10, speed: 200, damage: 7, angle: ctx.rng.angle() });
  ctx.fx('feathers', b.x, b.y - 20, { n: 8, c: P.henRust });
  yield* rest(ctx);
}

/** 3. 횃대 박차기: 발로 세 번 긁고 돌진. 박히면 틈 2.0초(둘째 돌진은 없다). 안 박히면 0.4초 미끄러진다. 단계 2–3 은 두 번 */
function* hwaetdaebakchagi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const n = ctx.phase >= 2 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const x0 = b.x;
    const y0 = b.y;
    const windup = i === 0 ? 0.9 : 0.6;
    const a = ctx.aim(b);
    yield* step(ctx.charge(a, { windup, speed: 820, dist: 1600, damage: 20, width: 70 }), (t) => {
      keep(ctx);
      if (t < windup && beat(t, 0.3)) ctx.fx('dust', b.x + b.facing * 16, b.y + 14, { s: 0.8 });
    });
    if (stuck(x0, y0, b, 1600)) {
      ctx.fx('shake', b.x, b.y, { s: 0.5 });
      ctx.fx('feathers', b.x, b.y - 20, { n: 10, c: P.henRust });
      ctx.bark(CLAW);
      yield* step(daze(ctx, 2.0), () => keep(ctx));
      break;
    }
    ctx.impulse(b, Math.cos(a), Math.sin(a), 300);
    ctx.fx('dust', b.x, b.y + 12, { a: a + Math.PI, s: 1.2 });
    yield* hold(ctx, 0.4, () => keep(ctx));
  }
  yield* leapTo(ctx, nearestPerch(ctx), { airtime: paced(ctx, 0.8), radius: 80, damage: 12 });
  yield* rest(ctx);
}

/** 4. 깃 뿌리기: windup 0.5 → 부채 7 × 3 (단계 2–3: 9) */
function* gitppurigi(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'windup');
  yield* wait(ctx, 0.5);
  yield* step(
    ctx.patternAndWait({
      shape: 'fan',
      proj: 'eb.feather',
      count: ctx.phase >= 2 ? 9 : 7,
      spread: 1.0,
      speed: 260,
      damage: 8,
      repeat: 3,
      interval: 0.4,
      rotate: 0.1,
      angle: ctx.aim(b),
    }),
    () => keep(ctx),
  );
  yield* rest(ctx);
}

/** 5. 홰치기: 홰에서 내려와 날개로 친다 → 둘레 깃 고리 → 홰로 */
function* hwaechigi(ctx: BossCtx): Script {
  const b = ctx.boss;
  const a0 = ctx.aim(b);
  yield* step(ctx.moveTo(b.x + Math.cos(a0) * 60, b.y + Math.sin(a0) * 60, 1.5, 0.3), () => keep(ctx));
  const a = ctx.aim(b);
  ctx.setAnim(b, 'windup');
  ctx.zone(b, { x: b.x, y: b.y, angle: a, shape: { kind: 'cone', r: 300, arc: 1.6 }, visual: 'slam', delay: 0.6, duration: 0, damage: 14 });
  yield* wait(ctx, 0.6);
  ctx.setAnim(b, 'attack');
  ctx.fx('feathers', b.x + Math.cos(a) * 60, b.y + Math.sin(a) * 60, { n: 6, a, c: P.henRust });
  yield* wait(ctx, 0.3);
  ctx.pattern(b, { shape: 'ring', proj: 'eb.feather', count: 12, speed: 180, damage: 7, angle: a });
  yield* leapTo(ctx, nearestPerch(ctx), { airtime: paced(ctx, 0.8), radius: 80, damage: 12 });
  yield* rest(ctx);
}

/** 6. 받는 소리: 산 선소리가 없을 때 가장 먼 홰에 선소리 하나 + 뒷소리 둘 */
function* banneunsori(ctx: BossCtx): Script {
  const b = ctx.boss;
  if (mates(ctx.world, 'seonsori').length > 0) {
    yield* wait(ctx, 0.1);
    return;
  }
  ctx.bark(CALL);
  ctx.setAnim(b, 'windup');
  yield* wait(ctx, 0.8);
  callChoir(ctx);
  yield* rest(ctx);
}

/** 7. 날이 밝는다: 동쪽에서 서쪽으로 세로 줄 열둘. 줄마다 그늘 한 칸(160). 뒤에 D = 0.5 + 틈 1.5초 */
function* nalibakneunda(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.bark(DAYBREAK);
  if (perchAt(ctx) !== 0) yield* leapTo(ctx, 0, { airtime: paced(ctx, 0.8), radius: 80, damage: 12 });
  const W = ctx.arena.w;
  const H = ctx.arena.h;
  const lo = -H / 2 + WAVE.gap / 2;
  const hi = H / 2 - WAVE.gap / 2;
  const t = nearestPlayer(ctx, b.x, b.y);
  let g = clamp(t !== null ? t.y : 0, lo, hi);
  let lines = 0;
  ctx.setAnim(b, 'attack');
  ctx.fx('flash', b.x, b.y, { s: 0.6, c: P.dawnHot });
  for (let k = 0; k < WAVE.lines; k++) {
    const x = W / 2 - WAVE.width / 2 - WAVE.step * k;
    if (x < -W / 2 - WAVE.width / 2 + 1) break;
    if (k > 0) {
      const s = ctx.rng.sign();
      const ng = g + s * WAVE.drift;
      g = ng < lo || ng > hi ? g - s * WAVE.drift : ng;
    }
    const delay = WAVE.delay + WAVE.every * k;
    const seg = (y0: number, len: number): void => {
      if (len < 4) return;
      ctx.zone(b, { x, y: y0, angle: Math.PI / 2, shape: { kind: 'line', len, width: WAVE.width }, visual: 'dawn', color: P.dawnHot, delay, duration: 0, damage: WAVE.damage });
    };
    // line 은 양 끝이 둥글게 width/2 만큼 더 나간다: 둥근 끝 사이가 그늘 160 이 되게 끝을 당긴다
    const lo2 = g - WAVE.gap / 2 - WAVE.width / 2;
    const hi2 = g + WAVE.gap / 2 + WAVE.width / 2;
    seg(-H / 2 - 20, lo2 + H / 2 + 20);
    seg(hi2, H / 2 + 20 - hi2);
    lines++;
  }
  ctx.fx('sfx', b.x, b.y, { str: 'dawn' });
  yield* wait(ctx, WAVE.delay + WAVE.every * Math.max(0, lines - 1) + 0.2);
  setDawn(ctx, DAWN.after);
  yield* step(daze(ctx, 1.5), () => keep(ctx));
  yield* rest(ctx);
}

/** 8. 첫 울음 (단계 3 첫 무늬): P0 에서 8초, 똬리 + 맞울음. 우는 동안 볕이 번진다 */
function* cheotureum(ctx: BossCtx): Script {
  if (perchAt(ctx) !== 0) yield* leapTo(ctx, 0, { airtime: paced(ctx, 0.8), radius: 80, damage: 12 });
  ctx.bark(SUN);
  const done = yield* crowWith(ctx, 0, ['coil', 'match'], FIRST_CROW, true);
  if (!done) {
    setDawn(ctx, 0);
    yield* step(daze(ctx, 4.0, CHOKE), () => keep(ctx));
    yield* rest(ctx);
    return;
  }
  setDawn(ctx, 1);
  yield* nalibakneunda(ctx);
}

/** 쉼만 하는 자리: 고를 것이 없어 무늬 밖(엔진의 쉼)에 오래 머물러 볕이 끊기지 않게 */
function* sit(ctx: BossCtx): Script {
  yield* rest(ctx);
}

const P_CROW: BossPattern = { id: 'hwaeureum', weight: 3, cooldown: 11, run: hwaeureum };
const P_CROW_LATE: BossPattern = { id: 'hwaeureum', weight: 3, cooldown: 9, run: hwaeureum };
const P_HOP: BossPattern = { id: 'gajiomgigi', weight: 2, cooldown: 4, run: gajiomgigi };
const P_KICK: BossPattern = { id: 'hwaetdaebakchagi', weight: 3, cooldown: 5, range: [250, 1600], run: hwaetdaebakchagi };
const P_FEATHER: BossPattern = { id: 'gitppurigi', weight: 3, cooldown: 3, range: [0, 900], run: gitppurigi };
const P_SLAP: BossPattern = { id: 'hwaechigi', weight: 2, cooldown: 4, range: [0, 320], run: hwaechigi };
const P_CALL: BossPattern = { id: 'banneunsori', weight: 1, cooldown: 20, run: banneunsori };
const P_DAWN: BossPattern = { id: 'nalibakneunda', run: nalibakneunda };
const P_FIRST: BossPattern = { id: 'cheotureum', weight: 1, cooldown: 30, run: cheotureum };
const P_SIT: BossPattern = { id: 'hwae', weight: 0.3, cooldown: 0, run: sit };

/** 날이 밝는다가 먼저, 그다음 단계의 첫 무늬 */
function lead(head: BossPattern): (c: BossCtx) => BossPattern | null {
  return (c) => {
    if (dawnOf(c.boss) >= 1 - 1e-6) return P_DAWN;
    if (first(c)) return head;
    return null;
  };
}

// ── 단계 들어서기 ──────────────────────────────────────────────────────────

/** 단계 1: P0 에 올라 목을 뺀다 → 받는 소리 무리 */
function* enter1(ctx: BossCtx): Script {
  const b = ctx.boss;
  const t0 = ctx.time;
  tidy(ctx);
  if (perchAt(ctx) !== 0) yield* leapTo(ctx, 0, { airtime: 0.8, radius: 80, damage: 0 }, keepEnter);
  ctx.setAnim(b, 'windup');
  yield* wait(ctx, 0.8, keepEnter);
  ctx.bark(CALL);
  callChoir(ctx);
  ctx.setAnim(b, 'idle');
  yield* wait(ctx, Math.max(0, 2.4 - (ctx.time - t0)), keepEnter);
}

/** 단계 2: 꼬리를 턴다 */
function* enter2(ctx: BossCtx): Script {
  const b = ctx.boss;
  tidy(ctx);
  ctx.setAnim(b, 'hurt');
  ctx.fx('feathers', b.x - b.facing * 30, b.y - 10, { n: 12, c: P.henBlack });
  yield* wait(ctx, 0.6, keepEnter);
  ctx.setAnim(b, 'idle');
  yield* wait(ctx, 1.4, keepEnter);
}

/** 단계 3: 옮겨 앉기. 옛 첫닭이 떨어지고 다음 가지의 닭이 P0 에 옮겨 앉는다 */
function* enter3(ctx: BossCtx): Script {
  const b = ctx.boss;
  tidy(ctx);
  ctx.setAnim(b, 'spawn');
  ctx.impulse(b, 0, 1, 300);
  ctx.fx('feathers', b.x, b.y - 30, { n: 22, s: 1.5, c: P.henBrown });
  ctx.fx('shake', b.x, b.y, { s: 0.5 });
  ctx.fx('sfx', b.x, b.y, { str: 'squawk' });
  yield* hold(ctx, 1.8, (t) => {
    keepEnter(ctx);
    if (at(t, 0.6)) ctx.bark(FELL);
  });
  yield* leapTo(ctx, 0, { airtime: 1.0, radius: 80, damage: 0 }, keepEnter);
  ctx.setAnim(b, 'hurt');
  ctx.bark(HEIR);
  ctx.heal(b, 0.08 * b.maxHp);
  ctx.fx('feathers', b.x, b.y - 20, { n: 8, c: P.henRust });
  yield* wait(ctx, 0.6, keepEnter);
  ctx.setAnim(b, 'idle');
  yield* wait(ctx, 1.6, keepEnter);
}

/**
 * 쓰러질 때 (3.5초): 홰에서 떨어져 날개를 한 번 펴고 엎드린다 → 엎드린 몸이 땅에 잠긴다(0.9초). 울지 않는다.
 * 엎드린 뒤 남은 알은 가까운 것부터 금 가 껍데기만 흩고, 헛첫닭은 깃으로 흩어진다(처치가 아니다). 나머지 곁닭은 엎드렸다가
 * 첫닭을 따라 땅에 잠긴다(엔진). 동쪽 볕은 제 수명대로 걷힌다
 */
function* death(ctx: BossCtx): Script {
  const b = ctx.boss;
  ctx.setAnim(b, 'stun');
  ctx.fx('feathers', b.x, b.y - 20, { n: 14, c: P.henRust });
  let queue: Enemy[] = [];
  let gap = 0.08;
  // 쓰러진 몸의 stun 은 엎드린 자세, fly 는 엎드린 채 날개를 한 번 편다(리그)
  yield* hold(ctx, 2.6, (t) => {
    ctx.stop(b);
    if (at(t, 0.8)) {
      ctx.setAnim(b, 'fly');
      ctx.fx('feathers', b.x, b.y - 30, { n: 6, c: P.henBrown });
    }
    if (at(t, 1.3)) {
      ctx.setAnim(b, 'stun');
      ctx.fx('dust', b.x, b.y + 12, { s: 1.0 });
      const near = (e: Enemy): number => Math.hypot(e.x - b.x, e.y - b.y);
      queue = [...EGG_IDS, 'heotcheotdak'].flatMap((id) => mates(ctx.world, id)).sort((p, q) => near(p) - near(q));
      gap = Math.min(0.08, 1.0 / Math.max(1, queue.length));
    }
    if (t > 1.3 && queue.length > 0 && beat(t - 1.3, gap)) {
      const o = queue.shift()!;
      if (!o.dead) ctx.expire(o);
    }
  });
  for (const o of queue) if (!o.dead) ctx.expire(o);
  yield* sinkAway(ctx);
}

const EARLY = [P_CROW, P_HOP, P_KICK, P_FEATHER, P_SLAP, P_SIT];

export default defineBoss({
  id: 'cheotdak',
  name: CHEOTDAK_NAME,
  title: { ko: '첫 가지의 닭' },
  act: 5,
  look: CHEOTDAK_LOOK,
  overlay: 'cheotdak',
  hp: 8000,
  speed: 150,
  radius: CHEOTDAK_RADIUS,
  touch: 12,
  theme: 3,
  bar: { paper: P.paperLit, ink: P.ink, seal: '첫', edge: 'ember' },
  phases: [
    { until: 0.74, patterns: ahead(lead(P_CROW), EARLY), rest: [0.05, 0.05], move: { kind: 'static' } },
    { until: 0.5, enter: enter1, patterns: ahead(lead(P_CROW), [...EARLY, P_CALL]), rest: [0.05, 0.05], move: { kind: 'static' }, speedMul: PACE[1] },
    { until: 0.25, enter: enter2, patterns: ahead(lead(P_CROW), [...EARLY, P_CALL]), rest: [0.05, 0.05], move: { kind: 'static' }, speedMul: PACE[2] },
    {
      until: 0,
      enter: enter3,
      patterns: ahead(lead(P_FIRST), [P_CROW_LATE, P_HOP, P_KICK, P_FEATHER, P_SLAP, P_CALL, P_FIRST, P_SIT]),
      rest: [0.05, 0.05],
      move: { kind: 'static' },
      speedMul: PACE[3],
      // 물려받은 닭은 볏이 작다(몸빛 · 다리 끈은 덧그림이 그린다). 이 단계의 spawn 은 엔진이 단계 2 모습으로 그린다
      look: { comb: 'rose' },
    },
  ],
  intro: [{ ko: '가지 끝에 작은 닭이 앉아 있다.' }, { ko: '동쪽을 보며 목을 가다듬는다.' }],
  outro: { ko: '가지가 비었다. 누가 옮겨 앉을지 모른다.' },
  blurb: CHEOTDAK_BLURB,
  lore: [
    { ko: '첫닭은 제 이름이 없다. 그 가지에 앉은 닭을 그리 부른다.' },
    { ko: '제 울음이 해를 띄운다고 믿는다. 안 울어 본 적이 없다.' },
    { ko: '한 번도 다 울지 못하게 하면 뿌리 밑이 보인다.' },
  ],
  death,
});
