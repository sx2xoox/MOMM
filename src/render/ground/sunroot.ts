/**
 * 오경 — 부상. 해 뜨는 나무의 뿌리 밑. 그을린 흙에 금이 가 빛이 새고, 둘레를 굵은 뿌리가 감고 있다.
 * 여기서는 바닥의 빛도 닭의 편이다.
 *
 * 오경의 우두머리 넷은 이 바닥을 나눠 쓰되, 저마다 금의 꼴과 빛 · 가운데 위 밑동 · 벽에 얹힌 것이 다르다
 * (SunrootStyle, 우두머리별 차림은 arena5.ts). 차림이 없으면 아래의 기본 그림이다.
 */
import { Rng } from '@/core/rng';
import type { Arena } from '@/sim/types';
import type { Color } from '../look';
import { mix, P } from '../palette';
import {
  arenaRects,
  boundsOf,
  inkStroke,
  paintFibres,
  scatter,
  stampBoundaryInk,
  stampPatches,
  stampRect,
  stampWallShade,
  StampList,
  wander,
  type G2,
  type GroundPainter,
  type Rect,
  type StaticLight,
} from './common';

/** 금 하나의 색과 빛 */
export interface CrackLook {
  /** 바깥 먹 테두리 */
  ink: Color;
  /** 갈라진 벽면 */
  seam: Color;
  /** 틈 속의 빛. null 이면 빛이 없는 금 */
  glow: Color | null;
  /** 금을 따라 바닥에 놓는 빛. null 이면 없다 */
  light: Color | null;
  strength: number;
}

/** 바닥 색 (빛 아래에서의 색) */
export interface SunrootColors {
  char: Color;
  charDark: Color;
  ash: Color;
  pit: Color;
  ink: Color;
  bark: Color;
  barkLit: Color;
  barkDark: Color;
  seam: Color;
  glow: Color;
}

/** 차림이 바닥을 그릴 때 쓰는 도구와 목록 */
export interface SunrootKit {
  arena: Arena;
  rng: Rng;
  hw: number;
  hh: number;
  inner: Rect;
  outer: Rect;
  /** 싸움터 안(벽 그늘 아래) */
  floor: StampList;
  /** 벽(싸움터 밖) */
  wall: StampList;
  lights: StaticLight[];
  c: SunrootColors;
  /** 가운데 위 밑동의 x (밑동을 그리기 전에 정해진다) */
  cx: number;
  /** 갈라진 금. 가지를 친다(depth < 2). 싸움터 가장자리 30 안으로는 들어오지 않는다 */
  fissure(x: number, y: number, a: number, count: number, width: number, depth: number, look: CrackLook, turn?: number): void;
  /** 이미 정한 길을 따라 금 하나를 찍는다(가지 없음). 돌려주는 값 = 찍었는가 */
  crackAlong(pts: number[], width: number, look: CrackLook): boolean;
  /** 굵은 뿌리 한 가닥 */
  tube(g: G2, pts: number[], w: number, body: Color, seed: number): void;
  /** 가운데 위 밑동의 꼴(cx 를 가운데로, top 에서 base 까지). grow 만큼 부풀린다 */
  trunkShape(g: G2, cx: number, top: number, base: number, grow: number): void;
}

/** 우두머리 싸움터의 바닥. 고르지 않은 칸은 기본 그림이다 */
export interface SunrootStyle {
  /** 바닥의 금(기본: 아무 데로나 갈라져 누런 빛이 샌다) */
  cracks?(k: SunrootKit): void;
  /** 금 둘레의 불티(감색 점). 기본 있음 */
  embers?: boolean;
  /** 바닥에 더 깐다. 벽 그늘 아래에 든다 */
  floor?(k: SunrootKit): void;
  /** 뿌리 사이로 새는 빛의 바탕 색 (위 · 아래 · 서 · 동) */
  leak?: { top: Color; bottom: Color; west: Color; east: Color };
  /** 위 벽 뿌리 사이의 빛 (x 마다). null 이면 그 자리에 빛이 없다 */
  topLight?(x: number, k: SunrootKit): { color: Color; strength: number } | null;
  /** 가운데 위 밑동(기본: 갈라진 틈에서 새벽빛이 샌다) */
  crown?(k: SunrootKit, cx: number): void;
  /** 뿌리를 다 두른 뒤 벽 위에 더 얹는다 */
  wall?(k: SunrootKit): void;
}

