/**
 * 도안 도구. 리그의 그림 도구(rigs/kit)에 도안용 줄임꼴을 얹었다.
 *
 * 한 벌로 보이게 하는 약속:
 *  - 테두리는 먹, 굵기는 `k.w` 하나. 부품은 `k.put` 으로 한 번에 올려 겹친 꼴이 실루엣 하나로 읽히게 한다.
 *  - 면은 평평한 색 + 그림자 면 하나(`k.part`). 빛은 왼쪽 위에서 온다.
 *  - 주제는 언제나 "색 면"이 나른다. 먹만으로 된 것은 밤 바탕에서 사라지므로 덧선(`k.hair`)으로만 쓴다.
 *    홀로 선 줄(실, 철사)은 `k.cord` 로 색 심을 넣는다.
 *  - 24px 에서는 잔선을 그리지 않는다(`k.fine` 이 false).
 */
import { P } from '../palette';
import { kit as base } from '../rigs/kit';
import type { DrawKit, Part, Pts, StrokeOpts } from '../rigs/kit';
import type { IconG } from './api';

export type { Part, Pts, StrokeOpts } from '../rigs/kit';

const TAU = Math.PI * 2;

export interface MotifKit extends DrawKit {
  /** 이름 있는 색 */
  readonly P: typeof P;
  /** 먹 테두리 굵기(64칸 단위). 작게 그릴수록 조금 굵다 */
  readonly w: number;
  /** 잔선을 그릴 만한 크기인가 (40px 부터) */
  readonly fine: boolean;
  /** 패 그림만큼 큰가 (60px 부터). 그림자 면에 빗금이 들어가고, 곁들이 장식을 그려도 된다 */
  readonly rich: boolean;

  // ── 면 ─────────────────────────────────────────────────────────
  /**
   * 부품 하나. depth = 그림자 면의 두께 배율(0 이면 없음, 음수면 왼쪽 위에 얹는 빛 면),
   * plane = 그 면의 색(생략하면 fill 을 먹 쪽으로 눌러서)
   */
  part(path: Path2D, fill: string, depth?: number, plane?: string): Part;
  /** 부품들을 한 실루엣으로: 먹 → 색 → 그림자 면 */
  put(g: IconG, parts: readonly Part[], weight?: number): void;
  /** 부품 하나를 바로 올린다 */
  one(g: IconG, path: Path2D, fill: string, depth?: number, plane?: string): void;
  /** 테두리 없이 색만 */
  flat(g: IconG, path: Path2D, fill: string): void;
  /** 여러 색을 칠한 면 위에 그림자 면을 덧씌운다(얼굴처럼 무늬가 있는 것) */
  veil(g: IconG, path: Path2D, depth?: number): void;
  /**
   * 옮기고(x, y) 돌리고(rot) 줄여서(s) 그린다. draw 가 받는 도구는 줄인 만큼 테두리를 굵혀 둔 것이라
   * 작게 그린 조각도 같은 굵기의 먹선을 두른다. flip = 좌우로 뒤집기
   */
  at(g: IconG, x: number, y: number, rot: number, s: number, draw: (k: MotifKit) => void, flip?: boolean): void;

  // ── 선 ─────────────────────────────────────────────────────────
  /** 먹 덧선. 작은 크기에서는 그리지 않는다 */
  hair(g: IconG, pts: Pts, w0: number, w1?: number, opts?: StrokeOpts): void;
  /** 색 심 + 먹 테두리의 줄. 밤 바탕에서도 보인다 */
  cord(g: IconG, pts: Pts, width: number, color?: string, smooth?: boolean): void;
  dot(g: IconG, x: number, y: number, r: number, color?: string): void;

