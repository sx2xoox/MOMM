/**
 * 그림 도구. 리그(닭·밤손님·연장·소품)가 함께 쓰는 먹선·면·붓질 도우미.
 *
 * 손맛의 규칙 (docs/DESIGN.md 6장):
 *  - 면은 평평한 색 + 그림자 면 하나(`shade`). 그라데이션으로 입체를 만들지 않는다.
 *  - 선은 먹선. 굵고, 끝이 가늘어지고, 살짝 떨린다. 떨림은 seed 에서만 나온다(Math.random 금지) —
 *    같은 그림은 언제 그려도 같은 그림이어야 구운 장과 바로 그린 장이 어긋나지 않는다.
 *  - 겹친 부품은 `group` 으로 한 번에 그린다. 먹을 먼저 깔고 색을 올리므로 속 선 없이 실루엣 하나로 읽힌다.
 *
 * 점 목록은 [x0, y0, x1, y1, …] 꼴의 납작한 배열(`Pts`)이다.
 */
import { hash01 } from '@/core/math';
import { hashString } from '@/core/rng';
import { P } from '../palette';
import type { G } from './api';

export type Pts = readonly number[];
/** [x0, y0, x1, y1] */
export type Box = readonly [number, number, number, number];

export interface Part {
  path: Path2D;
  fill: string;
  /** 그림자 면 색. 있으면 path 안쪽에 초승달 꼴로 한 번 더 칠한다 */
  shade?: string;
  /** 그림자 면이 밀리는 방향(기본: 오른쪽 아래가 아니라 "아래·뒤"). path 를 이만큼 옮긴 바깥이 그림자다 */
  shadeDx?: number;
  shadeDy?: number;
}

export type StrokeProfile =
  | 'taper' // 굵게 시작해 가늘게 빠진다 (기본)
  | 'swell' // 가늘게 들어가 가운데가 부풀고 가늘게 빠진다
  | 'press' // 눌러 시작해 길게 끌다가 뾰족하게 뗀다
  | 'even';

export interface StrokeOpts {
  color?: string;
  /** 떨림의 씨앗. 같은 seed 는 같은 선 */
  seed?: number;
  /** 떨림 세기 0..1 (기본 0.35) */
  wobble?: number;
  profile?: StrokeProfile;
  /** 점들을 부드러운 곡선으로 잇는다 (기본 true). false 면 꺾은선 */
  smooth?: boolean;
}

export interface PatternOpts {
  color: string;
  seed?: number;
  /** 무늬 간격(그리는 좌표 단위) */
  gap?: number;
  /** 선·점의 굵기 */
  width?: number;
  /** 줄 방향(rad) */
  angle?: number;
  /** 줄이 휘는 정도 */
  bend?: number;
  /** 0..1 무늬 밀도 가감 */
  density?: number;
}

export interface DrawKit {
  /** 먹색 */
  readonly ink: string;

  // ── 씨앗과 잡음 ────────────────────────────────────────────────
  /** 정수 → [0,1) */
  hash(n: number): number;
  /** 두 정수 → [0,1) */
  hash2(a: number, b: number): number;
  /** 문자열 → uint32 */
  hashStr(s: string): number;
  /** 씨앗 하나로 이어지는 난수열. 호출할 때마다 다음 값 [0,1) */
  rng(seed: number): () => number;
  /** 부드러운 1차원 잡음 -1..1 */
  noise(x: number, seed?: number): number;

  // ── 색 ────────────────────────────────────────────────────────
  /** 두 색을 섞는다. '#rgb' '#rrggbb' 'rgb()' 'rgba()' 를 읽는다. 못 읽는 색은 a 를 그대로 돌려준다 */
  mix(a: string, b: string, t: number): string;
  /** 먹 쪽으로 */
  darken(c: string, amount?: number): string;
  /** 종이 쪽으로 */
  lighten(c: string, amount?: number): string;
  alpha(c: string, a: number): string;
  /** 밝기 0..1 (상대 휘도) */
  lum(c: string): number;

