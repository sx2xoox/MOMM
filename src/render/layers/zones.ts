/**
 * 장판. 전조(age < delay)는 테두리와 "차오르는" 안쪽 면으로, 활성은 기운마다 다른 평평한 무늬로 그린다.
 * 닭의 장판은 더운 색에 먹 테두리, 밤손님의 장판은 찬 색에 조용하게.
 *
 * 싸움터를 가로지르는 긴 띠(isBandZone)는 면을 옅게 두고, 굳은 더운 테두리 · 붓 빗금 · 미는 쪽(바람이면 부는 쪽)으로
 * 흐르는 무늬로 그린다. 화면을 덮지 않으면서도 밟으면 안 되는 자리로 읽히게.
 * 끈적한 것(web: 양념 · 흰자 · 노른자 · 떡)은 윤기 도는 덩이와 맺힌 방울, 진한 가장자리로 그린다.
 */
import { clamp01, hash01, TAU } from '@/core/math';
import type { Zone, ZoneShape } from '@/sim/types';
import type { Camera } from '../camera';
import type { Color, ZoneVisual } from '../look';
import { lightOf, P, shadeOf } from '../palette';
import { traceZone, zoneCenter, zoneContains, zoneOutline, zoneReach } from './zoneShapes';

type G = CanvasRenderingContext2D;

interface Tone {
  /** 몸 색 */
  a: Color;
  /** 밝은 강조색 */
  b: Color;
}

const HOSTILE: Record<ZoneVisual, Tone> = {
  telegraph: { a: P.vermilion, b: P.persimmon },
  fire: { a: P.persimmon, b: P.dawn },
  frost: { a: '#f4b98a', b: P.dawnHot },
  poison: { a: '#dc9a2c', b: P.dawnHot },
  shock: { a: P.dawn, b: P.dawnHot },
  shadow: { a: P.cinnabar, b: P.vermilion },
  moon: { a: P.dawn, b: P.dawnHot },
  wind: { a: P.persimmon, b: P.dawnHot },
  ink: { a: P.glaze, b: P.persimmon },
  dawn: { a: P.dawn, b: P.dawnHot },
  slam: { a: P.vermilion, b: P.dawn },
  beam: { a: P.vermilion, b: P.dawnHot },
  heal: { a: P.persimmon, b: P.dawn },
  web: { a: '#e9b48a', b: P.dawnHot },
  gonu: { a: '#e9b48a', b: P.dawnHot },
};

const FRIENDLY: Record<ZoneVisual, Tone> = {
  telegraph: { a: P.celadon, b: P.ice },
  fire: { a: P.wisp, b: P.ice },
  frost: { a: P.ice, b: P.white },
  poison: { a: P.venom, b: P.celadon },
  shock: { a: P.violet, b: P.moon },
  shadow: { a: P.shade, b: P.violet },
  moon: { a: P.moon, b: P.white },
  wind: { a: P.jade, b: P.celadon },
  ink: { a: '#0b0d18', b: P.shade },
  dawn: { a: P.moon, b: P.white },
  slam: { a: P.celadon, b: P.ice },
  beam: { a: P.wisp, b: P.white },
  heal: { a: P.jade, b: P.celadon },
  web: { a: P.celadon, b: P.ice },
  gonu: { a: P.ice, b: P.white },
};

type EdgeKind = 'smooth' | 'flame' | 'spike' | 'wobble' | 'zig' | 'splat' | 'ray' | 'goo';

const EDGE: Record<ZoneVisual, EdgeKind> = {
  telegraph: 'smooth',
  fire: 'flame',
  frost: 'spike',
  poison: 'wobble',
  shock: 'zig',
  shadow: 'wobble',
  moon: 'smooth',
  wind: 'smooth',
  ink: 'splat',
  dawn: 'ray',
  slam: 'smooth',
  beam: 'smooth',
  heal: 'wobble',
  web: 'goo',
  gonu: 'smooth',
};

/** 스스로 빛나는 장판의 빛 세기 (빛 층이 읽는다). 0 이면 빛을 내지 않는다 */
const GLOW: Record<ZoneVisual, number> = {
  telegraph: 0.35,
  fire: 0.8,
  frost: 0.4,
  poison: 0.35,
  shock: 0.75,
  shadow: 0,
  moon: 0.6,
  wind: 0.25,
  ink: 0,
  dawn: 1,
  slam: 0.6,
  beam: 0.9,
  heal: 0.45,
  web: 0.2,
  gonu: 0.3,
};

const tone = (z: Zone): Tone => {
  const t = (z.team === 1 ? HOSTILE : FRIENDLY)[z.visual] ?? (z.team === 1 ? HOSTILE.telegraph : FRIENDLY.telegraph);
  return z.color ? { a: z.color, b: t.b } : t;
};

/**
 * 닭이 고른 장판 색이 테두리로 서지 못하는가: 아주 옅은 색(흰 · 소색 · 뼈 · 새벽빛)은 빛이나 종이로 읽히고,
 * 아주 짙은 색(먹)은 밤 바닥에 묻힌다. 세 채널의 가장 작은 값 · 가장 큰 값으로 가른다
 */