  // ── 꼴 ─────────────────────────────────────────────────────────
  /** 손으로 오린 동그라미 */
  disc(x: number, y: number, r: number, seed?: number, wob?: number): Path2D;
  /** 손으로 오린 타원 */
  oval(x: number, y: number, rx: number, ry: number, rot?: number, seed?: number, wob?: number): Path2D;
  /** 중심 기준 네모. rot 으로 돌린다. r = 모서리 굴림 */
  box(cx: number, cy: number, w: number, h: number, rot?: number, r?: number): Path2D;
  /** 위아래 폭이 다른 네모(사다리꼴). (cx, cy) = 중심 */
  trap(cx: number, cy: number, wTop: number, wBot: number, h: number, rot?: number): Path2D;
  /** 불길 한 가닥. (x, y) = 밑동 가운데, 위(−y)로 h 만큼. lean = 끝이 쏠리는 쪽(−1..1) */
  flame(x: number, y: number, w: number, h: number, lean?: number): Path2D;
  /** 초승달. bite = 파먹은 정도(0..1), rot = 뿔이 향하는 쪽(0 = 오른쪽) */
  crescent(x: number, y: number, r: number, bite?: number, rot?: number): Path2D;
  /** 뾰족 별. n = 끝 수, inner = 안쪽 반지름 비율 */
  star(x: number, y: number, r: number, n?: number, inner?: number, rot?: number): Path2D;
  /** 네 갈래 반짝임(안으로 휜 별) */
  spark(x: number, y: number, r: number, rot?: number, pinch?: number): Path2D;
  /** 부채꼴 띠. r0 = 안쪽, r1 = 바깥쪽 반지름 */
  sector(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): Path2D;
  /** 고리(가운데가 뚫린 원). 네모 구멍이면 square = true */
  annulus(cx: number, cy: number, r1: number, r0: number, square?: boolean): Path2D;
  /** 물방울. (x, y) = 둥근 쪽 중심, angle 쪽으로 len 만큼 뾰족하다 */
  drop(x: number, y: number, r: number, len: number, angle: number): Path2D;
  /** 양 끝이 둥근 막대 */
  bar(x0: number, y0: number, x1: number, y1: number, r: number): Path2D;
}

// ── 꼴 ────────────────────────────────────────────────────────────
function disc(x: number, y: number, r: number, seed = 1, wob = 0.035): Path2D {
  return base.blob(base.jitter(base.ring(x, y, r, r, 10, seed * 0.7), r * wob, seed), 0.56);
}

function oval(x: number, y: number, rx: number, ry: number, rot = 0, seed = 1, wob = 0.035): Path2D {
  return base.blob(base.jitter(base.ring(x, y, rx, ry, 10, rot), Math.min(rx, ry) * wob, seed), 0.56);
}

function box(cx: number, cy: number, w: number, h: number, rot = 0, r = 0): Path2D {
  const hw = w / 2;
  const hh = h / 2;
  if (r <= 0) return base.poly(base.place([-hw, -hh, hw, -hh, hw, hh, -hw, hh], cx, cy, rot));
  const q = Math.min(r, hw, hh);
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const at = (x: number, y: number): [number, number] => [cx + x * c - y * s, cy + x * s + y * c];
  const p = new Path2D();
  // 시계 방향: 모서리 앞까지 곧게, 모서리는 굴려서. [앞점, 모서리, 뒷점]
  const run: number[][] = [
    [hw - q, -hh, hw, -hh, hw, -hh + q],
    [hw, hh - q, hw, hh, hw - q, hh],
    [-hw + q, hh, -hw, hh, -hw, hh - q],
    [-hw, -hh + q, -hw, -hh, -hw + q, -hh],
  ];
  const start = at(-hw + q, -hh);
  p.moveTo(start[0], start[1]);
  for (const c4 of run) {
    const before = at(c4[0]!, c4[1]!);
    const corner = at(c4[2]!, c4[3]!);
    const after = at(c4[4]!, c4[5]!);
    p.lineTo(before[0], before[1]);
    p.quadraticCurveTo(corner[0], corner[1], after[0], after[1]);
  }
  p.closePath();
  return p;
}

function trap(cx: number, cy: number, wTop: number, wBot: number, h: number, rot = 0): Path2D {
  const t = wTop / 2;
  const b = wBot / 2;
  const hh = h / 2;
  return base.poly(base.place([-t, -hh, t, -hh, b, hh, -b, hh], cx, cy, rot));
}

