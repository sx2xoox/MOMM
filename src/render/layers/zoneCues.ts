/**
 * 화면 밖에서 시작하는 전조의 가장자리 표시.
 *
 * 닭의 장판이 화면 밖(또는 HUD 밑)에서 차오르기 시작하는데 꼴이 화면 안으로 들어오면, 화면 밖 화살표가 도는 테두리
 * (HUD 의 lay.arrows)에 작은 쐐기 하나를 띄운다. 쐐기는 HUD 의 화면 밖 화살표와 같은 먹 테두리 세모로 전조가 시작하는
 * 쪽을 가리키고, 뒤에 붙은 동그라미가 전조가 찬 만큼 시곗바늘 방향으로 찬다. 화면에 들어오지 않을 장판에는 띄우지 않는다.
 * 장판의 꼴은 움직이지 않으므로 "화면에 들어온다" = 지금 그 꼴이 화면 안쪽 테두리에 걸친다.
 */
import { clamp01, TAU } from '@/core/math';
import type { WorldView, Zone } from '@/sim/types';
import type { Camera } from '../camera';
import { LAYER, type RenderLayer } from '../fx/api';
import { layoutHud, type HudLayout } from '../hud/layout';
import { P } from '../palette';
import { longRect, zoneContains, zoneOutline } from './zoneShapes';
import { isRelayTell } from './zones';

/** 월드의 축 맞춘 네모 */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 표시가 가리킬 자리: 전조가 시작하는 곳(월드) 가운데 box 의 가운데에 가장 가까운 점과 전조가 찬 정도 */
export interface CueSpot {
  x: number;
  y: number;
  p: number;
}

const ring: number[] = [];

const inside = (b: Box, x: number, y: number): boolean => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;

/** 선분이 네모를 지나는가 (Liang–Barsky) */
function segmentHits(b: Box, ax: number, ay: number, bx: number, by: number): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  const p = [-dx, dx, -dy, dy];
  const q = [ax - b.x0, b.x1 - ax, ay - b.y0, b.y1 - ay];
  for (let i = 0; i < 4; i++) {
    const pi = p[i]!;
    const qi = q[i]!;
    if (Math.abs(pi) < 1e-12) {
      if (qi < 0) return false;
      continue;
    }
    const r = qi / pi;
    if (pi < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
  }
  return true;
}

/** 꼴이 네모에 걸치는가: 네모의 모서리가 꼴 안이거나, 꼴의 테두리가 네모 안을 지난다 */
function shapeHits(z: Zone, b: Box): boolean {
  const c = Math.cos(z.angle);
  const s = Math.sin(z.angle);
  for (let i = 0; i < 4; i++) {
    const dx = (i & 1 ? b.x1 : b.x0) - z.x;
    const dy = (i & 2 ? b.y1 : b.y0) - z.y;
    if (zoneContains(z.shape, dx * c + dy * s, -dx * s + dy * c)) return true;
  }
  const loops = zoneOutline(z.shape, 28, ring);
  let n = 0;
  for (const l of loops) n += l;
  for (let i = 0; i < n; i++) {
    const lx = ring[i * 4]!;
    const ly = ring[i * 4 + 1]!;
    if (inside(b, z.x + lx * c - ly * s, z.y + lx * s + ly * c)) return true;
  }
  return false;
}

/**
 * 이 장판에 가장자리 표시가 필요한가. 닭의 장판이 전조 중이고, 전조가 시작하는 자리가 box 밖이며, 꼴은 box 에 걸칠 때.
 * 전조가 시작하는 자리는 차오르는 면이 처음 돋는 곳이다(traceZone 의 k):
 * 원 · 네모 · 부채꼴은 원점, 선은 시작점, 긴 띠는 긴 축의 가운데 줄, 고리는 띠 가운데의 원.
 * 필요하면 out 에 그 자리(가운데에서 가장 가까운 점, 월드)와 전조가 찬 정도를 담는다.
 */