export function isFaintTone(c: Color): boolean {
  if (c.length !== 7 || c[0] !== '#') return false;
  const n = parseInt(c.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return Math.min(r, g, b) >= 190 || Math.max(r, g, b) <= 70;
}

/**
 * 닭 장판의 테두리 색. 몸은 닭이 고른 색 그대로 두되, 그 색이 옅거나 짙어 서지 못하면 테두리만 닭의 더운 색으로
 * 긋는다(감색, 때가 가까우면 주홍). 감색은 붉은 흙바닥에도 묻히지 않는다 (bandEdge 와 같은 까닭)
 */
function rimOf(z: Zone, tn: Tone, hot: boolean): Color {
  if (z.team === 1 && z.color && isFaintTone(z.color)) return hot ? P.vermilion : P.persimmon;
  return hot ? tn.b : tn.a;
}

// ── 긴 띠 ────────────────────────────────────────────────────────────────────

/**
 * 띠로 그리지 않는 기운. 거짓 새벽(dawn)은 밝아지는 것 자체가 위험의 말이고 씻김 층이 따로 덮는다.
 * 고누판 · 빛줄기 · 거짓 띠(heal) · 표식(telegraph)은 제 무늬가 곧 뜻이다
 */
const NOT_BAND: Partial<Record<ZoneVisual, true>> = { dawn: true, gonu: true, beam: true, heal: true, telegraph: true };
/** 띠의 긴 변 하한 (화면 너비의 절반쯤) */
export const BAND_MIN_LONG = 700;
/** 띠의 짧은 변 하한 (이보다 가는 선은 제 무늬로 충분히 읽힌다) */
export const BAND_MIN_SHORT = 80;

/** 띠의 자리: 꼴 좌표에서 (cx, 0) 으로 옮기고 rot 만큼 돌리면 긴 쪽이 x, 가운데가 원점. 반길이 A · 반두께 B */
interface BandFrame {
  cx: number;
  rot: number;
  A: number;
  B: number;
}

const bf: BandFrame = { cx: 0, rot: 0, A: 0, B: 0 };

function bandFrame(z: Zone, out: BandFrame): boolean {
  if (z.team !== 1 || z.duration <= 0 || NOT_BAND[z.visual] === true) return false;
  const s = z.shape;
  if (s.kind === 'rect') {
    const L = Math.max(s.w, s.h);
    const S = Math.min(s.w, s.h);
    if (L < BAND_MIN_LONG || S < BAND_MIN_SHORT) return false;
    out.cx = 0;
    out.rot = s.h > s.w ? Math.PI / 2 : 0;
    out.A = L / 2;
    out.B = S / 2;
    return true;
  }
  if (s.kind === 'line') {
    if (s.len + s.width < BAND_MIN_LONG || s.width < BAND_MIN_SHORT) return false;
    out.cx = s.len / 2;
    out.rot = 0;
    out.A = s.len / 2 + s.width / 2;
    out.B = s.width / 2;
    return true;
  }
  return false;
}

/**
 * 싸움터를 가로지르는 긴 띠인가: 닭의 오래 남는(duration > 0) 네모 · 선 가운데 긴 변 700 · 짧은 변 80 이상.
 * 보스를 가리지 않고 꼴과 수명으로만 고른다
 */
export function isBandZone(z: Zone): boolean {
  return bandFrame(z, bf);
}

/**
 * 띠의 테두리 · 빗금 색: 늘 감색 (흰 깃보라 띠라도 테두리는 닭의 색이다). 주홍은 붉은 흙바닥(계룡의 굴)에 묻히고,
 * 누런 빛(dawn)은 주울 것의 치자색에 가깝다
 */
function bandEdge(_z: Zone): Color {
  return P.persimmon;
}

/** 띠의 몸: 바닥을 누르는 먹과 그 위의 옅은 감색 (drawZones 는 겹친 띠를 한 길로 모아 한 번에 칠한다) */
function bandBody(g: G, dark: boolean, k: number): void {
  g.globalAlpha = (dark ? 0.3 : 0.16) * k;
  g.fillStyle = P.black;
  g.fill();
  g.globalAlpha = (dark ? 0.08 : 0.1) * k;
  g.fillStyle = P.persimmon;
  g.fill();
}

/** 넓이 (월드 단위²) */
function zoneArea(s: ZoneShape): number {
  switch (s.kind) {
    case 'circle':
      return Math.PI * s.r * s.r;
    case 'ring': {
      const ri = Math.max(0, s.r - s.width);
      return Math.PI * (s.r * s.r - ri * ri);
    }
    case 'rect':
      return s.w * s.h;
    case 'cone':
      return 0.5 * s.r * s.r * s.arc;
    case 'line':
      return s.len * s.width + Math.PI * (s.width / 2) ** 2;
  }
}

/** 화면을 넓게 덮는 닭의 장판(띠가 아닌 것)을 덜 칠하는 몫 0..1: 넓이 25만에서 시작해 90만(화면 하나쯤)에서 다 */
export const FLOOD_FROM = 250_000;
export const FLOOD_FULL = 900_000;
function floodOf(z: Zone): number {
  if (z.team !== 1) return 0;
  return clamp01((zoneArea(z.shape) - FLOOD_FROM) / (FLOOD_FULL - FLOOD_FROM));
}

/** 번쩍임 세기: fill = 면을 덮는 몫, edge = 테두리 */
const flashOut = { fill: 0, edge: 0 };
/**
 * 한 번 터지는 장판과 켜지는 순간(0.22초)만 면을 덮어 번쩍인다. 오래 남는 장판이 틱마다 다시 켜는 pulse 는 테두리만
 * 조금 굵힌다(넓은 면이 0.5초마다 깜빡이지 않게. 피해 없는 자세의 먹 부채꼴도 틱은 돈다). 이어 받아 켜진 장은 번쩍이지 않는다
 */
function flashOf(z: Zone, flood: number): { fill: number; edge: number } {
  const p = z.pulse;
  if (p <= 0.02 || quiet.has(z.id)) {
    flashOut.fill = 0;
    flashOut.edge = 0;
  } else if (z.duration <= 0 || z.age - z.delay < 0.22) {
    flashOut.fill = p * (1 - 0.6 * flood);
    flashOut.edge = p;
  } else {
    flashOut.fill = 0;
    flashOut.edge = p * 0.35 * (1 - flood);
  }
  return flashOut;
}

// ── 이어 까는 전조 ───────────────────────────────────────────────────────────

/**
 * 같은 자리에 같은 기운으로 이어 까는 장판(계룡의 조인 땅, 첫닭의 동쪽 볕처럼 1초마다 새 장을 까는 것).
 *  - 새 장의 전조가 켜져 있는 앞 장 안에 다 들면(relay): 새로 알릴 것이 없다. 그리지도, 빛내지도 않는다.
 *  - 일부만 들면(partial): 앞 장 밖으로 새로 드는 자리만 그린다(넓어지는 볕, 한 칸 더 조이는 띠).
 *  - 새 장이 앞 장을 다 덮으면 앞 장은 끝에 옅어지지 않는다(held): 바꿔 끼는 순간 화면이 어두워졌다 밝아지지 않게.
 *  - 이어 받아 켜진 장은 켜지는 순간 번쩍이지 않는다(quiet).
 * drawZones 가 프레임마다 다시 고른다
 */
const relay = new Set<number>();
const partial = new Map<number, Zone>();
const held = new Set<number>();
const quiet = new Set<number>();
/** 이어 받는 전조였던 장 (켜지는 순간을 알아보려고 장이 있는 동안 남긴다) */
const handed = new Set<number>();
/** 전조마다 지난 프레임의 앞 장과 다 들었는가: 앞 장이 한두 틱 먼저 꺼져도 켜질 때까지 같은 판단을 이어 간다 */
const lastPred = new Map<number, { o: Zone; all: boolean }>();
const present = new Set<number>();
const samp: number[] = [];

/** a 의 꼴(안쪽으로 2 만큼 들인 테두리 점과 가운데)이 b 의 꼴 안에 몇 개 드는가. [든 수, 모든 수] */
const cover: [number, number] = [0, 0];
function coverage(a: Zone, b: Zone): [number, number] {
  const s = a.shape;
  const R = zoneReach(s);
  const loops = zoneOutline(s, Math.max(10, Math.min(60, R / 14)), samp);
  let n = 0;
  for (const c of loops) n += c;
  const ca = Math.cos(a.angle);
  const sa = Math.sin(a.angle);
  const cb = Math.cos(b.angle);
  const sb = Math.sin(b.angle);
  let hit = 0;
  const test = (lx: number, ly: number): void => {
    const wx = a.x + lx * ca - ly * sa;
    const wy = a.y + lx * sa + ly * ca;
    const dx = wx - b.x;
    const dy = wy - b.y;
    if (zoneContains(b.shape, dx * cb + dy * sb, -dx * sb + dy * cb)) hit++;
  };
  for (let i = 0; i < n; i++) test(samp[i * 4]! - samp[i * 4 + 2]! * 2, samp[i * 4 + 1]! - samp[i * 4 + 3]! * 2);
  const c = zoneCenter(s);
  test(c.x, c.y);
  cover[0] = hit;
  cover[1] = n + 1;
  return cover;
}

function markRelays(zones: readonly Zone[]): void {
  relay.clear();
  partial.clear();
  held.clear();
  quiet.clear();
  present.clear();
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i]!;
    if (z.dead || z.duration <= 0) continue;
    present.add(z.id);
    if (z.age >= z.delay) {
      // 이어 받는 전조였던 장이 막 켜졌다
      if (handed.has(z.id) && z.age - z.delay < 0.3) quiet.add(z.id);
      continue;
    }
    const left = z.delay - z.age;
    const rz = zoneReach(z.shape);
    let best: Zone | null = null;
    let bestHit = 0;
    let all = false;
    for (let j = 0; j < zones.length; j++) {
      const o = zones[j]!;
      if (o === z || o.dead || o.duration <= 0 || o.age < o.delay || o.team !== z.team || o.visual !== z.visual) continue;
      if (Math.abs(o.angle - z.angle) > 0.01) continue;
      // 앞 장이 새 장이 켜질 때까지 버티는가
      if (o.delay + o.duration - o.age < left - 0.06) continue;
      if (Math.hypot(o.x - z.x, o.y - z.y) > rz + zoneReach(o.shape)) continue;
      const [hit, n] = coverage(z, o);
      if (hit === 0 || hit <= bestHit) continue;
      best = o;
      bestHit = hit;
      all = hit === n;
      if (all) break;
    }
    if (best === null) {
      // 앞 장이 새 장보다 한두 틱 먼저 꺼졌다(이어 까는 박자가 다시 맞춰질 때): 남은 동안은 앞의 판단대로
      const was = lastPred.get(z.id);
      if (was === undefined || left > 0.1) continue;
      best = was.o;
      all = was.all;
    } else lastPred.set(z.id, { o: best, all });
    if (all) relay.add(z.id);
    else partial.set(z.id, best);
    handed.add(z.id);
    const [back, m] = coverage(best, z);
    if (back === m) held.add(best.id);
  }
  for (const id of handed) if (!present.has(id)) handed.delete(id);
  for (const id of lastPred.keys()) if (!present.has(id)) lastPred.delete(id);
}

/** 이어 까는 장판의 전조인가: 켜져 있는 앞 장 안에 다 들어 그리지 않는 것 (이번 프레임의 drawZones 가 고른 것) */
export function isRelayTell(z: Zone): boolean {
  return relay.has(z.id);
}

/** 켜져 있는 같은 기운의 앞 장에 겹쳐 이어 까는 전조인가 (다 들든 일부만 들든). 가장자리 표시는 이런 전조에 뜨지 않는다 */
export function isHandOffTell(z: Zone): boolean {
  return relay.has(z.id) || partial.has(z.id);
}

// ── 빛 ──────────────────────────────────────────────────────────────────────

export interface ZoneGlow {
  /** 차오른 면의 빛 세기 */
  strength: number;
  /** 차오른 정도 0..1 (traceZone 의 k) */
  fill: number;
  /** 꼴 전체에 까는 빛 (전조의 테두리가 어둠에 묻히지 않게). 0 이면 없음 */
  whole: number;
  warm: boolean;
}

const glowOut: ZoneGlow = { strength: 0, fill: 1, whole: 0, warm: true };

/**
 * 장판이 내는 빛. 닭의 장판은 어둠 속에서도 제 색으로 보여야 하므로 언제나 얼마쯤은 빛난다.
 * 긴 띠는 조금만 빛난다(화면이 통째로 밝아지지 않게). 이어 까는 전조는 빛내지 않는다.
 * 돌려주는 객체는 재사용한다(다음 호출 전에 다 쓸 것).
 */