  // ── 점 ────────────────────────────────────────────────────────
  /** 점들을 옮긴다: 크기(sx, sy) → 회전(rot) → 이동(x, y) */
  place(pts: Pts, x: number, y: number, rot?: number, sx?: number, sy?: number): number[];
  /** 점마다 seed 로 조금씩 흩는다(손으로 오린 느낌) */
  jitter(pts: Pts, amount: number, seed: number): number[];
  /** 부드러운 곡선 위의 점들. perSeg = 마디 하나를 몇 토막으로 */
  sample(pts: Pts, closed?: boolean, perSeg?: number, tension?: number): number[];

  // ── 꼴 (Path2D) ────────────────────────────────────────────────
  /** 점들을 지나는 닫힌 부드러운 꼴 */
  blob(pts: Pts, tension?: number): Path2D;
  /** 점들을 지나는 열린 곡선 */
  curve(pts: Pts, tension?: number): Path2D;
  /** 꺾은선 / 다각형 */
  poly(pts: Pts, closed?: boolean): Path2D;
  circle(x: number, y: number, r: number): Path2D;
  ellipse(x: number, y: number, rx: number, ry: number, rot?: number): Path2D;
  /** 달걀꼴. (x, y) = 중심, point = 위쪽이 뾰족한 정도 0..1, rot = 기울기 */
  egg(x: number, y: number, w: number, h: number, point?: number, rot?: number): Path2D;
  /** 깃 하나. (x, y) = 뿌리, angle 방향으로 len 만큼. curl = 휘는 정도(-1..1) */
  feather(x: number, y: number, len: number, width: number, angle: number, curl?: number): Path2D;
  /** 두 원을 잇는 굵기가 변하는 막대(팔다리, 목) */
  limb(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): Path2D;
  /**
   * 굵기가 변하는 띠(긴 깃, 넋 꼬리, 불길). 붓질(`stroke`)과 같은 꼴을 Path2D 로 돌려준다 —
   * 색을 채우고 먹 테두리를 두를 수 있다. w0·w1 = 시작·끝 굵기
   */
  ribbon(pts: Pts, w0: number, w1?: number, opts?: StrokeOpts): Path2D;
  /** 원둘레의 점들(나중에 jitter·place 하려고). n = 점 수 */
  ring(x: number, y: number, rx: number, ry: number, n?: number, rot?: number): number[];

  // ── 먹과 면 ───────────────────────────────────────────────────
  /** 크기에 따라 완만하게 굵어지는 먹선 굵기(월드 단위). 16 → 1.6, 30 → 2.0, 64 → 2.6, 200 → 4.2 */
  inkWeight(size: number): number;
  /** 꼴들 "뒤"에 먹을 깐다. 이어서 색을 올리면 겹친 부품이 실루엣 하나로 읽힌다 */
  outline(g: G, paths: readonly Path2D[], weight: number, color?: string): void;
  /** outline + 부품별 색 + 그림자 면까지 한 번에 */
  group(g: G, parts: readonly Part[], weight: number, ink?: string): void;
  /** 그림자 면 하나: path 안쪽에서, path 를 (dx, dy) 만큼 옮긴 바깥 부분만 칠한다 */
  shade(g: G, path: Path2D, color: string, dx: number, dy: number): void;
  /** path 안에서만 그린다 */
  clipped(g: G, path: Path2D, draw: () => void): void;

  // ── 붓질 ──────────────────────────────────────────────────────
  /** 굵기가 변하는 먹선. w0 = 시작 굵기, w1 = 끝 굵기 */
  stroke(g: G, pts: Pts, w0: number, w1?: number, opts?: StrokeOpts): void;
  /** 색 선에 먹 테두리(다리, 밧줄, 자루) */
  cased(g: G, pts: Pts, width: number, color: string, casing: number, ink?: string, smooth?: boolean): void;
  /** 갈필: 먹이 덜 묻어 군데군데 끊기는 붓질 */
  dry(g: G, pts: Pts, width: number, opts?: StrokeOpts): void;
  /** 끊어 친 선. 토막마다 끝이 가늘다 */
  dashes(g: G, pts: Pts, width: number, dash: number, gap: number, opts?: StrokeOpts): void;