export function zoneCueFor(z: Zone, box: Box, out: CueSpot): boolean {
  if (z.dead || z.team !== 1 || z.age >= z.delay) return false;
  const mx = (box.x0 + box.x1) / 2;
  const my = (box.y0 + box.y1) / 2;
  const shape = z.shape;
  let ox = z.x;
  let oy = z.y;
  if (longRect(shape) && shape.kind === 'rect') {
    // 긴 띠: 가운데 줄 전체에서 한꺼번에 차오른다
    const half = Math.max(shape.w, shape.h) / 2;
    const a = z.angle + (shape.h > shape.w ? Math.PI / 2 : 0);
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    if (segmentHits(box, z.x - ux * half, z.y - uy * half, z.x + ux * half, z.y + uy * half)) return false;
    const t = Math.max(-half, Math.min(half, (mx - z.x) * ux + (my - z.y) * uy));
    ox = z.x + ux * t;
    oy = z.y + uy * t;
  } else if (shape.kind === 'ring') {
    const mid = shape.r - shape.width / 2;
    const nx = Math.max(box.x0, Math.min(box.x1, z.x));
    const ny = Math.max(box.y0, Math.min(box.y1, z.y));
    const near = Math.hypot(nx - z.x, ny - z.y);
    const far = Math.max(Math.hypot(box.x0 - z.x, box.y0 - z.y), Math.hypot(box.x1 - z.x, box.y0 - z.y), Math.hypot(box.x0 - z.x, box.y1 - z.y), Math.hypot(box.x1 - z.x, box.y1 - z.y));
    if (near <= mid && mid <= far) return false;
    const d = Math.hypot(mx - z.x, my - z.y) || 1;
    ox = z.x + ((mx - z.x) / d) * mid;
    oy = z.y + ((my - z.y) / d) * mid;
  } else if (inside(box, z.x, z.y)) {
    return false;
  }
  if (!shapeHits(z, box)) return false;
  out.x = ox;
  out.y = oy;
  out.p = clamp01(z.age / Math.max(0.001, z.delay));
  return true;
}

interface Cue {
  x: number;
  y: number;
  dx: number;
  dy: number;
  p: number;
  a: number;
}

/** 한 번에 띄우는 표시의 수 */
const MAX_CUES = 8;
/** 이보다 가까운 표시는 하나로 합친다(더 급한 쪽을 남긴다). CSS 픽셀 */
const MERGE = 28;

export interface ZoneCueOptions {
  /** 번쩍임 줄이기: 다 찰 무렵의 깜빡임을 멈춘다 */
  reduceFlash: () => boolean;
  /** 글씨 · HUD 배율 (HUD 의 테두리 자리와 맞춘다). 생략하면 1 */
  uiScale?: () => number;
}

/**
 * 가장자리 표시 층. 밤의 어둠과 번쩍임 위, HUD 아래에 끼운다(renderer 가 addLayer 로 넣는다).
 */