export function zoneGlow(z: Zone): ZoneGlow | null {
  const hostile = z.team === 1;
  const out = glowOut;
  out.warm = hostile;
  const band = bandFrame(z, bf);
  const flood = band ? 0 : floodOf(z);
  if (z.age < z.delay) {
    if (!hostile || relay.has(z.id)) return null;
    const p = clamp01(z.age / Math.max(0.001, z.delay));
    // 띠의 전조는 여럿이 겹쳐 깔리므로(흰닭의 격자) 빛이 쌓여 바닥이 하얘지지 않게 낮게
    out.whole = band ? 0.05 : 0.2 * (1 - 0.5 * flood);
    out.strength = band ? 0.06 + 0.1 * p : (0.16 + 0.3 * p) * (1 - 0.5 * flood);
    out.fill = p;
    return out;
  }
  const k = GLOW[z.visual] ?? 0;
  out.whole = 0;
  out.fill = 1;
  if (band) out.strength = 0.1 * lifeFade(z);
  else if (hostile) out.strength = Math.max(0.34, 0.7 * k) * lifeFade(z) * (1 - 0.6 * flood);
  else out.strength = 0.3 * k * lifeFade(z);
  return out.strength > 0.01 ? out : null;
}

/**
 * 거짓 새벽(dawn) 장판이 바닥 위에 더하는 누런 빛의 몫 0..1 (씻김 층이 곱한다). 끝에 옅어지되 다음 장이 이어 받으면 그대로,
 * 화면을 넓게 덮으면(첫닭의 동쪽 볕) 덜 더한다
 */
export function dawnWash(z: Zone): number {
  if (z.duration <= 0) return Math.max(0.3, z.pulse);
  return lifeFade(z) * (1 - 0.6 * floodOf(z));
}

/** 사라지기 직전에 옅어진다 (다음 장이 다 덮고 이어 받는 장은 옅어지지 않는다) */
function lifeFade(z: Zone): number {
  if (z.duration <= 0) return Math.max(0.25, z.pulse);
  if (held.has(z.id)) return 1;
  const left = z.delay + z.duration - z.age;
  return clamp01(left / 0.3);
}

const outline: number[] = [];
const poly: number[] = [];
const pts: number[] = [];

/** 꼴 안의 자리 n 개를 고른다(개체 id 로 정해져 프레임마다 같다). pts 에 [x, y, …] */
function interior(shape: ZoneShape, id: number, n: number, margin: number): number {
  pts.length = 0;
  const R = zoneReach(shape);
  let x0 = -R;
  let y0 = -R;
  let w = R * 2;
  let h = R * 2;
  if (shape.kind === 'rect') {
    x0 = -shape.w / 2;
    y0 = -shape.h / 2;
    w = shape.w;
    h = shape.h;
  } else if (shape.kind === 'line') {
    x0 = 0;
    y0 = -shape.width / 2;
    w = shape.len;
    h = shape.width;
  }
  let seed = Math.imul(id | 0, 0x2545f491) | 0;
  for (let i = 0; i < n; i++) {
    for (let tries = 0; tries < 6; tries++) {
      seed = (seed + 0x6d2b79f5) | 0;
      const x = x0 + margin + hash01(seed) * Math.max(0, w - margin * 2);
      const y = y0 + margin + hash01(seed ^ 0x5bd1e995) * Math.max(0, h - margin * 2);
      if (zoneContains(shape, x, y)) {
        pts.push(x, y);
        break;
      }
    }
  }
  return pts.length >> 1;
}

/** 움직이는 가장자리를 가진 꼴의 길을 낸다. 돌려주는 값: ring 처럼 구멍이 있는가 */
function traceEdge(g: G, shape: ZoneShape, kind: EdgeKind, id: number, t: number, amp: number): boolean {
  if (kind === 'smooth') {
    traceZone(g, shape);
    return shape.kind === 'ring';
  }
  const step = kind === 'ray' ? 16 : kind === 'spike' ? 9 : 12;
  const loops = zoneOutline(shape, step, outline);
  let o = 0;
  const flick = Math.floor(t * 13);
  for (let l = 0; l < loops.length; l++) {
    const n = loops[l]!;
    poly.length = 0;
    for (let i = 0; i < n; i++) {
      const x = outline[o]!;
      const y = outline[o + 1]!;
      const nx = outline[o + 2]!;
      const ny = outline[o + 3]!;
      o += 4;
      let d = 0;
      switch (kind) {
        case 'flame': {
          // 혀: 하나 걸러 하나가 솟고, 솟는 높이가 제각각 일렁인다
          const w = 0.5 + 0.5 * Math.sin(i * 2.3 + t * 7 + id);
          d = i % 2 ? amp * (0.35 + 0.65 * w * w) : -amp * 0.12;
          break;
        }
        case 'spike':
          d = i % 3 === 0 ? amp * (0.7 + 0.3 * hash01(id * 31 + i)) : i % 3 === 1 ? amp * 0.1 : -amp * 0.1;
          break;
        case 'wobble':
          d = amp * (0.6 * Math.sin(i * 1.3 + t * 2.4 + id) + 0.4 * Math.sin(i * 2.9 - t * 1.7));
          break;
        case 'zig':
          d = (i % 2 ? 1 : -1) * amp * (0.35 + 0.65 * hash01(id * 131 + i * 17 + flick));
          break;
        case 'splat':
          d = amp * (hash01(id * 57 + i * 13) * 1.5 - 0.4);
          break;
        case 'ray':
          d = i % 2 ? amp * (0.7 + 0.3 * Math.sin(t * 3.1 + i * 1.7)) : -amp * 0.15;
          break;
        case 'goo':
          // 끈적하게 번진 가장자리: 제각각 불룩하고, 아주 천천히 배어 나온다
          d = amp * (0.65 * (hash01(id * 57 + i * 13) * 2 - 0.7) + 0.35 * Math.sin(i * 0.9 + t * 0.8 + id));
          break;
      }
      poly.push(x + nx * d, y + ny * d);
    }
    if (kind === 'wobble' || kind === 'splat' || kind === 'goo') {
      // 매끈하게: 가운뎃점을 지나는 곡선
      const lx = poly[(n - 1) * 2]!;
      const ly = poly[(n - 1) * 2 + 1]!;
      g.moveTo((lx + poly[0]!) / 2, (ly + poly[1]!) / 2);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        g.quadraticCurveTo(poly[i * 2]!, poly[i * 2 + 1]!, (poly[i * 2]! + poly[j * 2]!) / 2, (poly[i * 2 + 1]! + poly[j * 2 + 1]!) / 2);
      }
    } else {
      g.moveTo(poly[0]!, poly[1]!);
      for (let i = 1; i < n; i++) g.lineTo(poly[i * 2]!, poly[i * 2 + 1]!);
    }
    g.closePath();
  }
  return loops.length > 1;
}

function fill(g: G, holes: boolean): void {
  if (holes) g.fill('evenodd');
  else g.fill();
}

// ── 전조 ─────────────────────────────────────────────────────────────────────