  // ── 무늬 (path 안에만) ─────────────────────────────────────────
  /** 가로 줄무늬 */
  bars(g: G, path: Path2D, box: Box, opts: PatternOpts): void;
  /** 점박이 */
  speckles(g: G, path: Path2D, box: Box, opts: PatternOpts): void;
  /** 깃 테두리(비늘처럼 겹친 반달) */
  lacing(g: G, path: Path2D, box: Box, opts: PatternOpts): void;
  /** 빗금 */
  hatch(g: G, path: Path2D, box: Box, opts: PatternOpts): void;
}

const TAU = Math.PI * 2;

// ── 색 읽기 ───────────────────────────────────────────────────────
const rgbCache = new Map<string, readonly [number, number, number] | null>();

function parseRgb(c: string): readonly [number, number, number] | null {
  const hit = rgbCache.get(c);
  if (hit !== undefined) return hit;
  let out: readonly [number, number, number] | null = null;
  const s = c.trim();
  if (s[0] === '#') {
    const h = s.slice(1);
    if (h.length === 3 || h.length === 4) {
      out = [parseInt(h[0]! + h[0]!, 16), parseInt(h[1]! + h[1]!, 16), parseInt(h[2]! + h[2]!, 16)];
    } else if (h.length === 6 || h.length === 8) {
      out = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
  } else {
    const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(s);
    if (m) out = [Number(m[1]), Number(m[2]), Number(m[3])];
  }
  if (out && (Number.isNaN(out[0]) || Number.isNaN(out[1]) || Number.isNaN(out[2]))) out = null;
  rgbCache.set(c, out);
  return out;
}

const hex2 = (v: number): string => {
  const n = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
  return (n < 16 ? '0' : '') + n.toString(16);
};

function mix(a: string, b: string, t: number): string {
  if (t <= 0) return a;
  const x = parseRgb(a);
  const y = parseRgb(b);
  if (!x || !y) return t >= 1 ? b : a;
  if (t >= 1) return b;
  return `#${hex2(x[0] + (y[0] - x[0]) * t)}${hex2(x[1] + (y[1] - x[1]) * t)}${hex2(x[2] + (y[2] - x[2]) * t)}`;
}

function lum(c: string): number {
  const v = parseRgb(c);
  if (!v) return 0.5;
  const f = (u: number): number => {
    const s = u / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(v[0]) + 0.7152 * f(v[1]) + 0.0722 * f(v[2]);
}

function alphaOf(c: string, a: number): string {
  const v = parseRgb(c);
  if (!v) return c;
  return `rgba(${v[0]},${v[1]},${v[2]},${a})`;
}

// ── 씨앗과 잡음 ───────────────────────────────────────────────────
const hash2 = (a: number, b: number): number => hash01((Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b)) | 0);

function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noise(x: number, seed = 0): number {
  const i = Math.floor(x);
  const f = x - i;
  const a = hash2(i, seed) * 2 - 1;
  const b = hash2(i + 1, seed) * 2 - 1;
  const u = f * f * (3 - 2 * f);
  return a + (b - a) * u;
}

// ── 점 ────────────────────────────────────────────────────────────
function place(pts: Pts, x: number, y: number, rot = 0, sx = 1, sy = sx): number[] {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const out = new Array<number>(pts.length);
  for (let i = 0; i < pts.length; i += 2) {
    const px = pts[i]! * sx;
    const py = pts[i + 1]! * sy;
    out[i] = x + px * c - py * s;
    out[i + 1] = y + px * s + py * c;
  }
  return out;
}

function jitter(pts: Pts, amount: number, seed: number): number[] {
  const out = new Array<number>(pts.length);
  for (let i = 0; i < pts.length; i += 2) {
    out[i] = pts[i]! + (hash2(i, seed) - 0.5) * 2 * amount;
    out[i + 1] = pts[i + 1]! + (hash2(i + 1, seed ^ 0x5bd1e995) - 0.5) * 2 * amount;
  }
  return out;
}

/** Catmull-Rom 마디 i 의 베지어 조절점을 out 에 적는다: [c1x, c1y, c2x, c2y, x, y] */
function segment(pts: Pts, n: number, i: number, closed: boolean, k: number, out: number[]): void {
  const i0 = closed ? (i - 1 + n) % n : Math.max(i - 1, 0);
  const i2 = closed ? (i + 1) % n : i + 1;
  const i3 = closed ? (i + 2) % n : Math.min(i + 2, n - 1);
  const x0 = pts[i0 * 2]!;
  const y0 = pts[i0 * 2 + 1]!;
  const x1 = pts[i * 2]!;
  const y1 = pts[i * 2 + 1]!;
  const x2 = pts[i2 * 2]!;
  const y2 = pts[i2 * 2 + 1]!;
  const x3 = pts[i3 * 2]!;
  const y3 = pts[i3 * 2 + 1]!;
  out[0] = x1 + (x2 - x0) * k;
  out[1] = y1 + (y2 - y0) * k;
  out[2] = x2 - (x3 - x1) * k;
  out[3] = y2 - (y3 - y1) * k;
  out[4] = x2;
  out[5] = y2;
}

const seg: number[] = [0, 0, 0, 0, 0, 0];

function splineInto(path: Path2D, pts: Pts, closed: boolean, tension: number): void {
  const n = pts.length >> 1;
  if (n === 0) return;
  path.moveTo(pts[0]!, pts[1]!);
  if (n === 1) return;
  if (n === 2) {
    path.lineTo(pts[2]!, pts[3]!);
    return;
  }
  const k = tension / 3;
  const count = closed ? n : n - 1;
  for (let i = 0; i < count; i++) {
    segment(pts, n, i, closed, k, seg);
    path.bezierCurveTo(seg[0]!, seg[1]!, seg[2]!, seg[3]!, seg[4]!, seg[5]!);
  }
  if (closed) path.closePath();
}

function sample(pts: Pts, closed = false, perSeg = 6, tension = 0.5): number[] {
  const n = pts.length >> 1;
  if (n < 3) return pts.slice();
  const k = tension / 3;
  const out: number[] = [pts[0]!, pts[1]!];
  const count = closed ? n : n - 1;
  for (let i = 0; i < count; i++) {
    const x1 = pts[i * 2]!;
    const y1 = pts[i * 2 + 1]!;
    segment(pts, n, i, closed, k, seg);
    for (let j = 1; j <= perSeg; j++) {
      const t = j / perSeg;
      const m = 1 - t;
      const a = m * m * m;
      const b = 3 * m * m * t;
      const c = 3 * m * t * t;
      const d = t * t * t;
      out.push(a * x1 + b * seg[0]! + c * seg[2]! + d * seg[4]!, a * y1 + b * seg[1]! + c * seg[3]! + d * seg[5]!);
    }
  }
  return out;
}

function ring(x: number, y: number, rx: number, ry: number, n = 10, rot = 0): number[] {
  const out: number[] = [];
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const px = Math.cos(a) * rx;
    const py = Math.sin(a) * ry;
    out.push(x + px * c - py * s, y + px * s + py * c);
  }
  return out;
}

