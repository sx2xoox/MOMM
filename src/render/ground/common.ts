/**
 * 바닥 그림 도구. 목판으로 찍은 느낌: 평평한 색 두세 벌, 손으로 오린 꼴, 드문 무늬, 한지 섬유결.
 *
 * 바닥 화가(GroundPainter)는 싸움터와 분위기 색을 받아 "계획"을 세운다.
 * 계획은 조각(Stamp)의 목록이고, 조각마다 테두리 상자가 있어 타일(≤1024px)별로 걸치는 것만 찍는다.
 * 모든 무작위는 arena.seed 에서 나온다 — 같은 씨앗이면 같은 바닥.
 */
import { TAU } from '@/core/math';
import { Rng } from '@/core/rng';
import type { Arena } from '@/sim/types';
import type { Color } from '../look';
import { mix, P } from '../palette';

export type G2 = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface Ambient {
  night: Color;
  fog: Color;
  light: Color;
  /** 어둠의 깊이(0..1, 빛 밖에서 화면이 가라앉는 몫). 생략하면 모든 경이 같다(light.ts 의 NIGHT_DEPTH) */
  depth?: number;
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 바닥에 붙박인 빛 (등롱, 금 간 틈) */
export interface StaticLight {
  x: number;
  y: number;
  /** 월드 단위 */
  r: number;
  color: Color;
  /** 0..1 */
  strength: number;
  /** 깜빡임 0..1 */
  flicker?: number;
}

export interface GroundPlan {
  /** 그려 둔 바닥 바깥을 채우는 색 */
  outer: Color;
  /** rect 에 걸치는 것을 전부 그린다. g 는 월드 단위 */
  paint(g: G2, rect: Rect): void;
  lights: StaticLight[];
  /** 떠다니는 안개의 양 0..1 */
  mist: number;
}

export type GroundPainter = (arena: Arena, ambient: Ambient) => GroundPlan;

/** 싸움터 밖으로 그려 두는 너비 (월드 단위) */
export const GROUND_BORDER = 208;

// ── 조각 목록 ────────────────────────────────────────────────────────────────

export interface Stamp {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  draw(g: G2): void;
}

/** 조각을 순서대로 쌓아 두었다가 타일마다 걸치는 것만 그린다 */
export class StampList {
  private items: Stamp[] = [];

  add(x0: number, y0: number, x1: number, y1: number, draw: (g: G2) => void): void {
    this.items.push({ x0, y0, x1, y1, draw });
  }

  /** 중심과 반지름으로 */
  at(x: number, y: number, r: number, draw: (g: G2) => void): void {
    this.items.push({ x0: x - r, y0: y - r, x1: x + r, y1: y + r, draw });
  }

  paint(g: G2, rect: Rect): void {
    const it = this.items;
    for (let i = 0; i < it.length; i++) {
      const s = it[i]!;
      if (s.x1 < rect.x0 || s.x0 > rect.x1 || s.y1 < rect.y0 || s.y0 > rect.y1) continue;
      s.draw(g);
    }
  }

  get size(): number {
    return this.items.length;
  }
}

// ── 손으로 오린 꼴 ───────────────────────────────────────────────────────────

/**
 * 손으로 오린 덩어리의 꼭짓점. 둥글지만 고르지 않고, 가끔 칼이 꺾인 모서리가 있다.
 * 돌려주는 배열은 [x0, y0, x1, y1, …].
 */
export function cutBlob(rng: Rng, cx: number, cy: number, rx: number, ry: number, rough = 0.28, n = 0): number[] {
  const count = n > 0 ? n : 7 + Math.floor(rng.next() * 5);
  const rot = rng.angle();
  const pts: number[] = [];
  let a = rng.angle();
  for (let i = 0; i < count; i++) {
    a += (TAU / count) * (0.7 + rng.next() * 0.6);
    const k = 1 - rough + rng.next() * rough * 2;
    const px = Math.cos(a) * rx * k;
    const py = Math.sin(a) * ry * k;
    const x = cx + px * Math.cos(rot) - py * Math.sin(rot);
    const y = cy + px * Math.sin(rot) + py * Math.cos(rot);
    pts.push(x, y);
    // 같은 점을 한 번 더 넣으면 그 자리가 모서리로 꺾인다
    if (rng.next() < 0.22) pts.push(x, y);
  }
  return pts;
}

/** 꼭짓점들을 지나가는 닫힌 꼴을 따라간다. 겹친 점은 꺾인 모서리가 된다 */
export function traceCut(g: G2, pts: readonly number[]): void {
  const n = pts.length >> 1;
  if (n < 3) return;
  const lx = pts[(n - 1) * 2]!;
  const ly = pts[(n - 1) * 2 + 1]!;
  g.moveTo((lx + pts[0]!) / 2, (ly + pts[1]!) / 2);
  for (let i = 0; i < n; i++) {
    const x = pts[i * 2]!;
    const y = pts[i * 2 + 1]!;
    const j = (i + 1) % n;
    g.quadraticCurveTo(x, y, (x + pts[j * 2]!) / 2, (y + pts[j * 2 + 1]!) / 2);
  }
  g.closePath();
}

export function fillCut(g: G2, pts: readonly number[], color: Color): void {
  g.fillStyle = color;
  g.beginPath();
  traceCut(g, pts);
  g.fill();
}

/** 꼭짓점 묶음의 테두리 상자 */
export function boundsOf(pts: readonly number[], pad = 0): Rect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    const x = pts[i]!;
    const y = pts[i + 1]!;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
}