function drawTelegraph(g: G, z: Zone, time: number): void {
  const shape = z.shape;
  const hostile = z.team === 1;
  const band = hostile && bandFrame(z, bf);
  // 긴 띠의 전조: 감색으로, 덜 짙게 (몇 장이 한꺼번에 차올라 엇갈려도 겹친 자리가 누렇게 바래지 않게). 차오르는 때는 같다
  const tn = band ? { a: bandEdge(z), b: bandEdge(z) } : tone(z);
  // 화면을 넓게 덮는 전조는 면을 덜 칠한다(테두리와 앞 가장자리는 그대로)
  const fl = band ? 0 : 1 - 0.4 * floodOf(z);
  const p = clamp01(z.age / Math.max(0.001, z.delay));
  const ring = shape.kind === 'ring';

  if (!hostile) {
    g.globalAlpha = 0.07 + 0.05 * p;
    g.fillStyle = tn.a;
    g.beginPath();
    traceZone(g, shape, p);
    fill(g, ring);
    g.globalAlpha = 0.42;
    g.strokeStyle = tn.a;
    g.lineWidth = 1.5;
    g.beginPath();
    traceZone(g, shape);
    g.stroke();
    g.globalAlpha = 1;
    return;
  }

  // 닿을 자리 전체: 옅게
  g.globalAlpha = band ? 0.05 : 0.1 * fl;
  g.fillStyle = tn.a;
  g.beginPath();
  traceZone(g, shape);
  fill(g, ring);

  // 차오르는 면: 때가 가까울수록 짙고 밝다
  const hot = p > 0.82;
  g.globalAlpha = band ? 0.08 + 0.12 * p + (hot ? 0.05 : 0) : (0.2 + 0.2 * p + (hot ? 0.12 : 0)) * fl;
  g.fillStyle = hot ? tn.b : tn.a;
  g.beginPath();
  traceZone(g, shape, p);
  fill(g, ring);
  // 차오르는 면의 앞 가장자리
  g.globalAlpha = 0.85;
  const faint = !band && !!z.color && isFaintTone(z.color);
  g.strokeStyle = faint ? rimOf(z, tn, hot) : hot ? P.dawnHot : band ? tn.a : P.dawn;
  g.lineWidth = 1.7;
  g.beginPath();
  traceZone(g, shape, p);
  g.stroke();

  // 돌진 길: 나아가는 쪽을 가리키는 꺾쇠
  if (shape.kind === 'line' && shape.len > 60) {
    const hw = Math.min(shape.width * 0.28, 16);
    g.globalAlpha = 0.5;
    g.strokeStyle = faint ? rimOf(z, tn, true) : tn.b;
    g.lineWidth = 2.4;
    g.lineJoin = 'miter';
    g.beginPath();
    const gap = 46;
    const off = (time * 90) % gap;
    for (let x = off + 8; x < shape.len - hw; x += gap) {
      g.moveTo(x - hw * 0.8, -hw);
      g.lineTo(x, 0);
      g.lineTo(x - hw * 0.8, hw);
    }
    g.stroke();
  }

  // 테두리: 먹선 위에 주홍 점선. 점선이 돌며 조여 온다
  g.globalAlpha = 0.62;
  g.strokeStyle = P.black;
  g.lineWidth = 4.6;
  g.beginPath();
  traceZone(g, shape);
  g.stroke();
  g.globalAlpha = 1;
  g.strokeStyle = band ? (hot ? tn.b : tn.a) : rimOf(z, tn, hot);
  g.lineWidth = 2.5;
  g.setLineDash([11, 7]);
  g.lineDashOffset = -time * (26 + 70 * p);
  g.beginPath();
  traceZone(g, shape);
  g.stroke();
  g.setLineDash([]);
  g.lineDashOffset = 0;
}

// ── 활성 ─────────────────────────────────────────────────────────────────────

function motif(g: G, z: Zone, tn: Tone, t: number, k: number): void {
  const shape = z.shape;
  const id = z.id;
  const R = zoneReach(shape);
  const c = zoneCenter(shape);
  // 화면 위쪽을 꼴 좌표계로 옮긴 방향 (불꽃·방울이 꼴의 회전과 상관없이 위로 솟게)
  const ux = -Math.sin(z.angle);
  const uy = -Math.cos(z.angle);
  const area = shape.kind === 'line' ? shape.len * shape.width : shape.kind === 'rect' ? shape.w * shape.h : R * R * 2.4;
  const count = Math.max(3, Math.min(12, Math.round(area / 2600)));

  switch (z.visual) {
    case 'fire': {
      const n = interior(shape, id, count, 8);
      g.fillStyle = tn.b;
      g.globalAlpha = 0.6 * k;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const x = pts[i * 2]!;
        const y = pts[i * 2 + 1]!;
        const h = (9 + 7 * hash01(id + i * 7)) * (0.65 + 0.35 * Math.sin(t * 6.3 + i * 2.1));
        const w = h * 0.36;
        const sway = Math.sin(t * 4.1 + i) * 2.2;
        // 눈물 꼴 불꽃
        const tx = x + ux * h + -uy * sway;
        const ty = y + uy * h + ux * sway;
        g.moveTo(x + -uy * w, y + ux * w);
        g.quadraticCurveTo(x + ux * h * 0.5 + -uy * w * 0.9, y + uy * h * 0.5 + ux * w * 0.9, tx, ty);
        g.quadraticCurveTo(x + ux * h * 0.4 - -uy * w * 1.1, y + uy * h * 0.4 - ux * w * 1.1, x - -uy * w, y - ux * w);
        g.quadraticCurveTo(x - ux * w * 0.9, y - uy * w * 0.9, x + -uy * w, y + ux * w);
      }
      g.fill();
      break;
    }
    case 'frost': {
      const n = interior(shape, id, count, 9);
      g.strokeStyle = tn.b;
      g.lineWidth = 1.5;
      g.lineCap = 'round';
      g.globalAlpha = 0.7 * k;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const x = pts[i * 2]!;
        const y = pts[i * 2 + 1]!;
        const r = (5 + 4 * hash01(id + i * 11)) * (0.85 + 0.15 * Math.sin(t * 2 + i * 1.9));
        const a0 = hash01(id * 3 + i) * TAU;
        for (let j = 0; j < 3; j++) {
          const a = a0 + (j * Math.PI) / 3;
          g.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r);
          g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
      }
      g.stroke();
      break;
    }
    case 'poison': {
      const n = interior(shape, id, count, 9);
      g.strokeStyle = tn.b;
      g.lineWidth = 1.4;
      for (let i = 0; i < n; i++) {
        const ph = (t * 0.75 + hash01(id * 5 + i * 3)) % 1;
        const r = 2 + ph * 6;
        g.globalAlpha = (1 - ph) * 0.8 * k;
        g.beginPath();
        g.arc(pts[i * 2]! + ux * ph * 7, pts[i * 2 + 1]! + uy * ph * 7, r, 0, TAU);
        g.stroke();
      }
      break;
    }
    case 'shock': {
      const n = interior(shape, id + Math.floor(t * 11), Math.min(8, count), 6);
      g.strokeStyle = tn.b;
      g.lineWidth = 1.8;
      g.lineJoin = 'miter';
      g.globalAlpha = 0.85 * k;
      g.beginPath();
      for (let i = 0; i + 1 < n; i += 2) {
        const x0 = pts[i * 2]!;
        const y0 = pts[i * 2 + 1]!;
        const x1 = pts[i * 2 + 2]!;
        const y1 = pts[i * 2 + 3]!;
        const nx = -(y1 - y0);
        const ny = x1 - x0;
        g.moveTo(x0, y0);
        g.lineTo(x0 + (x1 - x0) * 0.3 + nx * 0.16, y0 + (y1 - y0) * 0.3 + ny * 0.16);
        g.lineTo(x0 + (x1 - x0) * 0.62 - nx * 0.14, y0 + (y1 - y0) * 0.62 - ny * 0.14);
        g.lineTo(x1, y1);
      }
      g.stroke();
      break;
    }
    case 'shadow': {
      const n = interior(shape, id, Math.max(3, count - 2), 12);
      g.fillStyle = P.black;
      g.globalAlpha = 0.42 * k;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const a = t * (0.6 + hash01(id + i) * 0.6) + i * 2.4;
        const x = pts[i * 2]! + Math.cos(a) * 5;
        const y = pts[i * 2 + 1]! + Math.sin(a) * 4;
        const r = 6 + 5 * hash01(id * 7 + i);
        g.moveTo(x + r, y);
        g.ellipse(x, y, r, r * 0.66, a * 0.3, 0, TAU);
      }
      g.fill();
      break;
    }
    case 'moon': {
      // 초승달 하나와 얇은 고리
      const r = Math.min(R * 0.42, 46);
      g.fillStyle = tn.b;
      g.globalAlpha = 0.42 * k;
      g.beginPath();
      g.arc(c.x, c.y, r, 0, TAU);
      g.arc(c.x + ux * r * 0.34 - uy * r * 0.34, c.y + uy * r * 0.34 + ux * r * 0.34, r * 0.82, 0, TAU, true);
      g.fill('evenodd');
      if (shape.kind === 'circle') {
        g.strokeStyle = tn.b;
        g.lineWidth = 1.2;
        g.globalAlpha = 0.5 * k;
        g.setLineDash([3, 9]);
        g.lineDashOffset = t * 8;
        g.beginPath();
        g.arc(0, 0, shape.r * 0.78, 0, TAU);
        g.stroke();
        g.setLineDash([]);
      }
      break;
    }
    case 'wind': {
      g.strokeStyle = tn.b;
      g.lineCap = 'round';
      g.globalAlpha = 0.55 * k;
      if (shape.kind === 'line' || shape.kind === 'rect') {
        const len = shape.kind === 'line' ? shape.len : shape.w;
        const wid = shape.kind === 'line' ? shape.width : shape.h;
        const x0 = shape.kind === 'line' ? 0 : -shape.w / 2;
        g.lineWidth = 1.6;
        g.beginPath();
        for (let i = 0; i < 5; i++) {
          const y = (hash01(id + i * 9) - 0.5) * wid * 0.8;
          const sx = x0 + ((t * 160 + hash01(id * 3 + i) * len) % len);
          g.moveTo(sx, y);
          g.lineTo(Math.min(x0 + len, sx + 24), y);
        }
        g.stroke();
      } else {
        for (let i = 0; i < 3; i++) {
          const rr = R * (0.32 + i * 0.25);
          const a0 = t * (2.2 - i * 0.5) + i * 2.1 + id;
          g.lineWidth = 2.4 - i * 0.5;
          g.beginPath();
          g.arc(0, 0, rr, a0, a0 + 1.5);
          g.stroke();
        }
      }
      break;
    }
    case 'ink': {
      const n = interior(shape, id, count, 10);
      g.fillStyle = P.black;
      g.globalAlpha = 0.5 * k;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const r = 5 + 7 * hash01(id * 13 + i);
        g.moveTo(pts[i * 2]! + r, pts[i * 2 + 1]!);
        g.ellipse(pts[i * 2]!, pts[i * 2 + 1]!, r, r * 0.62, hash01(id + i) * 3, 0, TAU);
      }
      g.fill();
      // 젖은 먹에 걸린 빛
      g.strokeStyle = tn.b;
      g.lineWidth = 1.3;
      g.globalAlpha = 0.5 * k;
      g.beginPath();
      for (let i = 0; i < n; i += 2) {
        const r = 4 + 5 * hash01(id * 13 + i);
        g.moveTo(pts[i * 2]! - r * 0.7, pts[i * 2 + 1]! - r * 0.2);
        g.quadraticCurveTo(pts[i * 2]!, pts[i * 2 + 1]! - r * 0.62, pts[i * 2]! + r * 0.5, pts[i * 2 + 1]! - r * 0.3);
      }
      g.stroke();
      break;
    }
    case 'dawn': {
      // 살: 가운데서 뻗는 쐐기. 천천히 돈다
      const rays = 10;
      g.fillStyle = tn.b;
      g.globalAlpha = 0.24 * k;
      g.beginPath();
      const rot = t * 0.5 + id;
      const far = R * 1.5;
      for (let i = 0; i < rays; i++) {
        const a = rot + (i / rays) * TAU;
        const b = a + (TAU / rays) * 0.42;
        g.moveTo(c.x, c.y);
        g.lineTo(c.x + Math.cos(a) * far, c.y + Math.sin(a) * far);
        g.lineTo(c.x + Math.cos(b) * far, c.y + Math.sin(b) * far);
        g.closePath();
      }
      g.fill();
      break;
    }
    case 'slam': {
      // 금: 가운데서 바깥으로
      const n = 6;
      g.strokeStyle = P.black;
      g.lineWidth = 2.2;
      g.lineJoin = 'miter';
      g.globalAlpha = 0.6 * k;
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + hash01(id + i) * 0.7;
        const len = R * (0.55 + 0.4 * hash01(id * 3 + i));
        const bend = (hash01(id * 5 + i) - 0.5) * 0.5;
        g.moveTo(c.x + Math.cos(a) * R * 0.12, c.y + Math.sin(a) * R * 0.12);
        g.lineTo(c.x + Math.cos(a + bend) * len * 0.55, c.y + Math.sin(a + bend) * len * 0.55);
        g.lineTo(c.x + Math.cos(a) * len, c.y + Math.sin(a) * len);
      }
      g.stroke();
      break;
    }
    case 'beam': {
      const flick = 0.85 + 0.15 * Math.sin(t * 40 + id);
      g.fillStyle = tn.b;
      if (shape.kind === 'line') {
        g.globalAlpha = 0.75 * k;
        g.fillRect(0, (-shape.width * 0.26 * flick) / 1, shape.len, shape.width * 0.52 * flick);
        g.globalAlpha = 0.95 * k;
        g.fillStyle = P.white;
        g.fillRect(0, -shape.width * 0.09, shape.len, shape.width * 0.18);
      } else {
        g.globalAlpha = 0.6 * k;
        g.beginPath();
        traceZone(g, shape, 0.6 * flick);
        fill(g, shape.kind === 'ring');
      }
      break;
    }
    case 'heal': {
      const n = interior(shape, id, count, 8);
      g.fillStyle = tn.b;
      for (let i = 0; i < n; i++) {
        const ph = (t * 0.6 + hash01(id * 9 + i * 5)) % 1;
        const x = pts[i * 2]! + ux * ph * 16;
        const y = pts[i * 2 + 1]! + uy * ph * 16;
        const s = 2.6;
        g.globalAlpha = Math.sin(ph * Math.PI) * 0.8 * k;
        g.beginPath();
        g.moveTo(x, y - s * 1.5);
        g.lineTo(x + s, y);
        g.lineTo(x, y + s * 1.5);
        g.lineTo(x - s, y);
        g.closePath();
        g.fill();
      }
      break;
    }
    case 'gonu':
      drawGonu(g, z, tn, t, k, ux, uy);
      break;
    case 'telegraph':
      break;
  }
}