// ── 꼴 ────────────────────────────────────────────────────────────
function blob(pts: Pts, tension = 0.5): Path2D {
  const p = new Path2D();
  splineInto(p, pts, true, tension);
  return p;
}

function curve(pts: Pts, tension = 0.5): Path2D {
  const p = new Path2D();
  splineInto(p, pts, false, tension);
  return p;
}

function poly(pts: Pts, closed = true): Path2D {
  const p = new Path2D();
  if (pts.length < 2) return p;
  p.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i]!, pts[i + 1]!);
  if (closed) p.closePath();
  return p;
}

function circle(x: number, y: number, r: number): Path2D {
  const p = new Path2D();
  p.arc(x, y, Math.max(0, r), 0, TAU);
  return p;
}

function ellipse(x: number, y: number, rx: number, ry: number, rot = 0): Path2D {
  const p = new Path2D();
  p.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU);
  return p;
}

/** 달걀꼴의 점들. 위(−y)가 뾰족하다 */
function eggPts(x: number, y: number, w: number, h: number, point: number, rot: number): number[] {
  const n = 12;
  const out: number[] = [];
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const up = -Math.sin(a); // 1 = 꼭대기
    // 위로 갈수록 폭이 줄고, 중심은 아래로 처진다
    const narrow = 1 - point * 0.34 * Math.max(0, up) ** 1.4;
    const px = Math.cos(a) * (w / 2) * narrow;
    const py = Math.sin(a) * (h / 2) * (up > 0 ? 1 + point * 0.08 : 1 - point * 0.08);
    out.push(x + px * c - py * s, y + px * s + py * c);
  }
  return out;
}