function flame(x: number, y: number, w: number, h: number, lean = 0): Path2D {
  const a = w / 2;
  const tx = x + lean * a * 1.1;
  const ty = y - h;
  const p = new Path2D();
  p.moveTo(tx, ty);
  // 불룩한 쪽: 끝에서 배로
  p.bezierCurveTo(tx + a * 0.2, ty + h * 0.32, x + a * 1.3, y - h * 0.52, x + a * 0.96, y - h * 0.2);
  // 밑동
  p.bezierCurveTo(x + a * 0.74, y + h * 0.05, x - a * 0.74, y + h * 0.05, x - a * 0.96, y - h * 0.2);
  // 패인 쪽: 배에서 한 번 휘어 끝으로
  p.bezierCurveTo(x - a * 1.25, y - h * 0.5, x - a * 0.1 + lean * a * 0.5, y - h * 0.56, tx, ty);
  p.closePath();
  return p;
}

function crescent(x: number, y: number, r: number, bite = 0.5, rot = 0): Path2D {
  const r2 = r * (0.78 + 0.1 * bite);
  const d = r * (0.28 + 0.5 * bite);
  const ix = (r * r - r2 * r2 + d * d) / (2 * d);
  const iy = Math.sqrt(Math.max(0, r * r - ix * ix));
  const th = Math.atan2(iy, ix);
  const ph = Math.atan2(iy, ix - d);
  const p = new Path2D();
  p.arc(x, y, r, rot + th, rot + TAU - th);
  p.arc(x + Math.cos(rot) * d, y + Math.sin(rot) * d, r2, rot - ph, rot + ph, true);
  p.closePath();
  return p;
}

function star(x: number, y: number, r: number, n = 5, inner = 0.45, rot = -Math.PI / 2): Path2D {
  const pts: number[] = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * TAU;
    const rr = i % 2 ? r * inner : r;
    pts.push(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  return base.poly(pts);
}

function spark(x: number, y: number, r: number, rot = 0, pinch = 0.22): Path2D {
  const p = new Path2D();
  for (let i = 0; i < 4; i++) {
    const a = rot + (i / 4) * TAU - Math.PI / 2;
    const b = a + TAU / 8;
    // 긴 끝과 짧은 끝이 번갈아 나오지 않게 네 끝이 같다. 사이는 안으로 휜다
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) p.moveTo(px, py);
    const na = a + TAU / 4;
    p.quadraticCurveTo(x + Math.cos(b) * r * pinch, y + Math.sin(b) * r * pinch, x + Math.cos(na) * r, y + Math.sin(na) * r);
  }
  p.closePath();
  return p;
}

function sector(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): Path2D {
  const p = new Path2D();
  p.arc(cx, cy, r1, a0, a1);
  if (r0 > 0) p.arc(cx, cy, r0, a1, a0, true);
  else p.lineTo(cx, cy);
  p.closePath();
  return p;
}

function annulus(cx: number, cy: number, r1: number, r0: number, square = false): Path2D {
  const p = new Path2D();
  p.arc(cx, cy, r1, 0, TAU);
  p.closePath();
  if (square) {
    // 바깥과 반대로 돌아야 구멍이 된다
    p.moveTo(cx - r0, cy - r0);
    p.lineTo(cx - r0, cy + r0);
    p.lineTo(cx + r0, cy + r0);
    p.lineTo(cx + r0, cy - r0);
  } else {
    p.moveTo(cx + r0, cy);
    p.arc(cx, cy, r0, 0, TAU, true);
  }
  p.closePath();
  return p;
}

const drop = (x: number, y: number, r: number, len: number, angle: number): Path2D =>
  base.limb(x, y, r, x + Math.cos(angle) * len, y + Math.sin(angle) * len, 0.05);

const bar = (x0: number, y0: number, x1: number, y1: number, r: number): Path2D => base.limb(x0, y0, r, x1, y1, r);

/**
 * 그림자 면의 색. 더운 색은 먹 쪽으로, 찬 색은 쪽빛 쪽으로 누른다
 * (옅은 찬 색을 먹으로 누르면 때 탄 잿빛이 된다).
 */
function shadeTone(fill: string): string {
  if (fill[0] === '#' && fill.length === 7) {
    const n = parseInt(fill.slice(1), 16);
    const r = (n >> 16) & 255;
    const b = n & 255;
    if (b > r + 8) return base.mix(fill, P.indigoLit, 0.3);
  }
  return base.darken(fill, 0.22);
}

// ── 도구 한 벌 ────────────────────────────────────────────────────
/** 큰 크기에서의 먹 테두리 굵기 */
const WEIGHT = 2.1;
/** 그림자 면이 밀리는 양 */
const SHADE_DX = -2.2;
const SHADE_DY = -2.6;