// ── 고누판 ───────────────────────────────────────────────────────────────────

/** 판의 자리: 겹친 네모 셋(바깥 → 안)마다 모서리와 변 가운데 여덟 점. 0 = 오른쪽 위 모서리, 시계 방향 */
function gonuNode(ring: number, i: number, s: number, out: { x: number; y: number }): void {
  const h = s * (1 - ring * 0.33);
  const j = ((i % 8) + 8) % 8;
  // 모서리(짝수)와 변 가운데(홀수)를 차례로
  const cx = [1, 1, 1, 0, -1, -1, -1, 0][j]!;
  const cy = [-1, 0, 1, 1, 1, 0, -1, -1][j]!;
  out.x = cx * h;
  out.y = cy * h;
}

const nodeA = { x: 0, y: 0 };
const nodeB = { x: 0, y: 0 };

/** a→b 를 p 만큼만 긋는다 (판이 그려져 들어가는 모습) */
function partSeg(g: G, x0: number, y0: number, x1: number, y1: number, p: number): void {
  if (p <= 0) return;
  g.moveTo(x0, y0);
  g.lineTo(x0 + (x1 - x0) * p, y0 + (y1 - y0) * p);
}

/**
 * 고누판: 겹친 네모 셋, 변 가운데를 잇는 줄, 모서리를 잇는 빗금. 판이 깔리며 줄이 그어져 들어가고,
 * 줄 위의 돌 셋이 1초에 한 번씩 이웃 점으로 뛴다(위로 살짝 떴다 내려앉는다).
 */
function drawGonu(g: G, z: Zone, tn: Tone, t: number, k: number, ux: number, uy: number): void {
  const shape = z.shape;
  const id = z.id;
  const R = zoneReach(shape);
  // 판의 가운데와 크기. 막대 꼴은 판을 길이를 따라 늘어놓는다
  let s: number;
  let count = 1;
  let step = 0;
  let x0 = 0;
  let rot = 0;
  if (shape.kind === 'rect') s = (Math.min(shape.w, shape.h) / 2) * 0.88;
  else if (shape.kind === 'line') {
    s = (shape.width / 2) * 0.86;
    step = s * 2.3;
    count = Math.max(1, Math.min(8, Math.floor(shape.len / step)));
    x0 = (shape.len - step * (count - 1)) / 2;
  } else if (shape.kind === 'cone') {
    s = shape.r * 0.3;
    x0 = shape.r * 0.6;
  } else {
    s = R * 0.68;
    rot = (hash01(id * 7 + 3) - 0.5) * 0.7;
  }
  if (s < 3) return;
  const drawIn = clamp01((z.age - z.delay) / 0.45);
  const lw = z.team === 1 ? 1.8 : 1.5;

  for (let b = 0; b < count; b++) {
    g.save();
    g.translate(x0 + b * step, 0);
    if (rot !== 0) g.rotate(rot);

    // 줄: 바깥 네모부터 차례로 그어진다
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    for (let ring = 0; ring < 3; ring++) {
      for (let i = 0; i < 8; i++) {
        const p = clamp01(drawIn * 4 - ring * 0.7 - i * 0.12);
        gonuNode(ring, i, s, nodeA);
        gonuNode(ring, i + 1, s, nodeB);
        partSeg(g, nodeA.x, nodeA.y, nodeB.x, nodeB.y, p);
      }
    }
    // 바깥에서 안으로: 변 가운데를 잇는 열십자와 모서리 빗금
    for (let i = 0; i < 8; i++) {
      const p = clamp01(drawIn * 3 - 1.6 - (i % 2) * 0.3);
      gonuNode(0, i, s, nodeA);
      gonuNode(2, i, s, nodeB);
      partSeg(g, nodeA.x, nodeA.y, nodeB.x, nodeB.y, p);
    }
    // 먹 밑줄을 한 겹 깔아야 밝은 바닥·밝은 장판 위에서도 판이 읽힌다
    g.strokeStyle = P.ink;
    g.lineWidth = lw + 1.6;
    g.globalAlpha = 0.32 * k;
    g.stroke();
    g.strokeStyle = tn.b;
    g.lineWidth = lw;
    g.globalAlpha = (z.team === 1 ? 0.8 : 0.72) * k;
    g.stroke();

    // 줄이 만나는 점
    g.fillStyle = tn.b;
    g.globalAlpha = (z.team === 1 ? 0.75 : 0.6) * k * drawIn;
    g.beginPath();
    for (let ring = 0; ring < 3; ring++) {
      for (let i = 0; i < 8; i++) {
        gonuNode(ring, i, s, nodeA);
        g.moveTo(nodeA.x + lw * 1.2, nodeA.y);
        g.arc(nodeA.x, nodeA.y, lw * 1.2, 0, TAU);
      }
    }
    g.fill();

    // 돌 셋: 네모마다 하나가 제 줄을 따라 뛴다
    if (drawIn >= 1) {
      const lift = Math.max(2.5, s * 0.16);
      const rs = Math.max(2.2, Math.min(4.6, s * 0.085));
      for (let i = 0; i < 3; i++) {
        const seed = id * 13 + b * 5 + i * 3;
        const dir = hash01(seed) < 0.5 ? 1 : -1;
        const beat = t * 1 + i / 3 + hash01(seed + 1);
        const n = Math.floor(beat);
        const e = clamp01((beat - n) / 0.3);
        const start = Math.floor(hash01(seed + 2) * 8);
        gonuNode(i, start + n * dir, s, nodeA);
        gonuNode(i, start + (n + 1) * dir, s, nodeB);
        const ease = e * e * (3 - 2 * e);
        const gx = nodeA.x + (nodeB.x - nodeA.x) * ease;
        const gy = nodeA.y + (nodeB.y - nodeA.y) * ease;
        const up = Math.sin(e * Math.PI) * lift;
        // 꼴은 rot 만큼 돌아 있으므로, 화면 위쪽도 그만큼 되돌려 쓴다
        const cr = Math.cos(-rot);
        const sr = Math.sin(-rot);
        const vx = ux * cr - uy * sr;
        const vy = ux * sr + uy * cr;
        // 그림자
        g.fillStyle = P.black;
        g.globalAlpha = 0.3 * k;
        g.beginPath();
        g.ellipse(gx, gy, rs * (1.1 - up / lift / 4), rs * 0.6, 0, 0, TAU);
        g.fill();
        // 돌
        const sx = gx + vx * up;
        const sy = gy + vy * up;
        g.globalAlpha = 0.95 * k;
        g.fillStyle = P.black;
        g.beginPath();
        g.arc(sx, sy, rs + 1, 0, TAU);
        g.fill();
        g.fillStyle = tn.b;
        g.beginPath();
        g.arc(sx, sy, rs, 0, TAU);
        g.fill();
        g.fillStyle = tn.a;
        g.globalAlpha = 0.8 * k;
        g.beginPath();
        g.arc(sx - vx * rs * 0.25 + vy * rs * 0.2, sy - vy * rs * 0.25 - vx * rs * 0.2, rs * 0.45, 0, TAU);
        g.fill();
      }
    }
    g.restore();
  }
}