function egg(x: number, y: number, w: number, h: number, point = 0.6, rot = 0): Path2D {
  return blob(eggPts(x, y, w, h, point, rot), 0.5);
}

function feather(x: number, y: number, len: number, width: number, angle: number, curl = 0): Path2D {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const p = new Path2D();
  const at = (u: number, v: number): [number, number] => {
    // 휨: 끝으로 갈수록 옆으로 밀린다
    const vv = v + curl * len * 0.35 * u * u;
    const px = u * len;
    return [x + px * c - vv * s, y + px * s + vv * c];
  };
  const tip = at(1, 0);
  const a1 = at(0.28, -width * 0.62);
  const a2 = at(0.78, -width * 0.5);
  const b2 = at(0.78, width * 0.5);
  const b1 = at(0.28, width * 0.62);
  p.moveTo(x, y);
  p.bezierCurveTo(a1[0], a1[1], a2[0], a2[1], tip[0], tip[1]);
  p.bezierCurveTo(b2[0], b2[1], b1[0], b1[1], x, y);
  p.closePath();
  return p;
}

function limb(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): Path2D {
  const p = new Path2D();
  const dx = x1 - x0;
  const dy = y1 - y0;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) {
    p.arc(x0, y0, Math.max(r0, r1), 0, TAU);
    return p;
  }
  const a = Math.atan2(dy, dx);
  // 두 원의 바깥 접선
  const k = Math.max(-1, Math.min(1, (r0 - r1) / d));
  const off = Math.acos(k);
  p.arc(x0, y0, r0, a + off, a - off + TAU);
  p.arc(x1, y1, r1, a - off, a + off);
  p.closePath();
  return p;
}

// ── 먹과 면 ───────────────────────────────────────────────────────
const inkWeight = (size: number): number => 0.55 + 0.26 * Math.sqrt(Math.max(1, size));

function outline(g: G, paths: readonly Path2D[], weight: number, color: string = P.ink): void {
  if (weight <= 0) return;
  g.save();
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.lineWidth = weight * 2;
  for (const p of paths) g.stroke(p);
  // 아래쪽 선을 조금 더 눌러 그린다(붓에 힘이 실리는 쪽). 좌우로 뒤집어도 같게 보이도록 세로로만 민다.
  g.translate(0, weight * 0.42);
  g.lineWidth = weight * 1.5;
  for (const p of paths) g.stroke(p);
  g.restore();
}

function shade(g: G, path: Path2D, color: string, dx: number, dy: number): void {
  g.save();
  g.clip(path);
  const cut = new Path2D();
  cut.rect(-1e4, -1e4, 2e4, 2e4);
  cut.addPath(path);
  g.translate(dx, dy);
  g.fillStyle = color;
  g.fill(cut, 'evenodd');
  g.restore();
}

function group(g: G, parts: readonly Part[], weight: number, ink: string = P.ink): void {
  outline(
    g,
    parts.map((p) => p.path),
    weight,
    ink,
  );
  for (const p of parts) {
    g.fillStyle = p.fill;
    g.fill(p.path);
    if (p.shade) shade(g, p.path, p.shade, p.shadeDx ?? 0, p.shadeDy ?? 0);
  }
}

function clipped(g: G, path: Path2D, draw: () => void): void {
  g.save();
  g.clip(path);
  draw();
  g.restore();
}

// ── 붓질 ──────────────────────────────────────────────────────────
function profileAt(kind: StrokeProfile, t: number): number {
  switch (kind) {
    case 'even':
      return 1;
    case 'swell':
      return 0.18 + 0.82 * Math.sin(Math.PI * t) ** 0.8;
    case 'press': {
      // 눌러 찍고(앞 15%) 끌다가 뾰족하게
      const head = t < 0.15 ? 0.75 + 0.25 * (t / 0.15) : 1;
      const tail = t > 0.55 ? 1 - ((t - 0.55) / 0.45) ** 1.6 * 0.92 : 1;
      return head * tail;
    }
    default:
      return 1;
  }
}