/** 덩어리 하나를 조각으로 넣는다 */
export function stampBlob(list: StampList, pts: number[], color: Color, alpha = 1): void {
  const b = boundsOf(pts, 2);
  list.add(b.x0, b.y0, b.x1, b.y1, (g) => {
    if (alpha < 1) g.globalAlpha = alpha;
    fillCut(g, pts, color);
    if (alpha < 1) g.globalAlpha = 1;
  });
}

/**
 * 먹선 한 줄. 가운데가 굵고 끝이 가늘다. 점들을 지나는 매끈한 줄을 면으로 채운다.
 * pts = [x0, y0, x1, y1, …], width = 가장 굵은 곳의 굵기.
 */
export function inkStroke(g: G2, pts: readonly number[], width: number, color: Color, taper = 0.75): void {
  const n = pts.length >> 1;
  if (n < 2) return;
  const lx: number[] = [];
  const ly: number[] = [];
  const rx: number[] = [];
  const ry: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = pts[i * 2]!;
    const y = pts[i * 2 + 1]!;
    const ax = pts[Math.max(0, i - 1) * 2]!;
    const ay = pts[Math.max(0, i - 1) * 2 + 1]!;
    const bx = pts[Math.min(n - 1, i + 1) * 2]!;
    const by = pts[Math.min(n - 1, i + 1) * 2 + 1]!;
    let nx = -(by - ay);
    let ny = bx - ax;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    const t = n === 1 ? 0 : i / (n - 1);
    // 양 끝으로 갈수록 가늘어진다
    const w = (width / 2) * (1 - taper * Math.pow(Math.abs(t * 2 - 1), 2.2));
    lx.push(x + nx * w);
    ly.push(y + ny * w);
    rx.push(x - nx * w);
    ry.push(y - ny * w);
  }
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(lx[0]!, ly[0]!);
  for (let i = 1; i < n; i++) g.lineTo(lx[i]!, ly[i]!);
  for (let i = n - 1; i >= 0; i--) g.lineTo(rx[i]!, ry[i]!);
  g.closePath();
  g.fill();
}

/** 구불거리는 줄의 점들. from → to 사이를 seg 간격으로 끊고 옆으로 흔든다 */
export function wobblyLine(rng: Rng, x0: number, y0: number, x1: number, y1: number, seg: number, wobble: number): number[] {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(2, Math.ceil(len / seg));
  const nx = -(y1 - y0) / (len || 1);
  const ny = (x1 - x0) / (len || 1);
  const pts: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const edge = i === 0 || i === n ? 0 : 1;
    const o = (rng.next() * 2 - 1) * wobble * edge;
    pts.push(x0 + (x1 - x0) * t + nx * o, y0 + (y1 - y0) * t + ny * o);
  }
  return pts;
}

/** 한 번 꺾이며 나아가는 길(뿌리·금·발자국 줄). 방향이 조금씩 틀어진다 */
export function wander(rng: Rng, x: number, y: number, angle: number, step: number, count: number, turn: number): number[] {
  const pts: number[] = [x, y];
  let a = angle;
  for (let i = 0; i < count; i++) {
    a += (rng.next() * 2 - 1) * turn;
    x += Math.cos(a) * step * (0.7 + rng.next() * 0.6);
    y += Math.sin(a) * step * (0.7 + rng.next() * 0.6);
    pts.push(x, y);
  }
  return pts;
}