// ── 긴 띠의 활성 ─────────────────────────────────────────────────────────────

const vis = { x0: -Infinity, x1: Infinity };

/** 지금 변환에서 캔버스에 걸친 x 범위(지금 좌표계). 알 수 없으면 끝없이 넓게 둔다 */
function visibleX(g: G): void {
  vis.x0 = -Infinity;
  vis.x1 = Infinity;
  const m = typeof g.getTransform === 'function' ? (g.getTransform() as DOMMatrix | undefined) : undefined;
  const W = g.canvas?.width;
  const H = g.canvas?.height;
  if (!m || typeof m.a !== 'number' || typeof W !== 'number' || typeof H !== 'number') return;
  const det = m.a * m.d - m.b * m.c;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-9) return;
  // 역변환의 x 행: x' = (d·(X − e) − c·(Y − f)) / det
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < 4; i++) {
    const X = i & 1 ? W : 0;
    const Y = i & 2 ? H : 0;
    const x = (m.d * (X - m.e) - m.c * (Y - m.f)) / det;
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  vis.x0 = lo;
  vis.x1 = hi;
}

/** 꼴을 안쪽으로 inset 만큼 줄인 것 (안쪽 겹줄). 띠 꼴(rect · line)만 */
const innerRect: ZoneShape = { kind: 'rect', w: 0, h: 0 };
const innerLine: ZoneShape = { kind: 'line', len: 0, width: 0 };
function insetShape(s: ZoneShape, inset: number): ZoneShape | null {
  if (s.kind === 'rect' && innerRect.kind === 'rect') {
    if (s.w <= inset * 3 || s.h <= inset * 3) return null;
    innerRect.w = s.w - inset * 2;
    innerRect.h = s.h - inset * 2;
    return innerRect;
  }
  if (s.kind === 'line' && innerLine.kind === 'line') {
    if (s.width <= inset * 3) return null;
    innerLine.len = s.len;
    innerLine.width = s.width - inset * 2;
    return innerLine;
  }
  return null;
}

/**
 * 긴 띠: 옅은 면 · 붓 빗금 · 미는 쪽으로 흐르는 무늬 · 굳은 겹테두리. 바람은 깃이 띠를 따라 흘러가고,
 * 그 밖의 띠는 싸움터 가운데 쪽(조여 드는 쪽)으로 꺾쇠가 밀려 든다. bf 는 부르기 전에 채워 둔다
 */
function drawBand(g: G, z: Zone, time: number, reduceFlash: boolean): void {
  const shape = z.shape;
  const k = lifeFade(z);
  const t = time + z.id * 0.37;
  const edge = bandEdge(z);
  const dark = z.visual === 'shadow' || z.visual === 'ink';
  const wind = z.visual === 'wind';
  const { cx, rot, A, B } = bf;

  // 몸: 바닥을 옅게 누른다 (drawZones 가 겹친 띠를 모아 이미 칠했으면 건너뛴다)
  if (!bodyDone.has(z.id)) {
    g.beginPath();
    traceZone(g, shape);
    bandBody(g, dark, k);
  }

  // 미는 쪽: 바람은 띠를 따라(+x), 그 밖은 띠의 가운데에서 싸움터 가운데를 보는 쪽(짧은 축)
  let my = 0;
  if (!wind) {
    const th = z.angle + rot;
    const wx = z.x + Math.cos(z.angle) * cx;
    const wy = z.y + Math.sin(z.angle) * cx;
    const ly = wx * Math.sin(th) - wy * Math.cos(th);
    if (Math.abs(ly) > B) my = ly > 0 ? 1 : -1;
  }

  g.save();
  g.beginPath();
  traceZone(g, shape);
  g.clip();
  g.translate(cx, 0);
  if (rot !== 0) g.rotate(rot);
  visibleX(g);
  const x0 = Math.max(-A - B, vis.x0 - B);
  const x1 = Math.min(A + B, vis.x1 + B);

  // 붓 빗금: 띠를 비스듬히 긋는 획. 획마다 한 번 끊기고 길이가 조금씩 다르다. 아주 천천히 흐른다
  const gap = 30;
  const sl = B * 0.85;
  const off = (t * (wind ? 20 : 9)) % gap;
  g.strokeStyle = edge;
  g.lineWidth = dark ? 2.6 : 2.5;
  g.lineCap = 'round';
  g.globalAlpha = (dark ? 0.36 : 0.42) * k;
  g.beginPath();
  for (let n = Math.ceil((x0 - sl - off) / gap); n * gap + off <= x1 + sl; n++) {
    const u = n * gap + off;
    const h0 = hash01(z.id * 7 + n * 13);
    const h1 = hash01(z.id * 3 + n * 29);
    const a0 = 0.04 + 0.12 * h0;
    const a1 = 0.96 - 0.12 * h1;
    const cut = 0.35 + 0.3 * hash01(z.id + n * 17);
    const px = (f: number): number => u - sl + 2 * sl * f;
    const py = (f: number): number => B - 2 * B * f;
    g.moveTo(px(a0), py(a0));
    g.lineTo(px(cut - 0.05), py(cut - 0.05));
    g.moveTo(px(cut + 0.05), py(cut + 0.05));
    g.lineTo(px(a1), py(a1));
  }
  g.stroke();

  if (wind || my === 0) {
    // 흘러가는 깃: 세 줄로 띠를 따라 흐른다 (바람이 부는 쪽)
    const spacing = 170;
    const speed = wind ? 95 : 60;
    const flow = z.color ?? P.dawnHot;
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass === 0 ? P.black : wind ? flow : edge;
      g.lineWidth = pass === 0 ? 3.6 : 2;
      g.globalAlpha = (pass === 0 ? 0.22 : 0.62) * k;
      g.beginPath();
      for (let row = 0; row < 3; row++) {
        const y = (row - 1) * B * 0.5;
        const rowOff = hash01(z.id * 11 + row * 5) * spacing;
        const shift = (t * speed * (0.85 + 0.15 * row) + rowOff) % spacing;
        for (let n = Math.floor((x0 - shift) / spacing) - 1; n * spacing + shift <= x1 + 40; n++) {
          const x = n * spacing + shift + hash01(z.id + n * 31 + row * 7) * 40;
          if (x < -A + 30 || x > A - 30) continue;
          const len = 30 + 16 * hash01(z.id * 5 + n * 3 + row);
          const bend = (hash01(n * 19 + row * 3 + z.id) - 0.5) * 9;
          // 깃대 하나와 깃가지 하나
          g.moveTo(x - len / 2, y);
          g.quadraticCurveTo(x, y + bend, x + len / 2, y + bend * 0.3);
          g.moveTo(x - len * 0.25, y + bend * 0.5 + 3);
          g.quadraticCurveTo(x + len * 0.05, y + bend * 0.7 + 4.5, x + len * 0.3, y + bend * 0.45 + 2);
        }
      }
      g.stroke();
    }
  } else {
    // 조여 드는 겹꺾쇠: 바깥 가장자리에서 안쪽 가장자리로 밀려 들며 나타났다 사라진다
    const spacing = 150;
    const w = Math.max(8, Math.min(24, B * 0.36));
    const h = w * 0.62;
    g.lineJoin = 'miter';
    for (let n = Math.ceil(x0 / spacing); n * spacing <= x1; n++) {
      const x = n * spacing + (hash01(z.id + n * 41) - 0.5) * 36;
      if (x < -A + w || x > A - w) continue;
      const ph = (t * 0.5 + hash01(z.id * 13 + n * 7)) % 1;
      const yc = my * (-B * 0.62 + B * 1.3 * ph);
      const a = Math.sin(ph * Math.PI) * k;
      g.beginPath();
      for (let j = 0; j < 2; j++) {
        const y = yc - my * h * 1.25 * j;
        g.moveTo(x - w, y - my * h);
        g.lineTo(x, y);
        g.lineTo(x + w, y - my * h);
      }
      g.globalAlpha = 0.35 * a;
      g.strokeStyle = P.black;
      g.lineWidth = 5;
      g.stroke();
      g.globalAlpha = 0.8 * a;
      g.strokeStyle = edge;
      g.lineWidth = 2.8;
      g.stroke();
    }
  }
  g.restore();

  // 테두리: 먹선 위의 굳은 더운 선, 안쪽에 가는 겹줄
  g.lineJoin = 'round';
  g.beginPath();
  traceZone(g, shape);
  g.globalAlpha = 0.62 * k;
  g.strokeStyle = P.black;
  g.lineWidth = 7;
  g.stroke();
  g.globalAlpha = 0.95 * k;
  g.strokeStyle = edge;
  g.lineWidth = 3.6;
  g.stroke();
  const inner = insetShape(shape, 10);
  if (inner !== null) {
    g.beginPath();
    traceZone(g, inner);
    g.globalAlpha = 0.5 * k;
    g.strokeStyle = edge;
    g.lineWidth = 1.4;
    g.stroke();
  }

  // 켜지는 순간: 테두리가 한 번 밝게 선다(넓은 면을 덮어 번쩍이지 않는다). 틱은 테두리만 조금
  const fx = flashOf(z, 0);
  if (fx.fill > 0.02 || fx.edge > 0.02) {
    g.beginPath();
    traceZone(g, shape);
    if (fx.fill > 0.02) {
      g.globalAlpha = fx.fill * 0.16 * (reduceFlash ? 0.45 : 1);
      g.fillStyle = edge;
      g.fill();
    }
    g.globalAlpha = fx.edge * 0.9;
    g.strokeStyle = P.dawnHot;
    g.lineWidth = 2 + fx.edge * 3;
    g.stroke();
  }
}