/** 붓질의 양쪽 가장자리 점들. [left, right] */
function strokeEdges(pts: Pts, w0: number, w1: number, opts: StrokeOpts): [number[], number[]] | null {
  const line = opts.smooth === false ? pts : sample(pts, false, 5);
  const n = line.length >> 1;
  if (n < 2) return null;
  const seed = opts.seed ?? 1;
  const wob = opts.wobble ?? 0.35;
  const kind = opts.profile ?? 'taper';
  // 길이를 재서 t 를 고르게
  const acc = new Array<number>(n);
  acc[0] = 0;
  for (let i = 1; i < n; i++) {
    acc[i] = acc[i - 1]! + Math.hypot(line[i * 2]! - line[i * 2 - 2]!, line[i * 2 + 1]! - line[i * 2 - 1]!);
  }
  const total = acc[n - 1]! || 1;
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    let nx = -(line[b * 2 + 1]! - line[a * 2 + 1]!);
    let ny = line[b * 2]! - line[a * 2]!;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl;
    ny /= nl;
    const t = acc[i]! / total;
    const base = w0 + (w1 - w0) * t;
    const press = 1 + wob * 0.45 * noise(t * 5.3 + seed * 0.37, seed);
    const half = Math.max(0, base * profileAt(kind, t) * press) / 2;
    // 선 자체도 살짝 흔들린다
    const drift = wob * 0.22 * base * noise(t * 3.1 + 9.7, seed + 17);
    const cx = line[i * 2]! + nx * drift;
    const cy = line[i * 2 + 1]! + ny * drift;
    left.push(cx + nx * half, cy + ny * half);
    right.push(cx - nx * half, cy - ny * half);
  }
  return [left, right];
}

function ribbon(pts: Pts, w0: number, w1: number = w0 * 0.25, opts: StrokeOpts = {}): Path2D {
  const p = new Path2D();
  const edges = strokeEdges(pts, w0, w1, opts);
  if (!edges) return p;
  const [left, right] = edges;
  const n = left.length >> 1;
  p.moveTo(left[0]!, left[1]!);
  for (let i = 1; i < n; i++) p.lineTo(left[i * 2]!, left[i * 2 + 1]!);
  for (let i = n - 1; i >= 0; i--) p.lineTo(right[i * 2]!, right[i * 2 + 1]!);
  p.closePath();
  return p;
}

/** 붓질 하나를 다각형으로 채운다 */
function stroke(g: G, pts: Pts, w0: number, w1: number = w0 * 0.25, opts: StrokeOpts = {}): void {
  const edges = strokeEdges(pts, w0, w1, opts);
  if (!edges) return;
  const [left, right] = edges;
  const n = left.length >> 1;
  g.save();
  g.fillStyle = opts.color ?? P.ink;
  g.beginPath();
  g.moveTo(left[0]!, left[1]!);
  for (let i = 1; i < n; i++) g.lineTo(left[i * 2]!, left[i * 2 + 1]!);
  for (let i = n - 1; i >= 0; i--) g.lineTo(right[i * 2]!, right[i * 2 + 1]!);
  g.closePath();
  g.fill();
  // 굵은 끝은 둥글게 맺는다
  const r0 = Math.hypot(left[0]! - right[0]!, left[1]! - right[1]!) / 2;
  if (r0 > 0) {
    g.beginPath();
    g.arc((left[0]! + right[0]!) / 2, (left[1]! + right[1]!) / 2, r0, 0, TAU);
    g.fill();
  }
  const e = (n - 1) * 2;
  const r1 = Math.hypot(left[e]! - right[e]!, left[e + 1]! - right[e + 1]!) / 2;
  if (r1 > 0) {
    g.beginPath();
    g.arc((left[e]! + right[e]!) / 2, (left[e + 1]! + right[e + 1]!) / 2, r1, 0, TAU);
    g.fill();
  }
  g.restore();
}