// ── 흩뿌리기 ─────────────────────────────────────────────────────────────────

/**
 * 고르게 흩어진 자리들. cell 크기의 칸마다 chance 확률로 한 자리(칸 안에서 흔든다).
 * 완전한 무작위보다 뭉치지 않아서 "사람이 놓은" 것처럼 보인다.
 */
export function scatter(
  rng: Rng,
  rect: Rect,
  cell: number,
  chance: number,
  each: (x: number, y: number) => void,
): void {
  for (let y = rect.y0; y < rect.y1; y += cell) {
    for (let x = rect.x0; x < rect.x1; x += cell) {
      const jx = rng.next();
      const jy = rng.next();
      if (rng.next() < chance) each(x + jx * cell, y + jy * cell);
    }
  }
}

/** 칸 좌표로 만드는 씨앗 — 타일 경계와 상관없이 같은 칸은 같은 무늬 */
export function cellSeed(seed: number, cx: number, cy: number): number {
  let h = seed ^ Math.imul(cx | 0, 0x27d4eb2d) ^ Math.imul(cy | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/**
 * 한지 섬유결. 짧고 가는 실이 제멋대로 누워 있고, 사이사이 티가 박혀 있다.
 * 칸 단위 씨앗이라 타일 이음매가 보이지 않는다.
 */
export function paintFibres(g: G2, rect: Rect, seed: number, light: Color, dark: Color, density = 1): void {
  const CELL = 96;
  const reach = 34;
  const cx0 = Math.floor((rect.x0 - reach) / CELL);
  const cx1 = Math.floor((rect.x1 + reach) / CELL);
  const cy0 = Math.floor((rect.y0 - reach) / CELL);
  const cy1 = Math.floor((rect.y1 + reach) / CELL);
  g.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    g.strokeStyle = pass === 0 ? light : dark;
    g.fillStyle = pass === 0 ? light : dark;
    g.beginPath();
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const r = new Rng(cellSeed(seed + pass * 7919, cx, cy));
        const n = Math.round((pass === 0 ? 5 : 3) * density);
        for (let i = 0; i < n; i++) {
          const x = (cx + r.next()) * CELL;
          const y = (cy + r.next()) * CELL;
          const a = r.angle();
          const len = 8 + r.next() * 24;
          const bend = (r.next() - 0.5) * len * 0.7;
          const ex = x + Math.cos(a) * len;
          const ey = y + Math.sin(a) * len;
          g.moveTo(x, y);
          g.quadraticCurveTo((x + ex) / 2 - Math.sin(a) * bend, (y + ey) / 2 + Math.cos(a) * bend, ex, ey);
        }
      }
    }
    g.lineWidth = pass === 0 ? 0.9 : 0.8;
    g.globalAlpha = pass === 0 ? 0.11 : 0.2;
    g.stroke();
    // 티
    g.beginPath();
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const r = new Rng(cellSeed(seed + 31337 + pass * 104729, cx, cy));
        const n = Math.round((pass === 0 ? 7 : 6) * density);
        for (let i = 0; i < n; i++) {
          const x = (cx + r.next()) * CELL;
          const y = (cy + r.next()) * CELL;
          const s = 0.7 + r.next() * 1.1;
          g.rect(x, y, s, s);
        }
      }
    }
    g.globalAlpha = pass === 0 ? 0.16 : 0.28;
    g.fill();
  }
  g.globalAlpha = 1;
}

// ── 색 ───────────────────────────────────────────────────────────────────────

/** 바닥 색을 분위기 색 쪽으로 조금 물들인다 */
export const tint = (c: Color, toward: Color, k: number): Color => mix(c, toward, k);

/** 먹 쪽으로 */
export const darker = (c: Color, k: number): Color => mix(c, P.black, k);
/** 종이 쪽으로 */
export const lighter = (c: Color, k: number): Color => mix(c, P.paperLit, k);

// ── 싸움터 가장자리 ──────────────────────────────────────────────────────────