// ── 끈적한 것 ────────────────────────────────────────────────────────────────

/**
 * 끈적한 자국(web): 양념 · 흰자 · 노른자 · 떡. 진한 가장자리로 번진 덩이, 고인 곳 몇 군데와 거기 걸린 윤기,
 * 테두리 밖으로 맺혀 흘러내린 방울. 붓으로 쓸고 간 자국(부채꼴)에는 쓸린 결이 남는다
 */
function drawSmear(g: G, z: Zone, time: number, reduceFlash: boolean): void {
  const shape = z.shape;
  const hostile = z.team === 1;
  const tn = tone(z);
  const base = tn.a;
  const shade = shadeOf(base, 0.42);
  const shine = hostile ? lightOf(base, 0.72) : P.white;
  const k = lifeFade(z);
  const t = time + z.id * 0.37;
  const R = zoneReach(shape);
  const q = hostile ? 1 : 0.5;
  const amp = Math.min(7, 2.5 + R * 0.035);
  // 화면 위쪽을 꼴 좌표계로 (윤기는 위에서, 방울은 아래로)
  const ux = -Math.sin(z.angle);
  const uy = -Math.cos(z.angle);

  // 먹 밑테: 밝은 바닥에서도 자국의 끝이 선다
  g.lineJoin = 'round';
  g.beginPath();
  const holes = traceEdge(g, shape, 'goo', z.id, t, amp);
  g.globalAlpha = 0.32 * k * q;
  g.strokeStyle = P.black;
  g.lineWidth = 4.6;
  g.stroke();
  // 몸
  g.globalAlpha = (hostile ? 0.5 : 0.2) * k;
  g.fillStyle = base;
  fill(g, holes);
  // 끈적한 가장자리: 마르며 진해진 테
  g.globalAlpha = 0.85 * k * q;
  g.strokeStyle = shade;
  g.lineWidth = 2.6;
  g.stroke();

  // 맺힌 방울: 아래쪽 가장자리에서 흘러내린다
  const loops = zoneOutline(shape, 14, outline);
  const total = loops[0] ?? 0;
  const drops = Math.max(2, Math.min(7, Math.round(R / 22)));
  g.fillStyle = base;
  g.strokeStyle = shade;
  g.lineWidth = 1.6;
  let made = 0;
  for (let j = 0; j < total * 2 && made < drops; j++) {
    const i = Math.floor(hash01(z.id * 23 + j * 7) * total);
    const nx = outline[i * 4 + 2]!;
    const ny = outline[i * 4 + 3]!;
    // 아래를 보는 가장자리에서만
    if (-(nx * ux + ny * uy) < 0.15) continue;
    made++;
    const x = outline[i * 4]!;
    const y = outline[i * 4 + 1]!;
    const rr = (2.4 + 2.6 * hash01(z.id * 5 + j)) * (0.92 + 0.08 * Math.sin(t * 1.3 + j));
    const hang = amp + rr * (1.2 + 0.8 * hash01(z.id + j * 11));
    const dx = x - ux * hang;
    const dy = y - uy * hang;
    g.globalAlpha = 0.75 * k * q;
    g.beginPath();
    // 목: 가장자리에서 방울까지 가늘어지는 줄기
    g.moveTo(x + uy * rr * 0.9, y - ux * rr * 0.9);
    g.quadraticCurveTo(dx + uy * rr * 0.35 + ux * rr, dy - ux * rr * 0.35 + uy * rr, dx + uy * rr, dy - ux * rr);
    g.arc(dx, dy, rr, Math.atan2(-ux, uy), Math.atan2(ux, -uy), true);
    g.quadraticCurveTo(dx - uy * rr * 0.35 + ux * rr, dy + ux * rr * 0.35 + uy * rr, x - uy * rr * 0.9, y + ux * rr * 0.9);
    g.closePath();
    g.fill();
    g.stroke();
  }

  // 안쪽: 고인 덩이와 윤기, 쓸린 결. 꼴로 오려 낸다
  g.save();
  g.beginPath();
  traceZone(g, shape);
  if (shape.kind === 'ring') g.clip('evenodd');
  else g.clip();
  if (shape.kind === 'cone') {
    // 붓이 쓸고 간 결: 꼭짓점을 둘러 도는 진한 줄
    g.strokeStyle = shade;
    g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const rr = shape.r * (0.3 + 0.19 * i + 0.05 * hash01(z.id + i));
      const span = shape.arc * (0.55 + 0.35 * hash01(z.id * 3 + i));
      const a0 = -span / 2 + (hash01(z.id * 7 + i) - 0.5) * shape.arc * 0.3;
      g.globalAlpha = 0.4 * k * q;
      g.lineWidth = 2 + 2.5 * hash01(z.id * 9 + i);
      g.beginPath();
      g.arc(0, 0, rr, a0, a0 + span);
      g.stroke();
    }
  }
  const area = shape.kind === 'cone' ? shape.r * shape.r * shape.arc * 0.5 : shape.kind === 'circle' ? Math.PI * R * R : R * R * 2;
  const n = interior(shape, z.id, Math.max(2, Math.min(9, Math.round(area / 3200))), Math.min(10, R * 0.2));
  const br = Math.max(3, Math.min(15, R * 0.17));
  g.fillStyle = shade;
  g.globalAlpha = 0.42 * k * q;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const r = br * (0.6 + 0.6 * hash01(z.id * 13 + i));
    const x = pts[i * 2]!;
    const y = pts[i * 2 + 1]!;
    g.moveTo(x + r, y);
    g.ellipse(x, y, r, r * 0.7, hash01(z.id + i) * 3, 0, TAU);
  }
  g.fill();
  // 윤기: 덩이의 위쪽에 걸린 짧은 밝은 획. 천천히 반짝인다
  g.strokeStyle = shine;
  g.lineCap = 'round';
  g.lineWidth = Math.max(1.2, Math.min(2.4, br * 0.2));
  const up = Math.atan2(uy, ux);
  for (let i = 0; i < n; i++) {
    const r = br * (0.6 + 0.6 * hash01(z.id * 13 + i)) * 0.62;
    g.globalAlpha = (0.55 + 0.25 * Math.sin(t * 1.1 + i * 2.3)) * k * (hostile ? 1 : 0.6);
    g.beginPath();
    g.arc(pts[i * 2]!, pts[i * 2 + 1]!, r, up - 0.95, up + 0.35);
    g.stroke();
  }
  g.restore();

  // 켜지는 순간: 철퍽 — 밝은 면이 한 번 덮였다 걷힌다 (틱마다 다시 번쩍이지 않는다)
  const fx = flashOf(z, 0);
  if (fx.fill > 0.02) {
    g.globalAlpha = fx.fill * (hostile ? 0.45 : 0.22) * (reduceFlash ? 0.45 : 1);
    g.fillStyle = tn.b;
    g.beginPath();
    traceZone(g, shape);
    fill(g, shape.kind === 'ring');
  }
}