/** 기본 금: 붉은 벽면에 누런 빛 */
export const SUNROOT_CRACK: CrackLook = { ink: '#100a0f', seam: '#a9542f', glow: P.dawn, light: '#ff9a52', strength: 0.26 };

export function sunrootWith(style: SunrootStyle = {}): GroundPainter {
  return (arena, ambient) => {
    const rng = new Rng((arena.seed ^ 0x5c0a7005) >>> 0);
    const { inner, outer } = arenaRects(arena);
    const hw = arena.w / 2;
    const hh = arena.h / 2;

    // 빛 아래에서의 색으로 적는다(밤의 어둠은 빛판이 곱한다). 그을린 땅: 붉은 기 도는 잿빛
    const char = mix('#6c575b', ambient.fog, 0.05);
    const c: SunrootColors = {
      char,
      charDark: mix(char, '#2b1f26', 0.24),
      ash: mix(char, '#b3a2a2', 0.3),
      pit: '#2b1f26',
      ink: '#100a0f',
      bark: '#715151',
      barkLit: '#9a7369',
      barkDark: '#463136',
      seam: SUNROOT_CRACK.seam,
      glow: P.dawn,
    };
    const { ink, bark, barkLit, barkDark, pit } = c;
    const outside = '#22151b';

    const floor = new StampList();
    const wall = new StampList();
    const lights: StaticLight[] = [];

    const crackAlong = (pts: number[], width: number, look: CrackLook): boolean => {
      // 싸움터 밖으로 나간 점은 버린다
      const kept: number[] = [];
      for (let i = 0; i < pts.length; i += 2) {
        if (Math.abs(pts[i]!) > hw - 30 || Math.abs(pts[i + 1]!) > hh - 30) break;
        kept.push(pts[i]!, pts[i + 1]!);
      }
      if (kept.length < 6) return false;
      const b = boundsOf(kept, width + 6);
      const glow = look.glow;
      floor.add(b.x0, b.y0, b.x1, b.y1, (g) => {
        inkStroke(g, kept, width + 5.5, look.ink, 0.9);
        inkStroke(g, kept, width + 2.2, look.seam, 0.92);
        if (glow) inkStroke(g, kept, width * 0.6, glow, 0.95);
      });
      if (look.light) {
        for (let i = 4; i < kept.length - 2; i += 6) {
          lights.push({ x: kept[i]!, y: kept[i + 1]!, r: 70, color: look.light, strength: look.strength, flicker: 0.12 });
        }
      }
      pts.length = 0;
      pts.push(...kept);
      return true;
    };

    const fissure = (x: number, y: number, a: number, count: number, width: number, depth: number, look: CrackLook, turn = 0.62): void => {
      const pts = wander(rng, x, y, a, 34, count, turn);
      if (!crackAlong(pts, width, look)) return;
      if (depth < 2) {
        for (let i = 4; i < pts.length - 4; i += 4) {
          if (rng.chance(0.42)) {
            const ba = Math.atan2(pts[i + 3]! - pts[i + 1]!, pts[i + 2]! - pts[i]!) + rng.sign() * rng.range(0.7, 1.2);
            fissure(pts[i]!, pts[i + 1]!, ba, 3 + rng.int(0, 3), width * 0.62, depth + 1, look, turn);
          }
        }
      }
    };

    /** 굵은 뿌리 한 가닥: 먹 테두리, 평평한 몸, 등줄기의 밝은 한 줄, 껍질 금 */
    const tube = (g: G2, pts: number[], w: number, body: string, seed: number): void => {
      g.lineCap = 'round';
      g.lineJoin = 'round';
      const path = (): void => {
        g.beginPath();
        g.moveTo(pts[0]!, pts[1]!);
        for (let i = 2; i < pts.length - 2; i += 2) {
          g.quadraticCurveTo(pts[i]!, pts[i + 1]!, (pts[i]! + pts[i + 2]!) / 2, (pts[i + 1]! + pts[i + 3]!) / 2);
        }
        g.lineTo(pts[pts.length - 2]!, pts[pts.length - 1]!);
      };
      path();
      g.strokeStyle = ink;
      g.lineWidth = w + 5;
      g.stroke();
      g.strokeStyle = body;
      g.lineWidth = w;
      g.stroke();
      // 등줄기
      g.save();
      g.translate(-w * 0.08, -w * 0.26);
      path();
      g.strokeStyle = barkLit;
      g.lineWidth = Math.max(1.6, w * 0.09);
      g.setLineDash([w * 0.9, w * 0.35, w * 0.3, w * 0.5]);
      g.stroke();
      g.setLineDash([]);
      g.restore();
      // 그림자 면
      g.save();
      g.translate(w * 0.06, w * 0.3);
      path();
      g.strokeStyle = barkDark;
      g.lineWidth = w * 0.3;
      g.globalAlpha = 0.8;
      g.stroke();
      g.restore();
      // 껍질 금
      const r = new Rng(seed);
      g.strokeStyle = ink;
      g.lineWidth = 1.2;
      g.beginPath();
      for (let i = 2; i < pts.length - 2; i += 2) {
        if (r.chance(0.6)) {
          const x = pts[i]! + r.range(-6, 6);
          const y = pts[i + 1]! + r.range(-w * 0.2, w * 0.1);
          const a = Math.atan2(pts[i + 3]! - pts[i - 1]!, pts[i + 2]! - pts[i - 2]!);
          g.moveTo(x, y);
          g.lineTo(x + Math.cos(a) * w * 0.4, y + Math.sin(a) * w * 0.4 + r.range(-2, 2));
        }
      }
      g.stroke();
    };

    const trunkShape = (g: G2, cx: number, top: number, base: number, grow: number): void => {
      g.beginPath();
      g.moveTo(cx - 186 - grow, base + grow * 0.4);
      g.quadraticCurveTo(cx - 104 - grow, base - 34, cx - 86 - grow, top);
      g.lineTo(cx + 86 + grow, top);
      g.quadraticCurveTo(cx + 104 + grow, base - 34, cx + 186 + grow, base + grow * 0.4);
      g.closePath();
      g.fill();
    };

    const k: SunrootKit = { arena, rng, hw, hh, inner, outer, floor, wall, lights, c, cx: 0, fissure, crackAlong, tube, trunkShape };

    // ── 바닥 ──
    stampRect(floor, inner, char);
    stampPatches(floor, rng, inner, 400, 0.6, 130, 250, c.charDark);
    stampPatches(floor, rng, inner, 300, 0.45, 40, 110, c.ash, 0.7);
    stampPatches(floor, rng, inner, 240, 0.35, 12, 30, pit, 0.6);

    // 재 티끌과 숯 조각
    scatter(rng, inner, 58, 0.5, (x, y) => {
      const n = 1 + rng.int(0, 3);
      const bits: number[] = [];
      for (let i = 0; i < n; i++) bits.push(x + rng.range(-10, 10), y + rng.range(-8, 8), rng.range(1.2, 3), rng.angle());
      const col = rng.chance(0.5) ? pit : '#968189';
      floor.at(x, y, 16, (g) => {
        g.fillStyle = col;
        g.beginPath();
        for (let i = 0; i < bits.length; i += 4) {
          const bx = bits[i]!;
          const by = bits[i + 1]!;
          const s = bits[i + 2]!;
          const a = bits[i + 3]!;
          g.moveTo(bx + Math.cos(a) * s, by + Math.sin(a) * s * 0.7);
          g.lineTo(bx + Math.cos(a + 1.7) * s, by + Math.sin(a + 1.7) * s * 0.7);
          g.lineTo(bx + Math.cos(a + 3.4) * s, by + Math.sin(a + 3.4) * s * 0.7);
          g.lineTo(bx + Math.cos(a + 4.8) * s * 0.8, by + Math.sin(a + 4.8) * s * 0.6);
          g.closePath();
        }
        g.fill();
      });
    });

    // 바닥을 기는 잔뿌리: 벽에서 뻗어 들어온다
    const creep = (x: number, y: number, a: number): void => {
      const pts = wander(rng, x, y, a, 30, 5 + rng.int(0, 7), 0.5);
      const w = rng.range(9, 16);
      const b = boundsOf(pts, w + 4);
      floor.add(b.x0, b.y0, b.x1, b.y1, (g) => {
        const ext = [pts[0]! * 2 - pts[2]!, pts[1]! * 2 - pts[3]!, ...pts];
        inkStroke(g, ext, w + 3.4, ink, 1);
        inkStroke(g, ext, w, barkDark, 1);
        inkStroke(g, ext.map((v, i) => (i % 2 ? v - w * 0.2 : v - 1)), w * 0.24, bark, 1);
      });
    };
    for (let x = -hw + 60; x < hw - 40; x += rng.range(140, 300)) {
      creep(x, -hh - 8, Math.PI / 2 + rng.range(-0.6, 0.6));
      if (rng.chance(0.7)) creep(x + rng.range(-50, 50), hh + 8, -Math.PI / 2 + rng.range(-0.6, 0.6));
    }
    for (let y = -hh + 60; y < hh - 40; y += rng.range(140, 300)) {
      creep(-hw - 8, y, rng.range(-0.6, 0.6));
      if (rng.chance(0.7)) creep(hw + 8, y + rng.range(-50, 50), Math.PI + rng.range(-0.6, 0.6));
    }

    // 금: 갈라진 틈으로 누런 빛이 샌다
    if (style.cracks) style.cracks(k);
    else {
      const n = Math.max(3, Math.round((arena.w * arena.h) / 620000));
      for (let i = 0; i < n; i++) {
        fissure(rng.range(-hw * 0.8, hw * 0.8), rng.range(-hh * 0.8, hh * 0.8), rng.angle(), 7 + rng.int(0, 7), 2.2, 0, SUNROOT_CRACK);
      }
    }

    // 불티: 아주 작은 감색 점
    if (style.embers !== false) {
      scatter(rng, inner, 130, 0.4, (x, y) => {
        const s = rng.range(0.9, 1.7);
        floor.at(x, y, 4, (g) => {
          g.fillStyle = ink;
          g.fillRect(x - s - 0.6, y - s - 0.6, s * 2 + 1.2, s * 2 + 1.2);
          g.fillStyle = P.persimmon;
          g.fillRect(x - s, y - s, s * 2, s * 2);
        });
      });
    }

    style.floor?.(k);

    stampWallShade(floor, arena, '#080407', arena.seed);

    // ── 바깥: 뿌리 ──
    stampRect(wall, { x0: outer.x0, y0: outer.y0, x1: outer.x1, y1: inner.y0 }, outside);
    stampRect(wall, { x0: outer.x0, y0: inner.y1, x1: outer.x1, y1: outer.y1 }, outside);
    stampRect(wall, { x0: outer.x0, y0: inner.y0, x1: inner.x0, y1: inner.y1 }, outside);
    stampRect(wall, { x0: inner.x1, y0: inner.y0, x1: outer.x1, y1: inner.y1 }, outside);

    /** 한 변을 따라 넘실대는 뿌리 */
    const runH = (y: number, w: number, amp: number, body: string): void => {
      const CH = 420;
      let py = y;
      let phase = rng.angle();
      for (let x0 = -hw - 60; x0 < hw + 60; x0 += CH) {
        const pts: number[] = [];
        for (let x = x0 - 30; x <= x0 + CH + 30; x += 42) {
          phase += 0.55 + rng.range(-0.2, 0.2);
          py = y + Math.sin(phase) * amp;
          pts.push(x, py);
        }
        const s = rng.u32();
        const b = boundsOf(pts, w);
        wall.add(b.x0, b.y0, b.x1, b.y1, (g) => tube(g, pts, w, body, s));
      }
    };
    const runV = (x: number, w: number, amp: number, body: string): void => {
      const CH = 420;
      let phase = rng.angle();
      for (let y0 = -hh - 60; y0 < hh + 60; y0 += CH) {
        const pts: number[] = [];
        for (let y = y0 - 30; y <= y0 + CH + 30; y += 42) {
          phase += 0.55 + rng.range(-0.2, 0.2);
          pts.push(x + Math.sin(phase) * amp, y);
        }
        const s = rng.u32();
        const b = boundsOf(pts, w);
        wall.add(b.x0, b.y0, b.x1, b.y1, (g) => tube(g, pts, w, body, s));
      }
    };

    // 뿌리 사이로 새는 빛: 틈의 바탕
    const leak = style.leak ?? { top: '#964e30', bottom: '#83452c', west: '#83452c', east: '#83452c' };
    stampRect(wall, { x0: -hw - 70, y0: -hh - 120, x1: hw + 70, y1: -hh }, leak.top);
    stampRect(wall, { x0: -hw - 70, y0: hh, x1: hw + 70, y1: hh + 70 }, leak.bottom);
    stampRect(wall, { x0: -hw - 70, y0: -hh, x1: -hw, y1: hh }, leak.west);
    stampRect(wall, { x0: hw, y0: -hh, x1: hw + 70, y1: hh }, leak.east);
    for (let x = -hw + 40; x < hw; x += rng.range(240, 380)) {
      const tl = style.topLight ? style.topLight(x, k) : { color: '#ff9a4a', strength: 0.3 };
      if (tl) lights.push({ x, y: -hh - 30, r: 170, color: tl.color, strength: tl.strength, flicker: 0.1 });
    }

    // 위: 세 겹. 먼 것부터
    runH(-hh - 132, 78, 12, barkDark);
    runH(-hh - 78, 62, 15, bark);
    runH(-hh - 26, 46, 9, '#835e59');
    // 가운데 위의 밑동: 뿌리들 앞으로 나앉아 있다
    {
      const cx = rng.range(-hw * 0.3, hw * 0.3);
      k.cx = cx;
      if (style.crown) style.crown(k, cx);
      else defaultCrown(k, cx);
    }

    // 옆과 아래
    for (const sx of [-1, 1]) {
      runV(sx * (hw + 84), 70, 12, barkDark);
      runV(sx * (hw + 30), 50, 9, bark);
    }
    runH(hh + 78, 70, 10, barkDark);
    runH(hh + 30, 50, 8, bark);

    style.wall?.(k);

    stampBoundaryInk(wall, arena, ink, arena.seed, 4.5);

    return {
      outer: '#0e080a',
      lights,
      mist: 0.35,
      paint(g, rect) {
        g.save();
        g.beginPath();
        g.rect(inner.x0, inner.y0, arena.w, arena.h);
        g.clip();
        floor.paint(g, rect);
        g.restore();
        wall.paint(g, rect);
        paintFibres(g, rect, arena.seed, '#f8e3ca', '#070304');
      },
    };
  };
}

