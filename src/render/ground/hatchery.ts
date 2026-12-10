/**
 * 삼경 — 알무덤. 굴 바닥에 물결 같은 석회 자국, 흩어진 알껍데기, 빈 둥지. 벽 밑에는 깨지 않은 알이 쌓여 있다.
 */
import { TAU } from '@/core/math';
import { Rng } from '@/core/rng';
import { mix } from '../palette';
import {
  arenaRects,
  boundsOf,
  cutBlob,
  inkStroke,
  paintFibres,
  scatter,
  stampBoundaryInk,
  stampPatches,
  stampRect,
  stampWallShade,
  StampList,
  traceCut,
  type G2,
  type GroundPainter,
} from './common';

export const paintHatchery: GroundPainter = (arena, ambient) => {
  const rng = new Rng((arena.seed ^ 0x4a7c3003) >>> 0);
  const { inner, outer } = arenaRects(arena);
  const hw = arena.w / 2;
  const hh = arena.h / 2;

  // 빛 아래에서의 색으로 적는다(밤의 어둠은 빛판이 곱한다). 굴 바닥: 청록 기 도는 잿빛
  const rock = mix('#637477', ambient.fog, 0.06);
  const rockDark = mix(rock, '#2b383c', 0.22);
  const rockLit = mix(rock, '#a9bdb9', 0.24);
  const pit = '#2b383c';
  const ink = '#0b1014';
  const shell = '#dcd4ba';
  const shellShade = '#c4bea4';
  const straw = '#a79570';
  const outside = '#101619';
  const wallRock = ['#4b5a61', '#5d6f74', '#3d4a51'];

  const floor = new StampList();
  const wall = new StampList();

  // ── 바닥 ──
  stampRect(floor, inner, rock);
  stampPatches(floor, rng, inner, 400, 0.6, 130, 250, rockDark);
  stampPatches(floor, rng, inner, 320, 0.4, 50, 110, rockLit, 0.7);
  stampPatches(floor, rng, inner, 240, 0.35, 12, 30, pit, 0.6);

  // 석회 물결: 같은 중심을 도는 고르지 않은 고리 몇 겹
  scatter(rng, inner, 380, 0.7, (x, y) => {
    const rings: number[][] = [];
    const n = 2 + rng.int(0, 2);
    const r0 = rng.range(34, 60);
    const base = cutBlob(rng, 0, 0, 1, rng.range(0.55, 0.8), 0.2, 9);
    for (let i = 0; i < n; i++) {
      const k = r0 * (1 + i * 0.62);
      rings.push(base.map((v, j) => (j % 2 ? y + v * k + rng.range(-3, 3) : x + v * k + rng.range(-3, 3))));
    }
    const R = r0 * (1 + n * 0.62) * 1.2;
    floor.at(x, y, R, (g) => {
      g.strokeStyle = rockLit;
      g.lineWidth = 1.7;
      g.globalAlpha = 0.7;
      g.setLineDash([26, 7, 9, 12]);
      for (const ring of rings) {
        g.beginPath();
        traceCut(g, ring);
        g.stroke();
      }
      g.setLineDash([]);
      g.globalAlpha = 1;
    });
  });

  // 발톱 자국: 나란한 세 줄
  scatter(rng, inner, 310, 0.6, (x, y) => {
    const a = rng.angle();
    const len = rng.range(16, 28);
    floor.at(x, y, 34, (g) => {
      for (let i = -1; i <= 1; i++) {
        const ox = x - Math.sin(a) * i * 5;
        const oy = y + Math.cos(a) * i * 4.2;
        inkStroke(g, [ox, oy, ox + Math.cos(a) * len * (1 - Math.abs(i) * 0.15), oy + Math.sin(a) * len * 0.8], 2.6, pit, 0.95);
      }
    });
  });

  const shards = (g: G2, r: Rng, x: number, y: number, size: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const t = r.angle();
      const d = size * r.range(0, 1);
      const s = size * r.range(0.16, 0.34);
      const px = x + Math.cos(t) * d;
      const py = y + Math.sin(t) * d * 0.7;
      const rot = r.angle();
      const k = 3 + r.int(0, 1);
      const pts: number[] = [];
      for (let j = 0; j < k; j++) {
        const u = rot + (j / k) * TAU + r.range(-0.3, 0.3);
        pts.push(px + Math.cos(u) * s, py + Math.sin(u) * s * 0.75);
      }
      g.fillStyle = ink;
      g.beginPath();
      g.moveTo(pts[0]! + 0.9, pts[1]! + 1.2);
      for (let j = 2; j < pts.length; j += 2) g.lineTo(pts[j]! + 0.9, pts[j + 1]! + 1.2);
      g.closePath();
      g.fill();
      g.fillStyle = i % 3 === 0 ? shellShade : shell;
      g.beginPath();
      g.moveTo(pts[0]!, pts[1]!);
      for (let j = 2; j < pts.length; j += 2) g.lineTo(pts[j]!, pts[j + 1]!);
      g.closePath();
      g.fill();
    }
  };

  // 반쪽 난 껍데기: 톱니 가장자리의 빈 그릇
  const halfShell = (g: G2, x: number, y: number, r: number, rot: number): void => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.fillStyle = ink;
    g.beginPath();
    g.ellipse(0.8, 1.2, r + 1.4, r * 0.8 + 1.4, 0, 0, TAU);
    g.fill();
    g.fillStyle = shell;
    g.beginPath();
    g.moveTo(-r, -r * 0.1);
    const teeth = 5;
    for (let i = 0; i < teeth; i++) {
      const xa = -r + ((i + 0.5) / teeth) * r * 2;
      const xb = -r + ((i + 1) / teeth) * r * 2;
      g.lineTo(xa, -r * 0.42);
      g.lineTo(xb, -r * 0.1);
    }
    g.quadraticCurveTo(r * 0.95, r * 0.8, 0, r * 0.82);
    g.quadraticCurveTo(-r * 0.95, r * 0.8, -r, -r * 0.1);
    g.fill();
    g.fillStyle = shellShade;
    g.beginPath();
    g.moveTo(r * 0.2, r * 0.8);
    g.quadraticCurveTo(r * 0.95, r * 0.7, r, -r * 0.1);
    g.lineTo(r * 0.55, r * 0.05);
    g.quadraticCurveTo(r * 0.5, r * 0.55, r * 0.2, r * 0.8);
    g.fill();
    g.restore();
  };

  // 알껍데기 무더기
  scatter(rng, inner, 170, 0.5, (x, y) => {
    const s = rng.u32();
    const size = rng.range(9, 20);
    const n = 3 + rng.int(0, 4);
    const big = rng.chance(0.3);
    const rot = rng.range(-0.5, 0.5);
    floor.at(x, y, size * 2, (g) => {
      shards(g, new Rng(s), x, y, size, n);
      if (big) halfShell(g, x + size * 0.3, y - size * 0.2, size * 0.55, rot);
    });
  });

  // 빈 둥지: 짚으로 엮은 고리
  scatter(rng, inner, 520, 0.6, (x, y) => {
    const rx = rng.range(26, 36);
    const ry = rx * 0.62;
    const s = rng.u32();
    const eggs = rng.int(0, 2);
    floor.at(x, y, rx * 1.5, (g) => {
      const r = new Rng(s);
      g.fillStyle = pit;
      g.beginPath();
      g.ellipse(x, y, rx * 0.8, ry * 0.8, 0, 0, TAU);
      g.fill();
      for (let i = 0; i < 44; i++) {
        const t = (i / 44) * TAU + r.range(-0.1, 0.1);
        const k = r.range(0.82, 1.12);
        const px = x + Math.cos(t) * rx * k;
        const py = y + Math.sin(t) * ry * k;
        const ta = t + Math.PI / 2 + r.range(-0.5, 0.5);
        const len = r.range(7, 13);
        const dx = Math.cos(ta) * len;
        const dy = Math.sin(ta) * len * 0.62;
        inkStroke(g, [px - dx / 2 + 0.7, py - dy / 2 + 0.9, px + dx / 2 + 0.7, py + dy / 2 + 0.9], 2.4, ink, 0.5);
        inkStroke(g, [px - dx / 2, py - dy / 2, px + dx / 2, py + dy / 2], 1.8, i % 4 === 0 ? '#beac7e' : straw, 0.5);
      }
      for (let i = 0; i < eggs; i++) halfShell(g, x + (i - 0.5) * rx * 0.5, y - 1 + i * 3, rx * 0.22, r.range(-0.6, 0.6));
    });
  });

  stampWallShade(floor, arena, '#030708', arena.seed);

  // ── 바깥: 굴 벽 ──
  stampRect(wall, { x0: outer.x0, y0: outer.y0, x1: outer.x1, y1: inner.y0 }, outside);
  stampRect(wall, { x0: outer.x0, y0: inner.y1, x1: outer.x1, y1: outer.y1 }, outside);
  stampRect(wall, { x0: outer.x0, y0: inner.y0, x1: inner.x0, y1: inner.y1 }, outside);
  stampRect(wall, { x0: inner.x1, y0: inner.y0, x1: outer.x1, y1: inner.y1 }, outside);

  // 각진 바윗덩이 하나: 밝은 윗면과 어두운 옆면
  const boulder = (g: G2, pts: number[], tone: string): void => {
    const b = boundsOf(pts);
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(pts[0]!, pts[1]!);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!);
    g.closePath();
    g.lineJoin = 'round';
    g.lineWidth = 3;
    g.strokeStyle = ink;
    g.stroke();
    g.fillStyle = tone;
    g.fill();
    // 그림자 면: 오른쪽 아래 절반
    g.save();
    g.clip();
    g.fillStyle = 'rgba(6,10,12,0.42)';
    g.beginPath();
    g.moveTo(b.x1 + 2, b.y0);
    g.lineTo(b.x1 + 2, b.y1 + 2);
    g.lineTo(b.x0, b.y1 + 2);
    g.lineTo((b.x0 + b.x1) / 2 + (b.x1 - b.x0) * 0.18, (b.y0 + b.y1) / 2);
    g.closePath();
    g.fill();
    g.restore();
  };

  const rockPts = (r: Rng, cx: number, baseY: number, w: number, h: number): number[] => {
    // 아래가 평평하고 위가 깎인 꼴
    const pts: number[] = [cx - w / 2, baseY];
    pts.push(cx - w * r.range(0.44, 0.52), baseY - h * r.range(0.4, 0.62));
    pts.push(cx - w * r.range(0.18, 0.32), baseY - h * r.range(0.86, 1));
    pts.push(cx + w * r.range(0.05, 0.25), baseY - h * r.range(0.8, 1));
    pts.push(cx + w * r.range(0.4, 0.5), baseY - h * r.range(0.45, 0.7));
    pts.push(cx + w / 2, baseY);
    return pts;
  };

  // 알 더미: 벽에 기대 쌓인 알들
  const eggPile = (g: G2, r: Rng, cx: number, baseY: number, count: number): void => {
    const rows = Math.ceil(Math.sqrt(count * 1.2));
    let placed = 0;
    for (let row = 0; row < rows && placed < count; row++) {
      const n = rows - row;
      for (let i = 0; i < n && placed < count; i++) {
        const x = cx + (i - (n - 1) / 2) * 15 + r.range(-2, 2);
        const y = baseY - 8 - row * 11 + r.range(-1.5, 1.5);
        const rot = r.range(-0.45, 0.45);
        g.fillStyle = ink;
        g.beginPath();
        g.ellipse(x, y, 8.6, 10.8, rot, 0, TAU);
        g.fill();
        g.fillStyle = (row + i) % 3 === 0 ? '#d1c9b2' : '#c7bfa9';
        g.beginPath();
        g.ellipse(x, y, 7.2, 9.4, rot, 0, TAU);
        g.fill();
        g.fillStyle = '#aaa492';
        g.beginPath();
        g.ellipse(x + 2.2, y + 1.6, 4.4, 7.6, rot, -1.2, 1.7);
        g.fill();
        if (r.chance(0.22)) {
          g.strokeStyle = ink;
          g.lineWidth = 1.1;
          g.beginPath();
          g.moveTo(x - 4, y - 3);
          g.lineTo(x - 1, y - 0.5);
          g.lineTo(x - 2.5, y + 2.5);
          g.lineTo(x + 1.5, y + 4);
          g.stroke();
        }
        placed++;
      }
    }
  };

  // 위쪽 벽: 바위 두 줄, 그 앞에 석순과 알 더미
  {
    for (let x = -hw - 40; x < hw + 40; ) {
      const w = rng.range(90, 150);
      const s = rng.u32();
      const cx = x + w / 2;
      wall.add(x - 20, -hh - 150, x + w + 20, -hh - 30, (g) => {
        const r = new Rng(s);
        boulder(g, rockPts(r, cx, -hh - 34, w * 1.15, r.range(70, 108)), wallRock[r.int(0, 2)]!);
      });
      x += w * rng.range(0.7, 0.9);
    }
    for (let x = -hw - 30; x < hw + 30; ) {
      const w = rng.range(64, 120);
      const s = rng.u32();
      const cx = x + w / 2;
      wall.add(x - 20, -hh - 100, x + w + 20, -hh + 4, (g) => {
        const r = new Rng(s);
        boulder(g, rockPts(r, cx, -hh, w * 1.12, r.range(38, 72)), wallRock[r.int(0, 2)]!);
      });
      x += w * rng.range(0.75, 0.95);
    }
    // 석순
    for (let x = -hw + rng.range(10, 60); x < hw - 10; x += rng.range(50, 150)) {
      const w = rng.range(14, 26);
      const h = rng.range(26, 58);
      const lean = rng.range(-4, 4);
      const sx = x;
      wall.add(sx - w, -hh - h - 4, sx + w, -hh + 4, (g) => {
        g.fillStyle = ink;
        g.beginPath();
        g.moveTo(sx - w / 2 - 1.6, -hh + 1);
        g.lineTo(sx + lean, -hh - h - 2.5);
        g.lineTo(sx + w / 2 + 1.6, -hh + 1);
        g.closePath();
        g.fill();
        g.fillStyle = '#68797f';
        g.beginPath();
        g.moveTo(sx - w / 2, -hh);
        g.lineTo(sx + lean, -hh - h);
        g.lineTo(sx + w / 2, -hh);
        g.closePath();
        g.fill();
        g.fillStyle = '#344146';
        g.beginPath();
        g.moveTo(sx + w * 0.08, -hh);
        g.lineTo(sx + lean, -hh - h);
        g.lineTo(sx + w / 2, -hh);
        g.closePath();
        g.fill();
      });
    }
    // 알 더미
    for (let x = -hw + rng.range(60, 160); x < hw - 60; x += rng.range(210, 420)) {
      const s = rng.u32();
      const count = rng.int(7, 16);
      const px = x;
      wall.at(px, -hh - 26, 76, (g) => {
        const r = new Rng(s);
        // 밑에 깐 짚
        for (let i = 0; i < 16; i++) {
          const ox = px + r.range(-44, 44);
          inkStroke(g, [ox, -hh - r.range(0, 5), ox + r.range(-12, 12), -hh - r.range(4, 11)], 2, straw, 0.5);
        }
        eggPile(g, r, px, -hh, count);
      });
    }
  }

  // 옆과 아래: 낮은 바위 띠
  for (const sx of [-1, 1]) {
    for (let y = -hh + 10; y < hh + 50; ) {
      const h = rng.range(46, 84);
      const s = rng.u32();
      const cy = y;
      const cx = sx * (hw + rng.range(24, 40));
      wall.add(cx - 60, cy - 100, cx + 60, cy + 8, (g) => {
        const r = new Rng(s);
        const w = r.range(52, 82);
        const pts = rockPts(r, cx, cy, w, h);
        // 벽 선을 넘지 않게 안쪽 끝을 묶는다
        for (let i = 0; i < pts.length; i += 2) {
          if (sx < 0) pts[i] = Math.min(pts[i]!, -hw + 1);
          else pts[i] = Math.max(pts[i]!, hw - 1);
        }
        boulder(g, pts, wallRock[r.int(0, 2)]!);
      });
      y += h * rng.range(0.5, 0.75);
    }
  }
  for (let x = -hw - 40; x < hw + 40; ) {
    const w = rng.range(70, 130);
    const s = rng.u32();
    const cx = x + w / 2;
    wall.add(x - 20, hh - 4, x + w + 20, hh + 70, (g) => {
      const r = new Rng(s);
      const pts = rockPts(r, cx, hh + r.range(46, 62), w * 1.14, r.range(40, 58));
      for (let i = 1; i < pts.length; i += 2) pts[i] = Math.max(pts[i]!, hh + 1);
      boulder(g, pts, wallRock[r.int(0, 2)]!);
    });
    x += w * rng.range(0.72, 0.92);
  }

  stampBoundaryInk(wall, arena, ink, arena.seed, 4.5);

  return {
    outer: '#070a0c',
    lights: [],
    mist: 0.25,
    paint(g, rect) {
      g.save();
      g.beginPath();
      g.rect(inner.x0, inner.y0, arena.w, arena.h);
      g.clip();
      floor.paint(g, rect);
      g.restore();
      wall.paint(g, rect);
      paintFibres(g, rect, arena.seed, '#def0ec', '#020406');
    },
  };
};
