/**
 * 이경 — 통닭 골목. 박석 깔린 돌바닥, 기름 얼룩, 도랑. 위쪽으로 포장마차가 늘어서고 등롱이 걸려 있다.
 */
import { TAU } from '@/core/math';
import { Rng } from '@/core/rng';
import { mix } from '../palette';
import {
  arenaRects,
  cutBlob,
  fillCut,
  inkStroke,
  paintFibres,
  scatter,
  stampBoundaryInk,
  stampRect,
  stampWallShade,
  StampList,
  wander,
  type G2,
  type GroundPainter,
  type StaticLight,
} from './common';

export const paintAlley: GroundPainter = (arena, ambient) => {
  const rng = new Rng((arena.seed ^ 0xa11e7002) >>> 0);
  const { inner, outer } = arenaRects(arena);
  const hw = arena.w / 2;
  const hh = arena.h / 2;

  const gap = mix('#191d2a', ambient.night, 0.25);
  const stones = [
    mix('#343c50', ambient.fog, 0.08),
    mix('#2d3548', ambient.fog, 0.06),
    mix('#3c455b', ambient.fog, 0.1),
    mix('#3b3a48', ambient.fog, 0.06),
  ];
  const stoneLit = mix('#4a546c', ambient.fog, 0.12);
  const ink = '#0d0f17';
  const oil = '#10131c';
  const sheen = '#55648a';
  const outside = mix('#12151f', ambient.night, 0.3);
  const lanternWarm = '#f0a860';

  const floor = new StampList();
  const wall = new StampList();
  const lights: StaticLight[] = [];

  // ── 박석 ──
  stampRect(floor, inner, gap);
  for (let y = -hh; y < hh; ) {
    const rh = rng.range(44, 62);
    const row: number[][] = [];
    for (let x = -hw - rng.range(0, 40); x < hw; ) {
      const w = rng.range(48, 104);
      row.push([x, y, w, rh, rng.int(0, 3), rng.next(), rng.next(), rng.next(), rng.next()]);
      x += w;
    }
    const y0 = y;
    floor.add(-hw, y0 - 2, hw, y0 + rh + 2, (g) => {
      for (const s of row) {
        const x0 = s[0]! + 1.6;
        const yy = s[1]! + 1.6;
        const w = s[2]! - 3.2;
        const h = s[3]! - 3.2;
        const j = (k: number): number => (s[5 + (k % 4)]! - 0.5) * 3.4;
        const r = 4.5;
        g.fillStyle = stones[s[4]!]!;
        g.beginPath();
        g.moveTo(x0 + r + j(0), yy + j(1));
        g.lineTo(x0 + w - r + j(2), yy + j(3));
        g.quadraticCurveTo(x0 + w, yy, x0 + w + j(1), yy + r);
        g.lineTo(x0 + w + j(0), yy + h - r);
        g.quadraticCurveTo(x0 + w, yy + h, x0 + w - r, yy + h + j(2));
        g.lineTo(x0 + r, yy + h + j(3));
        g.quadraticCurveTo(x0, yy + h, x0 + j(2), yy + h - r);
        g.lineTo(x0 + j(1), yy + r);
        g.quadraticCurveTo(x0, yy, x0 + r + j(0), yy + j(1));
        g.fill();
        // 닳아서 밝아진 한쪽 모서리
        if (s[5]! < 0.3) {
          g.fillStyle = stoneLit;
          g.beginPath();
          g.moveTo(x0 + 4, yy + 3);
          g.lineTo(x0 + w * (0.3 + s[6]! * 0.4), yy + 3);
          g.lineTo(x0 + 4, yy + h * (0.25 + s[7]! * 0.3));
          g.closePath();
          g.fill();
        }
        // 금
        if (s[6]! > 0.84) {
          const cx = x0 + w * (0.25 + s[7]! * 0.5);
          inkStroke(g, [cx, yy + 1, cx + (s[8]! - 0.5) * 16, yy + h * 0.5, cx + (s[5]! - 0.5) * 10, yy + h - 1], 1.5, gap, 0.7);
        }
      }
    });
    y += rh;
  }

  // 도랑 하나: 살창 덮인 물길
  {
    const dy = rng.range(-hh * 0.55, hh * 0.55);
    floor.add(-hw, dy - 10, hw, dy + 10, (g) => {
      g.fillStyle = ink;
      g.fillRect(-hw, dy - 8, arena.w, 16);
      g.fillStyle = gap;
      g.fillRect(-hw, dy - 6, arena.w, 12);
      g.fillStyle = stones[1]!;
      for (let x = -hw + 4; x < hw; x += 11) g.fillRect(x, dy - 6, 3.2, 12);
      g.fillStyle = stoneLit;
      g.fillRect(-hw, dy - 9.5, arena.w, 1.5);
    });
  }

  // 기름 얼룩: 검게 번지고 한 줄 빛이 걸린다
  scatter(rng, inner, 300, 0.55, (x, y) => {
    const r = rng.range(20, 46);
    const pts = cutBlob(rng, x, y, r, r * rng.range(0.5, 0.75), 0.34);
    const drips: number[] = [];
    const n = rng.int(1, 4);
    for (let i = 0; i < n; i++) {
      const a = rng.angle();
      const d = r * rng.range(1.0, 1.6);
      drips.push(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, rng.range(2, 5.5));
    }
    const t0 = rng.range(3.5, 4.3);
    floor.at(x, y, r * 2, (g) => {
      g.globalAlpha = 0.72;
      fillCut(g, pts, oil);
      g.fillStyle = oil;
      for (let i = 0; i < drips.length; i += 3) {
        g.beginPath();
        g.ellipse(drips[i]!, drips[i + 1]!, drips[i + 2]!, drips[i + 2]! * 0.7, 0, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 0.42;
      const arc: number[] = [];
      for (let i = 0; i <= 5; i++) {
        const t = t0 + (i / 5) * 1.2;
        arc.push(x + Math.cos(t) * r * 0.66, y + Math.sin(t) * r * 0.4);
      }
      inkStroke(g, arc, 2.6, sheen, 0.9);
      g.globalAlpha = 1;
    });
  });

  // 버려진 뼈다귀와 꼬치: 작고 흐리게
  scatter(rng, inner, 260, 0.5, (x, y) => {
    const a = rng.angle();
    const len = rng.range(9, 15);
    const bone = rng.chance(0.6);
    floor.at(x, y, 18, (g) => {
      const ex = x + Math.cos(a) * len;
      const ey = y + Math.sin(a) * len * 0.8;
      inkStroke(g, [x + 0.8, y + 1, ex + 0.8, ey + 1], 3, ink, 0.2);
      inkStroke(g, [x, y, ex, ey], bone ? 2.2 : 1.3, bone ? '#7d7868' : '#6a5a48', 0.2);
      if (bone) {
        g.fillStyle = '#7d7868';
        for (const [bx, by] of [
          [x, y],
          [ex, ey],
        ] as const) {
          g.beginPath();
          g.arc(bx - Math.sin(a) * 1.4, by + Math.cos(a) * 1.2, 1.7, 0, TAU);
          g.arc(bx + Math.sin(a) * 1.4, by - Math.cos(a) * 1.2, 1.7, 0, TAU);
          g.fill();
        }
      }
    });
  });

  stampWallShade(floor, arena, '#05070d', arena.seed);

  // ── 바깥 ──
  stampRect(wall, { x0: outer.x0, y0: outer.y0, x1: outer.x1, y1: inner.y0 }, outside);
  stampRect(wall, { x0: outer.x0, y0: inner.y1, x1: outer.x1, y1: outer.y1 }, outside);
  stampRect(wall, { x0: outer.x0, y0: inner.y0, x1: inner.x0, y1: inner.y1 }, outside);
  stampRect(wall, { x0: inner.x1, y0: inner.y0, x1: outer.x1, y1: inner.y1 }, outside);

  const awnings = [
    ['#6b3832', '#948a73'],
    ['#2f446c', '#948a73'],
    ['#6b3832', '#3a3040'],
    ['#4f4a3c', '#948a73'],
  ] as const;

  const lantern = (g: G2, x: number, y: number, s: number): void => {
    g.strokeStyle = ink;
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x, y - s * 2.1);
    g.lineTo(x, y - s * 1.2);
    g.stroke();
    g.fillStyle = ink;
    g.beginPath();
    g.ellipse(x, y, s * 0.92 + 1.3, s * 1.2 + 1.3, 0, 0, TAU);
    g.fill();
    g.fillStyle = lanternWarm;
    g.beginPath();
    g.ellipse(x, y, s * 0.92, s * 1.2, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#c9783e';
    g.beginPath();
    g.ellipse(x + s * 0.3, y + s * 0.1, s * 0.55, s * 1.05, 0, -1.2, 1.5);
    g.fill();
    g.fillStyle = ink;
    g.fillRect(x - s * 0.5, y - s * 1.35, s, s * 0.3);
    g.fillRect(x - s * 0.5, y + s * 1.08, s, s * 0.3);
    g.strokeStyle = '#8a5a34';
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(x - s * 0.85, y - s * 0.35);
    g.lineTo(x + s * 0.85, y - s * 0.35);
    g.moveTo(x - s * 0.9, y + s * 0.3);
    g.lineTo(x + s * 0.9, y + s * 0.3);
    g.stroke();
  };

  // 위쪽: 포장마차 앞면
  {
    stampRect(wall, { x0: -hw - 20, y0: -hh - 100, x1: hw + 20, y1: -hh }, '#0b0c13');
    for (let x = -hw - 10; x < hw + 10; ) {
      const w = rng.range(150, 212);
      const x0 = x;
      const x1 = Math.min(x + w, hw + 30);
      const tone = awnings[rng.int(0, awnings.length - 1)]!;
      const stripe = rng.range(13, 19);
      const hung: number[] = [];
      for (let hx = x0 + 22; hx < x1 - 22; hx += rng.range(20, 34)) hung.push(hx, rng.range(0, 6), rng.next());
      const lampLeft = rng.chance(0.5);
      const lx = lampLeft ? x0 + 12 : x1 - 12;
      const ly = -hh - 34;
      lights.push({ x: lx, y: ly + 16, r: 150, color: '#ffb469', strength: 0.5, flicker: 0.22 });
      wall.add(x0 - 12, -hh - 100, x1 + 12, -hh + 4, (g) => {
        const top = -hh - 92;
        const eave = -hh - 52;
        // 안쪽 어둠
        g.fillStyle = '#0f0e16';
        g.fillRect(x0 + 4, eave, x1 - x0 - 8, 30);
        // 걸어 둔 통닭들
        for (let i = 0; i < hung.length; i += 3) {
          const hx = hung[i]!;
          const hy = eave + 9 + hung[i + 1]!;
          g.strokeStyle = '#2a2320';
          g.lineWidth = 1;
          g.beginPath();
          g.moveTo(hx, eave);
          g.lineTo(hx, hy - 5);
          g.stroke();
          g.fillStyle = hung[i + 2]! < 0.5 ? '#6f5632' : '#5d3329';
          g.beginPath();
          g.ellipse(hx, hy, 5.6, 7.4, 0, 0, TAU);
          g.fill();
          g.fillStyle = '#17130f';
          g.beginPath();
          g.ellipse(hx + 2, hy + 1.2, 2.6, 5.6, 0, -1.3, 1.6);
          g.fill();
        }
        // 매대
        g.fillStyle = ink;
        g.fillRect(x0 + 1, -hh - 25, x1 - x0 - 2, 25);
        g.fillStyle = '#3b3032';
        g.fillRect(x0 + 3, -hh - 23, x1 - x0 - 6, 21);
        g.fillStyle = '#5a4842';
        g.fillRect(x0 + 3, -hh - 23, x1 - x0 - 6, 3.4);
        g.fillStyle = '#2a2227';
        for (let px = x0 + 26; px < x1 - 10; px += 30) g.fillRect(px, -hh - 19, 1.6, 17);
        // 차양: 사다리꼴 줄무늬
        g.save();
        g.beginPath();
        g.moveTo(x0 + 10, top);
        g.lineTo(x1 - 10, top);
        g.lineTo(x1 + 3, eave);
        g.lineTo(x0 - 3, eave);
        g.closePath();
        g.fillStyle = ink;
        g.fill();
        g.clip();
        g.fillStyle = tone[1];
        g.fillRect(x0 - 6, top + 1.6, x1 - x0 + 12, eave - top - 1.6);
        g.fillStyle = tone[0];
        for (let sx = x0 - 6; sx < x1 + 6; sx += stripe * 2) g.fillRect(sx, top + 1.6, stripe, eave - top);
        // 차양 아래쪽 그늘 면
        g.fillStyle = 'rgba(8,8,14,0.3)';
        g.fillRect(x0 - 6, eave - 11, x1 - x0 + 12, 11);
        g.restore();
        // 드림: 물결 끝단
        g.fillStyle = ink;
        g.beginPath();
        g.moveTo(x0 - 4, eave - 1);
        for (let sx = x0 - 4; sx < x1 + 3; sx += 12) g.quadraticCurveTo(sx + 6, eave + 9.5, Math.min(sx + 12, x1 + 4), eave - 1);
        g.closePath();
        g.fill();
        g.fillStyle = tone[0];
        g.beginPath();
        g.moveTo(x0 - 3, eave - 1);
        for (let sx = x0 - 3; sx < x1 + 2; sx += 12) g.quadraticCurveTo(sx + 6, eave + 7.4, Math.min(sx + 12, x1 + 3), eave - 1);
        g.closePath();
        g.fill();
        // 기둥
        g.fillStyle = ink;
        g.fillRect(x0 - 1, eave, 5, 52);
        g.fillRect(x1 - 4, eave, 5, 52);
        lantern(g, lx, ly, 7.5);
      });
      x += w + rng.range(10, 26);
    }
  }

  // 옆: 판자 담. 군데군데 방(榜)이 붙어 있고 등롱이 걸린다
  for (const sx of [-1, 1]) {
    const x = sx * (hw + 9);
    stampRect(wall, { x0: x - 9, y0: -hh - 20, x1: x + 9, y1: hh + 30 }, '#0b0c13');
    const planks: number[][] = [];
    for (let y = -hh + 8; y < hh + 26; ) {
      planks.push([y, rng.range(11, 14), rng.range(34, 44), rng.int(0, 2), rng.next()]);
      y += rng.range(15, 20);
    }
    const tones = ['#39333b', '#322d36', '#423a40'];
    const CH = 300;
    for (let y0 = -hh - 60; y0 < hh + 60; y0 += CH) {
      const part = planks.filter((p) => p[0]! >= y0 && p[0]! < y0 + CH);
      wall.add(x - 22, y0 - 52, x + 22, y0 + CH + 8, (g) => {
        for (const p of part) {
          const py = p[0]!;
          const w = p[1]!;
          const h = p[2]!;
          g.fillStyle = ink;
          g.fillRect(x - w / 2 - 1.2, py - h - 1.2, w + 2.4, h + 2.4);
          g.fillStyle = tones[p[3]!]!;
          g.fillRect(x - w / 2, py - h, w, h);
          g.fillStyle = '#231f28';
          g.fillRect(x + w * 0.15, py - h, w * 0.35, h);
          if (p[4]! > 0.86) {
            // 붙여 둔 종이
            g.fillStyle = '#857c68';
            g.fillRect(x - w / 2 + 1.5, py - h + 6, w - 3, 13);
            g.fillStyle = '#4a2a25';
            g.fillRect(x - w / 2 + 3, py - h + 8, 2, 8);
          }
        }
      });
    }
    for (let y = -hh + rng.range(120, 220); y < hh - 60; y += rng.range(260, 380)) {
      const ly = y;
      const lx = x - sx * 15;
      lights.push({ x: lx, y: ly + 10, r: 130, color: '#ffb469', strength: 0.42, flicker: 0.22 });
      wall.at(lx, ly - 10, 40, (g) => {
        g.strokeStyle = ink;
        g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(x, ly - 24);
        g.lineTo(lx, ly - 22);
        g.stroke();
        lantern(g, lx, ly - 4, 7);
      });
    }
  }

  // 아래쪽: 가까운 포장마차의 지붕만 보인다
  {
    stampRect(wall, { x0: -hw - 20, y0: hh, x1: hw + 20, y1: hh + 60 }, '#0b0c13');
    for (let x = -hw - 10; x < hw + 10; ) {
      const w = rng.range(150, 230);
      const x0 = x;
      const x1 = Math.min(x + w, hw + 30);
      const tone = awnings[rng.int(0, awnings.length - 1)]!;
      const stripe = rng.range(13, 19);
      wall.add(x0 - 8, hh - 6, x1 + 8, hh + 64, (g) => {
        g.save();
        g.beginPath();
        g.moveTo(x0 + 6, hh + 3);
        g.lineTo(x1 - 6, hh + 3);
        g.lineTo(x1 + 2, hh + 58);
        g.lineTo(x0 - 2, hh + 58);
        g.closePath();
        g.fillStyle = ink;
        g.fill();
        g.clip();
        g.fillStyle = mix(tone[1], '#0b0c13', 0.35);
        g.fillRect(x0 - 6, hh + 5, x1 - x0 + 12, 56);
        g.fillStyle = mix(tone[0], '#0b0c13', 0.35);
        for (let sx = x0 - 6; sx < x1 + 6; sx += stripe * 2) g.fillRect(sx, hh + 5, stripe, 56);
        g.fillStyle = 'rgba(240,235,220,0.16)';
        g.fillRect(x0 - 6, hh + 5, x1 - x0 + 12, 3);
        g.restore();
      });
      x += w + rng.range(10, 30);
    }
  }

  stampBoundaryInk(wall, arena, ink, arena.seed, 4.5);
  void wander;

  return {
    outer: '#07080d',
    lights,
    mist: 0.1,
    paint(g, rect) {
      g.save();
      g.beginPath();
      g.rect(inner.x0, inner.y0, arena.w, arena.h);
      g.clip();
      floor.paint(g, rect);
      g.restore();
      wall.paint(g, rect);
      paintFibres(g, rect, arena.seed, '#d5dcec', '#04050a');
    },
  };
};
