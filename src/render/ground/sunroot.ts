/**
 * 오경 — 부상. 해 뜨는 나무의 뿌리 밑. 그을린 흙에 금이 가 빛이 새고, 둘레를 굵은 뿌리가 감고 있다.
 * 여기서는 바닥의 빛도 닭의 편이다.
 */
import { Rng } from '@/core/rng';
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
  type StaticLight,
} from './common';

export const paintSunroot: GroundPainter = (arena, ambient) => {
  const rng = new Rng((arena.seed ^ 0x5c0a7005) >>> 0);
  const { inner, outer } = arenaRects(arena);
  const hw = arena.w / 2;
  const hh = arena.h / 2;

  // 빛 아래에서의 색으로 적는다(밤의 어둠은 빛판이 곱한다). 그을린 땅: 붉은 기 도는 잿빛
  const char = mix('#6c575b', ambient.fog, 0.05);
  const charDark = mix(char, '#2b1f26', 0.24);
  const ash = mix(char, '#b3a2a2', 0.3);
  const pit = '#2b1f26';
  const ink = '#100a0f';
  const bark = '#715151';
  const barkLit = '#9a7369';
  const barkDark = '#463136';
  const seam = '#a9542f';
  const glow = P.dawn;
  const outside = '#22151b';

  const floor = new StampList();
  const wall = new StampList();
  const lights: StaticLight[] = [];

  // ── 바닥 ──
  stampRect(floor, inner, char);
  stampPatches(floor, rng, inner, 400, 0.6, 130, 250, charDark);
  stampPatches(floor, rng, inner, 300, 0.45, 40, 110, ash, 0.7);
  stampPatches(floor, rng, inner, 240, 0.35, 12, 30, pit, 0.6);

  // 재 티끌과 숯 조각
  scatter(rng, inner, 58, 0.5, (x, y) => {
    const n = 1 + rng.int(0, 3);
    const bits: number[] = [];
    for (let i = 0; i < n; i++) bits.push(x + rng.range(-10, 10), y + rng.range(-8, 8), rng.range(1.2, 3), rng.angle());
    const c = rng.chance(0.5) ? pit : '#968189';
    floor.at(x, y, 16, (g) => {
      g.fillStyle = c;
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
  const fissure = (x: number, y: number, a: number, count: number, width: number, depth: number): void => {
    const pts = wander(rng, x, y, a, 34, count, 0.62);
    // 싸움터 밖으로 나간 점은 버린다
    const kept: number[] = [];
    for (let i = 0; i < pts.length; i += 2) {
      if (Math.abs(pts[i]!) > hw - 30 || Math.abs(pts[i + 1]!) > hh - 30) break;
      kept.push(pts[i]!, pts[i + 1]!);
    }
    if (kept.length < 6) return;
    const b = boundsOf(kept, width + 6);
    floor.add(b.x0, b.y0, b.x1, b.y1, (g) => {
      inkStroke(g, kept, width + 5.5, ink, 0.9);
      inkStroke(g, kept, width + 2.2, seam, 0.92);
      inkStroke(g, kept, width * 0.6, glow, 0.95);
    });
    for (let i = 4; i < kept.length - 2; i += 6) {
      lights.push({ x: kept[i]!, y: kept[i + 1]!, r: 70, color: '#ff9a52', strength: 0.26, flicker: 0.12 });
    }
    if (depth < 2) {
      for (let i = 4; i < kept.length - 4; i += 4) {
        if (rng.chance(0.42)) {
          const ba = Math.atan2(kept[i + 3]! - kept[i + 1]!, kept[i + 2]! - kept[i]!) + rng.sign() * rng.range(0.7, 1.2);
          fissure(kept[i]!, kept[i + 1]!, ba, 3 + rng.int(0, 3), width * 0.62, depth + 1);
        }
      }
    }
  };
  {
    const n = Math.max(3, Math.round((arena.w * arena.h) / 620000));
    for (let i = 0; i < n; i++) {
      fissure(rng.range(-hw * 0.8, hw * 0.8), rng.range(-hh * 0.8, hh * 0.8), rng.angle(), 7 + rng.int(0, 7), 2.2, 0);
    }
  }

  // 불티: 아주 작은 감색 점
  scatter(rng, inner, 130, 0.4, (x, y) => {
    const s = rng.range(0.9, 1.7);
    floor.at(x, y, 4, (g) => {
      g.fillStyle = ink;
      g.fillRect(x - s - 0.6, y - s - 0.6, s * 2 + 1.2, s * 2 + 1.2);
      g.fillStyle = P.persimmon;
      g.fillRect(x - s, y - s, s * 2, s * 2);
    });
  });

  stampWallShade(floor, arena, '#080407', arena.seed);

  // ── 바깥: 뿌리 ──
  stampRect(wall, { x0: outer.x0, y0: outer.y0, x1: outer.x1, y1: inner.y0 }, outside);
  stampRect(wall, { x0: outer.x0, y0: inner.y1, x1: outer.x1, y1: outer.y1 }, outside);
  stampRect(wall, { x0: outer.x0, y0: inner.y0, x1: inner.x0, y1: inner.y1 }, outside);
  stampRect(wall, { x0: inner.x1, y0: inner.y0, x1: outer.x1, y1: inner.y1 }, outside);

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
  stampRect(wall, { x0: -hw - 70, y0: -hh - 120, x1: hw + 70, y1: -hh }, '#964e30');
  stampRect(wall, { x0: -hw - 70, y0: hh, x1: hw + 70, y1: hh + 70 }, '#83452c');
  stampRect(wall, { x0: -hw - 70, y0: -hh, x1: -hw, y1: hh }, '#83452c');
  stampRect(wall, { x0: hw, y0: -hh, x1: hw + 70, y1: hh }, '#83452c');
  for (let x = -hw + 40; x < hw; x += rng.range(240, 380)) {
    lights.push({ x, y: -hh - 30, r: 170, color: '#ff9a4a', strength: 0.3, flicker: 0.1 });
  }

  // 위: 세 겹. 먼 것부터
  runH(-hh - 132, 78, 12, barkDark);
  runH(-hh - 78, 62, 15, bark);
  runH(-hh - 26, 46, 9, '#835e59');
  // 가운데 위의 밑동: 뿌리들 앞으로 나앉아 있고, 갈라진 틈에서 빛이 샌다
  {
    const cx = rng.range(-hw * 0.3, hw * 0.3);
    const top = -hh - 150;
    const base = -hh - 3;
    lights.push({ x: cx, y: -hh - 24, r: 330, color: '#ffb866', strength: 0.62, flicker: 0.08 });
    const shape = (g: Parameters<Parameters<StampList['add']>[4]>[0], grow: number): void => {
      g.beginPath();
      g.moveTo(cx - 186 - grow, base + grow * 0.4);
      g.quadraticCurveTo(cx - 104 - grow, base - 34, cx - 86 - grow, top);
      g.lineTo(cx + 86 + grow, top);
      g.quadraticCurveTo(cx + 104 + grow, base - 34, cx + 186 + grow, base + grow * 0.4);
      g.closePath();
      g.fill();
    };
    wall.add(cx - 200, top, cx + 200, base + 6, (g) => {
      g.fillStyle = ink;
      shape(g, 4);
      g.fillStyle = bark;
      shape(g, 0);
      // 그늘진 오른쪽
      g.fillStyle = barkDark;
      g.beginPath();
      g.moveTo(cx + 34, top);
      g.quadraticCurveTo(cx + 50, base - 60, cx + 78, base);
      g.lineTo(cx + 186, base);
      g.quadraticCurveTo(cx + 104, base - 34, cx + 86, top);
      g.closePath();
      g.fill();
      // 껍질 결
      g.strokeStyle = ink;
      g.lineWidth = 1.7;
      g.lineCap = 'round';
      g.beginPath();
      for (const k of [-62, -40, 36, 58]) {
        g.moveTo(cx + k, top + 8);
        g.quadraticCurveTo(cx + k * 1.08, base - 70, cx + k * 1.9, base - 8);
      }
      g.stroke();
      // 틈
      const split = [cx - 6, top, cx - 15, base - 112, cx + 5, base - 78, cx - 9, base - 44, cx + 3, base - 6];
      inkStroke(g, split, 27, ink, 0.25);
      inkStroke(g, split, 19, seam, 0.35);
      inkStroke(g, split, 8, glow, 0.55);
    });
  }

  // 옆과 아래
  for (const sx of [-1, 1]) {
    runV(sx * (hw + 84), 70, 12, barkDark);
    runV(sx * (hw + 30), 50, 9, bark);
  }
  runH(hh + 78, 70, 10, barkDark);
  runH(hh + 30, 50, 8, bark);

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