export function createZoneCueLayer(opts: ZoneCueOptions): RenderLayer {
  let clock = 0;
  let lay: HudLayout | null = null;
  let key = '';
  const box: Box = { x0: 0, y0: 0, x1: 0, y1: 0 };
  const spot: CueSpot = { x: 0, y: 0, p: 0 };
  const pt = { x: 0, y: 0 };
  const cues: Cue[] = [];
  for (let i = 0; i < MAX_CUES; i++) cues.push({ x: 0, y: 0, dx: 0, dy: 0, p: 0, a: 0 });

  function draw(g: CanvasRenderingContext2D, world: WorldView, cam: Camera, _alpha: number, dt: number): void {
    clock += dt;
    const zs = world.zones;
    let any = false;
    for (let i = 0; i < zs.length && !any; i++) {
      const z = zs[i]!;
      any = !z.dead && z.team === 1 && z.age < z.delay;
    }
    if (!any) return;

    const boss = world.combat.objective === 'boss';
    const tall = world.combat.objective === 'silence';
    const scale = opts.uiScale?.() ?? 1;
    const k = `${cam.screenW}|${cam.screenH}|${boss ? 1 : 0}|${tall ? 1 : 0}|${scale}`;
    if (k !== key || lay === null) {
      key = k;
      lay = layoutHud(cam.screenW, cam.screenH, { uiScale: scale, boss, tall });
    }
    const A = lay.arrows;
    cam.screenToWorld(A.x, A.y, pt);
    box.x0 = pt.x;
    box.y0 = pt.y;
    cam.screenToWorld(A.x + A.w, A.y + A.h, pt);
    box.x1 = pt.x;
    box.y1 = pt.y;

    const ox = A.x + A.w / 2;
    const oy = A.y + A.h / 2;
    const hw = A.w / 2;
    const hh = A.h / 2;
    let n = 0;
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i]!;
      if (z.dead || z.team !== 1 || z.age >= z.delay || isRelayTell(z)) continue;
      if (!zoneCueFor(z, box, spot)) continue;
      cam.worldToScreen(spot.x, spot.y, pt);
      let dx = pt.x - ox;
      let dy = pt.y - oy;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      const t = Math.min(hw / Math.max(1e-4, Math.abs(dx)), hh / Math.max(1e-4, Math.abs(dy)));
      const x = ox + dx * t;
      const y = oy + dy * t;
      // 막 깔린 것은 잠깐 사이에 떠오른다(번쩍 튀지 않게)
      const a = clamp01(z.age / 0.12);
      let merged = false;
      for (let j = 0; j < n; j++) {
        const c = cues[j]!;
        if (Math.abs(c.x - x) < MERGE && Math.abs(c.y - y) < MERGE) {
          if (spot.p > c.p) {
            c.x = x;
            c.y = y;
            c.dx = dx;
            c.dy = dy;
            c.p = spot.p;
          }
          c.a = Math.max(c.a, a);
          merged = true;
          break;
        }
      }
      if (merged || n >= MAX_CUES) continue;
      const c = cues[n++]!;
      c.x = x;
      c.y = y;
      c.dx = dx;
      c.dy = dy;
      c.p = spot.p;
      c.a = a;
    }
    if (n === 0) return;

    const u = lay.u;
    const reduce = opts.reduceFlash();
    for (let i = 0; i < n; i++) drawCue(g, cues[i]!, u, clock, reduce);
    g.globalAlpha = 1;
  }

  return { order: LAYER.WASH + 50, space: 'screen', draw };
}

/** 쐐기 하나: HUD 의 화면 밖 화살표처럼 먹 테두리 세모 + 뒤에 붙은 전조 동그라미 */
function drawCue(g: CanvasRenderingContext2D, c: Cue, u: number, clock: number, reduce: boolean): void {
  const s = 10 * u;
  const { x, y, dx, dy } = c;
  const px = -dy;
  const py = dx;
  const hot = c.p > 0.82;
  const blink = hot && !reduce && Math.sin(clock * 14) > 0;
  const color = hot ? (reduce || blink ? P.dawnHot : P.dawn) : P.vermilion;
  g.globalAlpha = c.a;
  const tipX = x + dx * s * 1.15;
  const tipY = y + dy * s * 1.15;
  for (let k = 0; k < 2; k++) {
    const grow = k === 0 ? Math.max(2, 2.2 * u) : 0;
    g.fillStyle = k === 0 ? P.black : color;
    g.beginPath();
    g.moveTo(tipX + dx * grow * 1.6, tipY + dy * grow * 1.6);
    g.lineTo(x - dx * (s * 0.5 + grow) + px * (s * 0.85 + grow), y - dy * (s * 0.5 + grow) + py * (s * 0.85 + grow));
    g.lineTo(x - dx * (s * 0.12 + grow * 0.4), y - dy * (s * 0.12 + grow * 0.4));
    g.lineTo(x - dx * (s * 0.5 + grow) - px * (s * 0.85 + grow), y - dy * (s * 0.5 + grow) - py * (s * 0.85 + grow));
    g.closePath();
    g.fill();
  }
  // 전조 동그라미: 위에서부터 시곗바늘 방향으로 찬다
  const bx = x - dx * s * 1.8;
  const by = y - dy * s * 1.8;
  const r = s * 0.62;
  g.fillStyle = P.black;
  g.beginPath();
  g.arc(bx, by, r + Math.max(1.5, 1.8 * u), 0, TAU);
  g.fill();
  g.fillStyle = P.inkSoft;
  g.beginPath();
  g.arc(bx, by, r, 0, TAU);
  g.fill();
  if (c.p > 0.01) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(bx, by);
    g.arc(bx, by, r, -Math.PI / 2, -Math.PI / 2 + TAU * c.p);
    g.closePath();
    g.fill();
  }
}
