/**
 * 장판. 전조(age < delay)는 테두리와 "차오르는" 안쪽 면으로, 활성은 기운마다 다른 평평한 무늬로 그린다.
 * 닭의 장판은 더운 색에 먹 테두리, 밤손님의 장판은 찬 색에 조용하게.
 */
import { clamp01, hash01, TAU } from '@/core/math';
import type { Zone, ZoneShape } from '@/sim/types';
import type { Color, ZoneVisual } from '../look';
import { P } from '../palette';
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

type EdgeKind = 'smooth' | 'flame' | 'spike' | 'wobble' | 'zig' | 'splat' | 'ray';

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
  web: 'smooth',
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
 * 돌려주는 객체는 재사용한다(다음 호출 전에 다 쓸 것).
 */
export function zoneGlow(z: Zone): ZoneGlow | null {
  const hostile = z.team === 1;
  const out = glowOut;
  out.warm = hostile;
  if (z.age < z.delay) {
    if (!hostile) return null;
    const p = clamp01(z.age / Math.max(0.001, z.delay));
    out.whole = 0.2;
    out.strength = 0.16 + 0.3 * p;
    out.fill = p;
    return out;
  }
  const k = GLOW[z.visual] ?? 0;
  out.whole = 0;
  out.fill = 1;
  if (hostile) out.strength = Math.max(0.34, 0.7 * k) * lifeFade(z);
  else out.strength = 0.3 * k * lifeFade(z);
  return out.strength > 0.01 ? out : null;
}

/** 사라지기 직전에 옅어진다 */
function lifeFade(z: Zone): number {
  if (z.duration <= 0) return Math.max(0.25, z.pulse);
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
      }
      poly.push(x + nx * d, y + ny * d);
    }
    if (kind === 'wobble' || kind === 'splat') {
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
  const tn = tone(z);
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
  g.globalAlpha = 0.1;
  g.fillStyle = tn.a;
  g.beginPath();
  traceZone(g, shape);
  fill(g, ring);

  // 차오르는 면: 때가 가까울수록 짙고 밝다
  const hot = p > 0.82;
  g.globalAlpha = 0.2 + 0.2 * p + (hot ? 0.12 : 0);
  g.fillStyle = hot ? tn.b : tn.a;
  g.beginPath();
  traceZone(g, shape, p);
  fill(g, ring);
  // 차오르는 면의 앞 가장자리
  g.globalAlpha = 0.85;
  g.strokeStyle = hot ? P.dawnHot : P.dawn;
  g.lineWidth = 1.7;
  g.beginPath();
  traceZone(g, shape, p);
  g.stroke();

  // 돌진 길: 나아가는 쪽을 가리키는 꺾쇠
  if (shape.kind === 'line' && shape.len > 60) {
    const hw = Math.min(shape.width * 0.28, 16);
    g.globalAlpha = 0.5;
    g.strokeStyle = tn.b;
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
  g.strokeStyle = hot ? tn.b : tn.a;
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
    case 'web': {
      g.strokeStyle = tn.b;
      g.lineWidth = 1.1;
      g.globalAlpha = 0.55 * k;
      g.beginPath();
      const spokes = 8;
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * TAU + id;
        g.moveTo(c.x, c.y);
        g.lineTo(c.x + Math.cos(a) * R * 1.4, c.y + Math.sin(a) * R * 1.4);
      }
      for (let j = 1; j <= 3; j++) {
        const rr = R * j * 0.3;
        for (let i = 0; i <= spokes; i++) {
          const a = (i / spokes) * TAU + id;
          const x = c.x + Math.cos(a) * rr;
          const y = c.y + Math.sin(a) * rr;
          if (i === 0) g.moveTo(x, y);
          else {
            const m = a - TAU / spokes / 2;
            g.quadraticCurveTo(c.x + Math.cos(m) * rr * 0.8, c.y + Math.sin(m) * rr * 0.8, x, y);
          }
        }
      }
      g.stroke();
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

/** 가운데서 뻗는 무늬는 꼴 밖으로 삐져나오므로 꼴로 오려 낸다 */
const NEEDS_CLIP: Partial<Record<ZoneVisual, true>> = { dawn: true, web: true, slam: true, wind: true, moon: true, gonu: true };

function drawActive(g: G, z: Zone, time: number, reduceFlash: boolean): void {
  const shape = z.shape;
  const hostile = z.team === 1;
  const tn = tone(z);
  const t = time + z.id * 0.37;
  const k = lifeFade(z);
  const kind = EDGE[z.visual] ?? 'smooth';
  const amp = (hostile ? 1 : 0.7) * (kind === 'flame' ? 9 : kind === 'spike' ? 10 : kind === 'ray' ? 11 : kind === 'zig' ? 5 : 5);
  const dark = z.visual === 'ink' || z.visual === 'shadow';

  // 몸: 평평한 면
  g.beginPath();
  const holes = traceEdge(g, shape, kind, z.id, t, amp);
  g.fillStyle = tn.a;
  g.globalAlpha = (dark ? (hostile ? 0.56 : 0.62) : hostile ? 0.4 : 0.13) * k;
  fill(g, holes);

  const clip = NEEDS_CLIP[z.visual] === true && !(shape.kind === 'circle' && (z.visual === 'wind' || z.visual === 'moon'));
  if (clip) {
    g.save();
    g.beginPath();
    traceZone(g, shape);
    if (shape.kind === 'ring') g.clip('evenodd');
    else g.clip();
    motif(g, z, tn, t, k);
    g.restore();
  } else {
    motif(g, z, tn, t, k);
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
    g.strokeStyle = dark ? tn.b : tn.a;
    g.lineWidth = 2.6;
    g.stroke();
  } else {
    g.globalAlpha = 0.6 * k;
    g.strokeStyle = dark ? tn.b : tn.a;
    g.lineWidth = 1.5;
    g.stroke();
  }

  // 터지는 순간: 밝은 면이 한 번 덮였다 걷힌다
  if (z.pulse > 0.02) {
    g.globalAlpha = z.pulse * (hostile ? 0.55 : 0.28) * (reduceFlash ? 0.45 : 1);
    g.fillStyle = tn.b;
    g.beginPath();
    traceZone(g, shape);
    fill(g, shape.kind === 'ring');
    if (hostile || !dark) {
      g.globalAlpha = z.pulse * 0.9;
      g.strokeStyle = tn.b;
      g.lineWidth = 2 + z.pulse * 4;
      g.stroke();
    }
  }
}

/** 장판 하나를 그린다. g 에는 카메라 변환이 걸려 있어야 한다 */
export function drawZone(g: G, z: Zone, time: number, reduceFlash: boolean): void {
  g.save();
  g.translate(z.x, z.y);
  if (z.angle !== 0) g.rotate(z.angle);
  if (z.age < z.delay) drawTelegraph(g, z, time);
  else drawActive(g, z, time, reduceFlash);
  g.restore();
}