function makeKit(w: number, fine: boolean, rich: boolean): MotifKit {
  const part = (path: Path2D, fill: string, depth = 1, plane?: string): Part => {
    if (depth === 0) return { path, fill };
    return {
      path,
      fill,
      shade: plane ?? shadeTone(fill),
      shadeDx: SHADE_DX * depth,
      shadeDy: SHADE_DY * depth,
    };
  };
  // 그림자 면에 칼자국(빗금)을 넣는다. 목판으로 찍은 그림의 그늘
  const hatch = (g: IconG, path: Path2D, dx: number, dy: number): void => {
    g.save();
    g.clip(path);
    g.translate(dx, dy);
    const cut = new Path2D();
    cut.rect(-1e4, -1e4, 2e4, 2e4);
    cut.addPath(path);
    g.clip(cut, 'evenodd');
    g.translate(-dx, -dy);
    g.strokeStyle = P.ink;
    g.lineCap = 'butt';
    const gap = w * 1.5;
    for (let i = -26; i <= 26; i++) {
      const c = i * gap + (base.hash2(i, 7) - 0.5) * gap * 0.3;
      const lean = (base.hash2(i, 11) - 0.5) * 3;
      g.lineWidth = w * (0.3 + 0.16 * base.hash2(i, 3));
      g.beginPath();
      g.moveTo(c + 45 + lean, -45);
      g.lineTo(c - 45, 45);
      g.stroke();
    }
    g.restore();
  };
  const put = (g: IconG, parts: readonly Part[], weight: number = w): void => {
    base.group(g, parts, weight);
    if (!rich) return;
    for (const p of parts) {
      const dy = p.shadeDy ?? 0;
      if (p.shade && Math.abs(dy) >= 1.5) hatch(g, p.path, p.shadeDx ?? 0, dy);
    }
  };
  const self: MotifKit = {
    ...base,
    P,
    w,
    fine,
    rich,
    part,
    put,
    one: (g, path, fill, depth = 1, plane) => put(g, [part(path, fill, depth, plane)]),
    flat: (g, path, fill) => {
      g.fillStyle = fill;
      g.fill(path);
    },
    veil: (g, path, depth = 1) => {
      base.shade(g, path, base.alpha(P.indigo, 0.24), SHADE_DX * depth, SHADE_DY * depth);
      if (rich && Math.abs(SHADE_DY * depth) >= 1.5) hatch(g, path, SHADE_DX * depth, SHADE_DY * depth);
    },
    at: (g, x, y, rot, s, draw, flip = false) => {
      g.save();
      g.translate(x, y);
      if (rot !== 0) g.rotate(rot);
      g.scale(flip ? -s : s, s);
      draw(s === 1 ? self : makeKit(w / s, fine, rich));
      g.restore();
    },
    hair: (g, pts, w0, w1, opts) => {
      if (fine) base.stroke(g, pts, w0, w1, opts);
    },
    cord: (g, pts, width, color = P.paperAged, smooth = true) => base.cased(g, pts, width, color, w * 0.72, P.ink, smooth),
    dot: (g, x, y, r, color = P.ink) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    },
    disc,
    oval,
    box,
    trap,
    flame,
    crescent,
    star,
    spark,
    sector,
    annulus,
    drop,
    bar,
  };
  return self;
}

const kits = new Map<string, MotifKit>();

/**
 * size(px) 로 그릴 때 쓸 도구. 작을수록 테두리가 굵어지고 잔선이 빠진다.
 * shrink = 그림 전체에 걸릴 배율(칸 맞춤). 줄여 그려도 테두리 굵기는 그대로이게 그만큼 굵혀 둔다
 */
export function kitFor(size: number, shrink = 1): MotifKit {
  const s = size >= 60 ? 60 : size >= 40 ? 40 : Math.max(12, Math.round(size / 2) * 2);
  const key = `${s}|${shrink}`;
  let k = kits.get(key);
  if (!k) {
    const boost = s >= 40 ? 1 : 1 + ((40 - s) / 40) * 0.6;
    k = makeKit((WEIGHT * boost) / shrink, s >= 40, s >= 60);
    kits.set(key, k);
  }
  return k;
}

export type { DrawKit };