/** 가운데서 뻗는 무늬는 꼴 밖으로 삐져나오므로 꼴로 오려 낸다 */
const NEEDS_CLIP: Partial<Record<ZoneVisual, true>> = { dawn: true, slam: true, wind: true, moon: true, gonu: true };

function drawActive(g: G, z: Zone, time: number, reduceFlash: boolean): void {
  if (bandFrame(z, bf)) {
    drawBand(g, z, time, reduceFlash);
    return;
  }
  if (z.visual === 'web') {
    drawSmear(g, z, time, reduceFlash);
    return;
  }
  const shape = z.shape;
  const hostile = z.team === 1;
  const tn = tone(z);
  const t = time + z.id * 0.37;
  const k = lifeFade(z);
  const kind = EDGE[z.visual] ?? 'smooth';
  const amp = (hostile ? 1 : 0.7) * (kind === 'flame' ? 9 : kind === 'spike' ? 10 : kind === 'ray' ? 11 : kind === 'zig' ? 5 : 5);
  const dark = z.visual === 'ink' || z.visual === 'shadow';
  // 화면을 넓게 덮는 장판(첫닭의 동쪽 볕이 다 번지면 화면의 대부분)은 면과 무늬를 덜 칠한다. 테두리는 그대로 굳다
  const flood = floodOf(z);

  // 몸: 평평한 면
  g.beginPath();
  const holes = traceEdge(g, shape, kind, z.id, t, amp);
  g.fillStyle = tn.a;
  g.globalAlpha = (dark ? (hostile ? 0.56 : 0.62) : hostile ? 0.4 : 0.13) * k * (1 - 0.55 * flood);
  fill(g, holes);
  const km = k * (1 - 0.45 * flood);

  const clip = NEEDS_CLIP[z.visual] === true && !(shape.kind === 'circle' && (z.visual === 'wind' || z.visual === 'moon'));
  if (clip) {
    g.save();
    g.beginPath();
    traceZone(g, shape);
    if (shape.kind === 'ring') g.clip('evenodd');
    else g.clip();
    motif(g, z, tn, t, km);
    g.restore();
  } else {
    motif(g, z, tn, t, km);
  }

  // 테두리
  g.beginPath();
  traceEdge(g, shape, kind, z.id, t, amp);
  g.lineJoin = 'round';
  if (hostile) {
    g.globalAlpha = 0.55 * k;
    g.strokeStyle = P.black;
    g.lineWidth = 4.2;
    g.stroke();
    g.globalAlpha = 0.95 * k;
    g.strokeStyle = dark ? tn.b : rimOf(z, tn, false);
    g.lineWidth = 2.6;
    g.stroke();
  } else {
    g.globalAlpha = 0.6 * k;
    g.strokeStyle = dark ? tn.b : tn.a;
    g.lineWidth = 1.5;
    g.stroke();
  }

  // 터지는 순간: 밝은 면이 한 번 덮였다 걷힌다. 오래 남는 장판의 틱은 테두리만 조금 굵힌다
  const fx = flashOf(z, flood);
  if (fx.fill > 0.02 || fx.edge > 0.02) {
    g.beginPath();
    traceZone(g, shape);
    if (fx.fill > 0.02) {
      g.globalAlpha = fx.fill * (hostile ? 0.55 : 0.28) * (reduceFlash ? 0.45 : 1);
      g.fillStyle = tn.b;
      fill(g, shape.kind === 'ring');
    }
    if (fx.edge > 0.02 && (hostile || !dark)) {
      g.globalAlpha = fx.edge * 0.9;
      g.strokeStyle = tn.b;
      g.lineWidth = 2 + fx.edge * 4;
      g.stroke();
    }
  }
}

/** 장판 하나를 그린다. g 에는 카메라 변환이 걸려 있어야 한다. 이어 까는 전조(isRelayTell)는 그리지 않는다 */
export function drawZone(g: G, z: Zone, time: number, reduceFlash: boolean): void {
  if (z.age < z.delay && relay.has(z.id)) return;
  g.save();
  g.translate(z.x, z.y);
  if (z.angle !== 0) g.rotate(z.angle);
  if (z.age < z.delay) {
    const o = partial.get(z.id);
    if (o !== undefined) clipOut(g, z, o);
    drawTelegraph(g, z, time);
  } else drawActive(g, z, time, reduceFlash);
  g.restore();
}

/** z 의 좌표계에서 앞 장 o 의 꼴을 오려 낸다: 이어 까는 전조는 앞 장 밖으로 새로 드는 자리만 보인다 */
function clipOut(g: G, z: Zone, o: Zone): void {
  const R = zoneReach(z.shape) + 40;
  const c = Math.cos(z.angle);
  const s = Math.sin(z.angle);
  const dx = o.x - z.x;
  const dy = o.y - z.y;
  const lx = dx * c + dy * s;
  const ly = -dx * s + dy * c;
  const da = o.angle - z.angle;
  g.beginPath();
  g.rect(-R, -R, R * 2, R * 2);
  // 길은 더할 때의 변환으로 굳는다: 옮겨 낸 뒤 되돌린다
  g.translate(lx, ly);
  if (da !== 0) g.rotate(da);
  traceZone(g, o.shape);
  if (da !== 0) g.rotate(-da);
  g.translate(-lx, -ly);
  g.clip('evenodd');
}

/** drawZones 가 이번 프레임에 몸을 모아 칠한 긴 띠 */
const bodyDone = new Set<number>();

/**
 * 켜져 있는 긴 띠의 몸을 한 길로 모아 한 번에 칠한다: 엇갈린 띠(흰닭의 격자)가 겹친 자리도 한 장 몫으로 남는다.
 * 끝에 옅어지는 띠는 제 몸을 따로 칠한다
 */
function bandBodies(g: G, zones: readonly Zone[], cam: Pick<Camera, 'sees'>): void {
  for (let pass = 0; pass < 2; pass++) {
    const dark = pass === 1;
    let any = false;
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i]!;
      if (z.dead || z.team !== 1 || z.age < z.delay || !bandFrame(z, bf)) continue;
      if ((z.visual === 'shadow' || z.visual === 'ink') !== dark || lifeFade(z) < 0.999) continue;
      if (!cam.sees(z.x, z.y, zoneReach(z.shape) + 16)) continue;
      if (!any) g.beginPath();
      any = true;
      g.save();
      g.translate(z.x, z.y);
      if (z.angle !== 0) g.rotate(z.angle);
      traceZone(g, z.shape);
      g.restore();
      bodyDone.add(z.id);
    }
    if (any) bandBody(g, dark, 1);
  }
  g.globalAlpha = 1;
}

/**
 * 장판 층: 이어 까는 전조를 고르고, 화면에 걸친 장판을 밤손님의 것 먼저, 닭의 것을 그 위에 그린다.
 * g 에는 카메라 변환이 걸려 있어야 한다
 */
export function drawZones(g: G, zones: readonly Zone[], cam: Pick<Camera, 'sees'>, time: number, reduceFlash: boolean): void {
  markRelays(zones);
  bodyDone.clear();
  for (let team = 0; team <= 1; team++) {
    if (team === 1) bandBodies(g, zones, cam);
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i]!;
      if (z.dead || z.team !== team) continue;
      if (!cam.sees(z.x, z.y, zoneReach(z.shape) + 16)) continue;
      drawZone(g, z, time, reduceFlash);
    }
  }
  g.globalAlpha = 1;
}