/** 싸움터 사각형과 바깥 그림 범위 */
export function arenaRects(arena: Arena): { inner: Rect; outer: Rect } {
  const hw = arena.w / 2;
  const hh = arena.h / 2;
  return {
    inner: { x0: -hw, y0: -hh, x1: hw, y1: hh },
    outer: { x0: -hw - GROUND_BORDER, y0: -hh - GROUND_BORDER, x1: hw + GROUND_BORDER, y1: hh + GROUND_BORDER },
  };
}

/**
 * 벽 안쪽으로 드리운 그늘. 평평한 띠 두 겹(번짐 대신 판을 두 번 찍은 느낌).
 * 움직임이 멈추는 자리를 바닥 쪽에서도 읽히게 한다.
 */
export function stampWallShade(list: StampList, arena: Arena, color: Color, seed: number): void {
  const hw = arena.w / 2;
  const hh = arena.h / 2;
  const rng = new Rng(seed ^ 0x5a17);
  const band = (depth: number, alpha: number): void => {
    // 위·아래·왼쪽·오른쪽 띠. 안쪽 가장자리가 고르지 않다
    const top: number[] = [-hw, -hh];
    for (let x = -hw; x <= hw; x += 46) top.push(x, -hh + depth * (0.7 + rng.next() * 0.6));
    top.push(hw, -hh);
    const bot: number[] = [-hw, hh];
    for (let x = -hw; x <= hw; x += 46) bot.push(x, hh - depth * 0.6 * (0.7 + rng.next() * 0.6));
    bot.push(hw, hh);
    const left: number[] = [-hw, -hh];
    for (let y = -hh; y <= hh; y += 46) left.push(-hw + depth * 0.8 * (0.7 + rng.next() * 0.6), y);
    left.push(-hw, hh);
    const right: number[] = [hw, -hh];
    for (let y = -hh; y <= hh; y += 46) right.push(hw - depth * 0.8 * (0.7 + rng.next() * 0.6), y);
    right.push(hw, hh);
    const poly = (pts: number[]) => {
      const b = boundsOf(pts);
      list.add(b.x0, b.y0, b.x1, b.y1, (g) => {
        g.globalAlpha = alpha;
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(pts[0]!, pts[1]!);
        for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
        g.closePath();
        g.fill();
        g.globalAlpha = 1;
      });
    };
    poly(top);
    poly(bot);
    poly(left);
    poly(right);
  };
  band(46, 0.3);
  band(20, 0.34);
}

/** 싸움터 둘레의 굵은 먹선. 살짝 떨린다 */
export function stampBoundaryInk(list: StampList, arena: Arena, color: Color, seed: number, width = 5): void {
  const hw = arena.w / 2;
  const hh = arena.h / 2;
  const rng = new Rng(seed ^ 0xb0b0);
  const side = (x0: number, y0: number, x1: number, y1: number): void => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const parts = Math.max(1, Math.round(len / 420));
    for (let i = 0; i < parts; i++) {
      const ax = x0 + ((x1 - x0) * i) / parts;
      const ay = y0 + ((y1 - y0) * i) / parts;
      const bx = x0 + ((x1 - x0) * (i + 1)) / parts;
      const by = y0 + ((y1 - y0) * (i + 1)) / parts;
      const pts = wobblyLine(rng, ax, ay, bx, by, 60, 1.6);
      const b = boundsOf(pts, width);
      list.add(b.x0, b.y0, b.x1, b.y1, (g) => inkStroke(g, pts, width, color, 0.35));
    }
  };
  side(-hw, -hh, hw, -hh);
  side(hw, -hh, hw, hh);
  side(hw, hh, -hw, hh);
  side(-hw, hh, -hw, -hh);
}

/** 사각형 하나를 채우는 조각 */
export function stampRect(list: StampList, r: Rect, color: Color): void {
  list.add(r.x0, r.y0, r.x1, r.y1, (g) => {
    g.fillStyle = color;
    g.fillRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
  });
}

/** 큰 덩어리 얼룩을 고르게 깐다 (둘째 판) */
export function stampPatches(
  list: StampList,
  rng: Rng,
  rect: Rect,
  cell: number,
  chance: number,
  sizeMin: number,
  sizeMax: number,
  color: Color,
  alpha = 1,
): void {
  scatter(rng, rect, cell, chance, (x, y) => {
    const rx = sizeMin + rng.next() * (sizeMax - sizeMin);
    const ry = rx * (0.45 + rng.next() * 0.5);
    stampBlob(list, cutBlob(rng, x, y, rx, ry, 0.3), color, alpha);
  });
}