/** 위 벽 가운데의 밑동 꼭대기와 밑 (밑동을 바꿔 그리는 차림도 같은 자리를 쓴다) */
export const TRUNK = Object.freeze({ top: -150, base: -3 });

/** 기본 밑동: 갈라진 틈에서 새벽빛이 샌다 */
export function defaultCrown(k: SunrootKit, cx: number): void {
  const { c, hh, wall, lights } = k;
  const top = -hh + TRUNK.top;
  const base = -hh + TRUNK.base;
  lights.push({ x: cx, y: -hh - 24, r: 330, color: '#ffb866', strength: 0.62, flicker: 0.08 });
  wall.add(cx - 200, top, cx + 200, base + 6, (g) => {
    trunkBody(k, g, cx, top, base);
    // 틈
    const split = [cx - 6, top, cx - 15, base - 112, cx + 5, base - 78, cx - 9, base - 44, cx + 3, base - 6];
    inkStroke(g, split, 27, c.ink, 0.25);
    inkStroke(g, split, 19, c.seam, 0.35);
    inkStroke(g, split, 8, c.glow, 0.55);
  });
}

/** 밑동의 몸: 먹 테두리, 껍질, 그늘진 오른쪽, 껍질 결 */
export function trunkBody(k: SunrootKit, g: G2, cx: number, top: number, base: number, body: Color = k.c.bark, shade: Color = k.c.barkDark): void {
  const { c } = k;
  g.fillStyle = c.ink;
  k.trunkShape(g, cx, top, base, 4);
  g.fillStyle = body;
  k.trunkShape(g, cx, top, base, 0);
  // 그늘진 오른쪽
  g.fillStyle = shade;
  g.beginPath();
  g.moveTo(cx + 34, top);
  g.quadraticCurveTo(cx + 50, base - 60, cx + 78, base);
  g.lineTo(cx + 186, base);
  g.quadraticCurveTo(cx + 104, base - 34, cx + 86, top);
  g.closePath();
  g.fill();
  // 껍질 결
  g.strokeStyle = c.ink;
  g.lineWidth = 1.7;
  g.lineCap = 'round';
  g.beginPath();
  for (const kx of [-62, -40, 36, 58]) {
    g.moveTo(cx + kx, top + 8);
    g.quadraticCurveTo(cx + kx * 1.08, base - 70, cx + kx * 1.9, base - 8);
  }
  g.stroke();
}

export const paintSunroot: GroundPainter = sunrootWith();