function cased(
  g: G,
  pts: Pts,
  width: number,
  color: string,
  casing: number,
  ink: string = P.ink,
  smooth = false,
): void {
  const path = smooth ? curve(pts) : poly(pts, false);
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (casing > 0) {
    g.strokeStyle = ink;
    g.lineWidth = width + casing * 2;
    g.stroke(path);
  }
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke(path);
  g.restore();
}

function dry(g: G, pts: Pts, width: number, opts: StrokeOpts = {}): void {
  const line = opts.smooth === false ? pts : sample(pts, false, 6);
  const n = line.length >> 1;
  if (n < 2) return;
  const seed = opts.seed ?? 1;
  const hairs = 4;
  g.save();
  g.strokeStyle = opts.color ?? P.ink;
  g.lineCap = 'round';
  g.lineWidth = (width / hairs) * 1.15;
  for (let h = 0; h < hairs; h++) {
    const off = (h / (hairs - 1) - 0.5) * width * 0.8;
    let drawing = false;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n - 1, i + 1);
      let nx = -(line[b * 2 + 1]! - line[a * 2 + 1]!);
      let ny = line[b * 2]! - line[a * 2]!;
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl;
      ny /= nl;
      const t = i / (n - 1);
      // 뒤로 갈수록 먹이 마른다
      const wet = noise(t * 7 + h * 3.3, seed + h * 31) * 0.5 + 0.5 > t * 0.75 - 0.08;
      const x = line[i * 2]! + nx * off;
      const y = line[i * 2 + 1]! + ny * off;
      if (wet) {
        if (drawing) g.lineTo(x, y);
        else g.moveTo(x, y);
        drawing = true;
      } else {
        drawing = false;
      }
    }
    g.stroke();
  }
  g.restore();
}

function dashes(g: G, pts: Pts, width: number, dash: number, gap: number, opts: StrokeOpts = {}): void {
  const line = opts.smooth === false ? pts : sample(pts, false, 8);
  const n = line.length >> 1;
  if (n < 2 || dash <= 0) return;
  const seed = opts.seed ?? 1;
  let i = 0;
  let from = 0; // 지금 토막 안에서 이미 지나온 거리
  let k = 0;
  let cur: number[] = [line[0]!, line[1]!];
  let need = dash * (0.8 + 0.4 * hash2(k, seed));
  let inDash = true;
  while (i < n - 1) {
    const ax = line[i * 2]!;
    const ay = line[i * 2 + 1]!;
    const bx = line[i * 2 + 2]!;
    const by = line[i * 2 + 3]!;
    const len = Math.hypot(bx - ax, by - ay);
    const left = len - from;
    if (left <= need) {
      if (inDash) cur.push(bx, by);
      need -= left;
      from = 0;
      i++;
    } else {
      from += need;
      const t = len > 0 ? from / len : 0;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      if (inDash) {
        cur.push(x, y);
        stroke(g, cur, width, width * 0.35, { ...opts, smooth: false, profile: 'swell', seed: seed + k });
      }
      k++;
      inDash = !inDash;
      cur = [x, y];
      need = (inDash ? dash : gap) * (0.8 + 0.4 * hash2(k, seed));
    }
  }
  if (inDash && cur.length >= 4) {
    stroke(g, cur, width, width * 0.35, { ...opts, smooth: false, profile: 'swell', seed: seed + k });
  }
}

// ── 무늬 ──────────────────────────────────────────────────────────
function bars(g: G, path: Path2D, box: Box, o: PatternOpts): void {
  const [x0, y0, x1, y1] = box;
  const w = x1 - x0;
  const h = y1 - y0;
  const gap = o.gap ?? h / 6;
  const width = o.width ?? gap * 0.42;
  const ang = o.angle ?? 0;
  const bend = o.bend ?? 0.12;
  const seed = o.seed ?? 3;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const reach = Math.hypot(w, h) / 2;
  clipped(g, path, () => {
    let k = 0;
    for (let d = -reach; d <= reach; d += gap, k++) {
      const wob = (hash2(k, seed) - 0.5) * gap * 0.35;
      const local = [-reach, d + wob, 0, d + wob - bend * reach, reach, d + wob + (hash2(k, seed + 5) - 0.5) * gap * 0.3];
      stroke(g, place(local, cx, cy, ang), width * 0.7, width * 0.7, {
        color: o.color,
        profile: 'swell',
        seed: seed + k * 13,
        wobble: 0.6,
      });
    }
  });
}

function speckles(g: G, path: Path2D, box: Box, o: PatternOpts): void {
  const [x0, y0, x1, y1] = box;
  const gap = o.gap ?? (y1 - y0) / 6;
  const size = o.width ?? gap * 0.3;
  const seed = o.seed ?? 5;
  const density = o.density ?? 0.7;
  clipped(g, path, () => {
    g.fillStyle = o.color;
    let k = 0;
    for (let y = y0; y <= y1; y += gap) {
      for (let x = x0; x <= x1; x += gap, k++) {
        if (hash2(k, seed) > density) continue;
        const px = x + (hash2(k, seed + 1) - 0.5) * gap * 0.9;
        const py = y + (hash2(k, seed + 2) - 0.5) * gap * 0.9;
        const r = size * (0.55 + 0.75 * hash2(k, seed + 3));
        g.beginPath();
        // 동그란 점보다 붓끝으로 찍은 점: 살짝 길쭉하고 기울었다
        g.ellipse(px, py, r, r * 0.62, hash2(k, seed + 4) * Math.PI, 0, TAU);
        g.fill();
      }
    }
  });
}

function lacing(g: G, path: Path2D, box: Box, o: PatternOpts): void {
  const [x0, y0, x1, y1] = box;
  const gap = o.gap ?? (y1 - y0) / 5;
  const width = o.width ?? gap * 0.16;
  const seed = o.seed ?? 7;
  clipped(g, path, () => {
    g.strokeStyle = o.color;
    g.lineWidth = width;
    g.lineCap = 'round';
    let row = 0;
    for (let y = y0 - gap; y <= y1 + gap; y += gap * 0.72, row++) {
      const shift = row % 2 ? gap * 0.5 : 0;
      let k = 0;
      for (let x = x0 - gap + shift; x <= x1 + gap; x += gap, k++) {
        const j = (hash2(row * 97 + k, seed) - 0.5) * gap * 0.16;
        g.beginPath();
        // 뒤쪽(왼쪽)을 향해 벌어진 반달: 깃 끝
        g.arc(x + gap * 0.3 + j, y + j, gap * 0.52, Math.PI * 0.55, Math.PI * 1.45);
        g.stroke();
      }
    }
  });
}

function hatch(g: G, path: Path2D, box: Box, o: PatternOpts): void {
  const [x0, y0, x1, y1] = box;
  const gap = o.gap ?? (y1 - y0) / 8;
  const width = o.width ?? gap * 0.22;
  const ang = o.angle ?? -0.9;
  const seed = o.seed ?? 11;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const reach = Math.hypot(x1 - x0, y1 - y0) / 2;
  clipped(g, path, () => {
    let k = 0;
    for (let d = -reach; d <= reach; d += gap, k++) {
      const a = -reach * (0.5 + 0.5 * hash2(k, seed));
      const b = reach * (0.5 + 0.5 * hash2(k, seed + 1));
      stroke(g, place([a, d, b, d + (hash2(k, seed + 2) - 0.5) * gap * 0.4], cx, cy, ang), width, width * 0.3, {
        color: o.color,
        smooth: false,
        seed: seed + k,
      });
    }
  });
}

export const kit: DrawKit = {
  ink: P.ink,

  hash: hash01,
  hash2,
  hashStr: hashString,
  rng,
  noise,

  mix,
  darken: (c, amount = 0.28) => mix(c, P.ink, amount),
  lighten: (c, amount = 0.3) => mix(c, P.paperLit, amount),
  alpha: alphaOf,
  lum,

  place,
  jitter,
  sample,

  blob,
  curve,
  poly,
  circle,
  ellipse,
  egg,
  feather,
  limb,
  ribbon,
  ring,

  inkWeight,
  outline,
  group,
  shade,
  clipped,

  stroke,
  cased,
  dry,
  dashes,

  bars,
  speckles,
  lacing,
  hatch,
};

/** 달걀꼴의 점 목록이 필요할 때(무늬·금 위치 계산) */
export { eggPts };
