/**
 * 초경 — 닭장 마을. 다진 흙, 흩어진 짚, 닭 발자국, 싸리 울타리. 울타리 너머로 초가지붕이 엎드려 있다.
 */
import { Rng } from '@/core/rng';
import { mix } from '../palette';
import {
  arenaRects,
  boundsOf,
  cutBlob,
  inkStroke,
  paintFibres,
  scatter,
  stampBlob,
  stampBoundaryInk,
  stampPatches,
  stampRect,
  stampWallShade,
  StampList,
  wander,
  type GroundPainter,
} from './common';

export const paintYard: GroundPainter = (arena, ambient) => {
  const rng = new Rng((arena.seed ^ 0x79a4d001) >>> 0);
  const { inner, outer } = arenaRects(arena);
  const hw = arena.w / 2;
  const hh = arena.h / 2;

  // 빛 아래에서의 색으로 적는다(밤의 어둠은 빛판이 곱한다). 다진 흙: 잿빛 도는 갈색
  const earth = mix('#8b7d70', ambient.fog, 0.06);
  const earthDark = mix(earth, '#5d5048', 0.24);
  const earthLit = mix(earth, '#c2b29a', 0.26);
  const pit = '#5d5048';
  const straw = '#b5a47c';
  const strawLit = '#cdbb8e';
  const ink = '#19130f';
  const outside = '#4c4641';
  const outsideLit = '#59524b';
  const wood = ['#8a6c52', '#7c614b', '#987859'];
  const woodShade = '#4b3a31';

  const floor = new StampList();
  const wall = new StampList();

  // ── 바닥 ──
  stampRect(floor, inner, earth);
  stampPatches(floor, rng, inner, 400, 0.6, 130, 260, earthDark);
  // 밟아 다져진 길: 밝은 띠가 마당을 가로지른다
  const paths = 2 + rng.int(0, 1);
  for (let i = 0; i < paths; i++) {
    const horizontal = i % 2 === 0;
    let x = horizontal ? -hw - 40 : rng.range(-hw * 0.6, hw * 0.6);
    let y = horizontal ? rng.range(-hh * 0.6, hh * 0.6) : -hh - 40;
    let a = horizontal ? 0 : Math.PI / 2;
    const steps = Math.ceil((horizontal ? arena.w : arena.h) / 90) + 2;
    for (let s = 0; s < steps; s++) {
      a += rng.range(-0.22, 0.22);
      a = horizontal ? Math.max(-0.5, Math.min(0.5, a)) : Math.max(1.07, Math.min(2.07, a));
      x += Math.cos(a) * 90;
      y += Math.sin(a) * 90;
      stampBlob(floor, cutBlob(rng, x, y, rng.range(70, 110), rng.range(38, 58), 0.3), earthLit);
    }
  }
  stampPatches(floor, rng, inner, 250, 0.3, 14, 34, pit, 0.55);
  stampPatches(floor, rng, inner, 280, 0.3, 18, 44, earthLit, 0.7);

  // 자갈과 낟알 껍질: 작은 점
  scatter(rng, inner, 54, 0.55, (x, y) => {
    const n = 1 + rng.int(0, 2);
    const dots: number[] = [];
    for (let i = 0; i < n; i++) dots.push(x + rng.range(-9, 9), y + rng.range(-7, 7), rng.range(1, 2.4));
    const c = rng.chance(0.5) ? pit : earthLit;
    floor.at(x, y, 14, (g) => {
      g.fillStyle = c;
      g.beginPath();
      for (let i = 0; i < dots.length; i += 3) {
        g.moveTo(dots[i]! + dots[i + 2]!, dots[i + 1]!);
        g.ellipse(dots[i]!, dots[i + 1]!, dots[i + 2]!, dots[i + 2]! * 0.72, 0, 0, Math.PI * 2);
      }
      g.fill();
    });
  });

  // 짚: 몇 가닥이 한 방향으로 누워 있다
  scatter(rng, inner, 210, 0.62, (x, y) => {
    const a = rng.angle();
    const n = 4 + rng.int(0, 6);
    const lines: number[][] = [];
    for (let i = 0; i < n; i++) {
      const aa = a + rng.range(-0.5, 0.5);
      const len = rng.range(13, 32);
      const ox = x + rng.range(-18, 18);
      const oy = y + rng.range(-11, 11);
      lines.push([ox, oy, ox + Math.cos(aa) * len, oy + Math.sin(aa) * len * 0.8, rng.chance(0.35) ? 1 : 0]);
    }
    floor.at(x, y, 54, (g) => {
      for (const l of lines) {
        // 먹판이 살짝 어긋나 찍혔다
        inkStroke(g, [l[0]! + 0.9, l[1]! + 1.1, l[2]! + 0.9, l[3]! + 1.1], 3.2, ink, 0.6);
        inkStroke(g, [l[0]!, l[1]!, l[2]!, l[3]!], 2.6, l[4] ? strawLit : straw, 0.6);
      }
    });
  });

  // 수레 자국: 나란한 두 줄이 마당을 비스듬히 지난다
  {
    const ruts = 1 + rng.int(0, 1);
    for (let i = 0; i < ruts; i++) {
      const fromLeft = rng.chance(0.5);
      const line = wander(
        rng,
        fromLeft ? -hw - 40 : hw + 40,
        rng.range(-hh * 0.7, hh * 0.7),
        (fromLeft ? 0 : Math.PI) + rng.range(-0.35, 0.35),
        64,
        Math.ceil(arena.w / 56),
        0.1,
      );
      for (const off of [-13, 13]) {
        // 타일마다 걸치는 것만 그리도록 토막 내어 둔다
        for (let k = 0; k + 3 < line.length; k += 8) {
          const seg = line.slice(k, k + 10).map((v, j) => (j % 2 ? v + off : v));
          const lit = seg.map((v, j) => (j % 2 ? v - 2.6 : v));
          const b = boundsOf(seg, 7);
          floor.add(b.x0, b.y0, b.x1, b.y1, (g) => {
            inkStroke(g, seg, 4.6, earthDark, 0);
            inkStroke(g, lit, 1.4, earthLit, 0);
          });
        }
      }
    }
  }

  // 닭 발자국: 세 갈래 자국이 줄지어 간다
  scatter(rng, inner, 330, 0.7, (x, y) => {
    const trail = wander(rng, x, y, rng.angle(), 19, 4 + rng.int(0, 5), 0.5);
    const b = boundsOf(trail, 10);
    floor.add(b.x0, b.y0, b.x1, b.y1, (g) => {
      g.strokeStyle = pit;
      g.lineWidth = 1.5;
      g.lineCap = 'round';
      g.beginPath();
      for (let i = 0; i + 3 < trail.length; i += 2) {
        const px = trail[i]!;
        const py = trail[i + 1]!;
        const a = Math.atan2(trail[i + 3]! - py, trail[i + 2]! - px);
        const side = (i >> 1) % 2 ? 4 : -4;
        const fx = px - Math.sin(a) * side;
        const fy = py + Math.cos(a) * side * 0.8;
        for (const d of [-0.55, 0, 0.55]) {
          g.moveTo(fx, fy);
          g.lineTo(fx + Math.cos(a + d) * 5.5, fy + Math.sin(a + d) * 5.5 * 0.8);
        }
        g.moveTo(fx, fy);
        g.lineTo(fx - Math.cos(a) * 2.4, fy - Math.sin(a) * 2.4 * 0.8);
      }
      g.stroke();
    });
  });

  stampWallShade(floor, arena, '#0e0b12', arena.seed);

  // ── 바깥 ──
  stampRect(wall, { x0: outer.x0, y0: outer.y0, x1: outer.x1, y1: inner.y0 }, outside);
  stampRect(wall, { x0: outer.x0, y0: inner.y1, x1: outer.x1, y1: outer.y1 }, outside);
  stampRect(wall, { x0: outer.x0, y0: inner.y0, x1: inner.x0, y1: inner.y1 }, outside);
  stampRect(wall, { x0: inner.x1, y0: inner.y0, x1: outer.x1, y1: inner.y1 }, outside);
  const ringPatch = (r: { x0: number; y0: number; x1: number; y1: number }): void => {
    stampPatches(wall, rng, r, 140, 0.5, 30, 80, outsideLit, 0.8);
  };
  ringPatch({ x0: outer.x0, y0: outer.y0, x1: outer.x1, y1: inner.y0 - 60 });
  ringPatch({ x0: outer.x0, y0: inner.y1 + 40, x1: outer.x1, y1: outer.y1 });
  ringPatch({ x0: outer.x0, y0: inner.y0, x1: inner.x0 - 30, y1: inner.y1 });
  ringPatch({ x0: inner.x1 + 30, y0: inner.y0, x1: outer.x1, y1: inner.y1 });

  // 울타리 너머 초가지붕: 엎드린 둔덕 꼴에 용마루 한 줄
  {
    let x = -hw - 60 + rng.range(0, 120);
    while (x < hw + 60) {
      const w = rng.range(170, 250);
      const cx = x + w / 2;
      const base = -hh - 58;
      const h = rng.range(64, 92);
      const roof = '#534a5a';
      const roofLit = '#7d6f7a';
      wall.add(cx - w / 2 - 6, base - h - 6, cx + w / 2 + 6, base + 4, (g) => {
        g.fillStyle = roof;
        g.beginPath();
        g.moveTo(cx - w / 2, base);
        g.quadraticCurveTo(cx - w * 0.42, base - h * 0.95, cx - w * 0.12, base - h);
        g.quadraticCurveTo(cx, base - h * 1.06, cx + w * 0.12, base - h);
        g.quadraticCurveTo(cx + w * 0.42, base - h * 0.95, cx + w / 2, base);
        g.closePath();
        g.fill();
        // 이엉 결
        g.strokeStyle = roofLit;
        g.lineWidth = 1.6;
        g.lineCap = 'round';
        g.beginPath();
        for (let i = -4; i <= 4; i++) {
          const t = i / 4.6;
          const top = base - h * (1 - t * t * 0.35) + 7;
          g.moveTo(cx + t * w * 0.2, top);
          g.quadraticCurveTo(cx + t * w * 0.36, base - h * 0.5, cx + t * w * 0.47, base - 5);
        }
        g.stroke();
        inkStroke(g, [cx - w * 0.2, base - h * 0.96, cx, base - h * 1.03, cx + w * 0.2, base - h * 0.96], 4.5, roofLit, 0.7);
      });
      x += w + rng.range(40, 190);
    }
  }

  // ── 울타리 ──
  const stick = (g: Parameters<Parameters<StampList['add']>[4]>[0], x: number, y: number, w: number, h: number, lean: number, c: string): void => {
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(x - w / 2 - 1.1, y + 1);
    g.lineTo(x - w / 2 - 1.1 + lean, y - h - 1.4);
    g.lineTo(x + w / 2 + 1.1 + lean, y - h + w * 0.5 - 1.4);
    g.lineTo(x + w / 2 + 1.1, y + 1);
    g.closePath();
    g.fill();
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.lineTo(x - w / 2 + lean, y - h);
    g.lineTo(x + w / 2 + lean, y - h + w * 0.5);
    g.lineTo(x + w / 2, y);
    g.closePath();
    g.fill();
    g.fillStyle = woodShade;
    g.beginPath();
    g.moveTo(x + w * 0.12, y);
    g.lineTo(x + w * 0.12 + lean, y - h + w * 0.32);
    g.lineTo(x + w / 2 + lean, y - h + w * 0.5);
    g.lineTo(x + w / 2, y);
    g.closePath();
    g.fill();
  };

  // 위쪽: 울타리 앞면이 보인다
  {
    stampRect(wall, { x0: -hw - 14, y0: -hh - 30, x1: hw + 14, y1: -hh }, '#1e1a25');
    const sticks: number[][] = [];
    for (let x = -hw - 12; x < hw + 12; ) {
      const w = rng.range(5.5, 8.5);
      sticks.push([x + w / 2, w, rng.range(40, 56), rng.range(-2.2, 2.2), rng.int(0, 2)]);
      x += w + rng.range(1.5, 4.5);
    }
    const CH = 320;
    for (let x0 = -hw - 20; x0 < hw + 20; x0 += CH) {
      const part = sticks.filter((s) => s[0]! >= x0 && s[0]! < x0 + CH);
      const ties = [0.36, 0.74].map((k) => {
        const pts: number[] = [];
        for (let x = x0 - 2; x <= x0 + CH + 2; x += 40) pts.push(x, -hh - 48 * k + rng.range(-1.6, 1.6));
        return pts;
      });
      wall.add(x0 - 10, -hh - 64, x0 + CH + 10, -hh + 4, (g) => {
        for (const s of part) stick(g, s[0]!, -hh, s[1]!, s[2]!, s[3]!, wood[s[4]!]!);
        // 새끼줄 두 줄
        for (const t of ties) {
          inkStroke(g, t.map((v, i) => (i % 2 ? v + 1.2 : v)), 4.4, ink, 0);
          inkStroke(g, t, 3, straw, 0);
        }
      });
    }
  }

  // 옆: 기둥이 아래로 줄지어 간다
  for (const sx of [-1, 1]) {
    const x = sx * (hw + 5);
    const posts: number[][] = [];
    for (let y = -hh + 6; y < hh + 20; ) {
      posts.push([y, rng.range(6, 8.5), rng.range(26, 36), rng.range(-1.5, 1.5), rng.int(0, 2)]);
      y += rng.range(13, 19);
    }
    stampRect(wall, { x0: Math.min(x - 6, x + 6), y0: -hh - 20, x1: Math.max(x - 6, x + 6), y1: hh + 16 }, '#1e1a25');
    const CH = 300;
    for (let y0 = -hh - 40; y0 < hh + 40; y0 += CH) {
      const part = posts.filter((p) => p[0]! >= y0 && p[0]! < y0 + CH);
      wall.add(x - 16, y0 - 44, x + 16, y0 + CH + 6, (g) => {
        for (const p of part) stick(g, x, p[0]!, p[1]!, p[2]!, p[3]!, wood[p[4]!]!);
      });
    }
  }

  // 아래쪽: 가까운 울타리. 낮게 걸친다
  {
    const sticks: number[][] = [];
    for (let x = -hw - 12; x < hw + 12; ) {
      const w = rng.range(6, 9);
      sticks.push([x + w / 2, w, rng.range(26, 36), rng.range(-1.8, 1.8), rng.int(0, 2)]);
      x += w + rng.range(1.5, 4.5);
    }
    stampRect(wall, { x0: -hw - 14, y0: hh, x1: hw + 14, y1: hh + 30 }, '#1e1a25');
    const CH = 320;
    for (let x0 = -hw - 20; x0 < hw + 20; x0 += CH) {
      const part = sticks.filter((s) => s[0]! >= x0 && s[0]! < x0 + CH);
      const tie: number[] = [];
      for (let x = x0 - 2; x <= x0 + CH + 2; x += 40) tie.push(x, hh + 14 + rng.range(-1.4, 1.4));
      wall.add(x0 - 10, hh - 10, x0 + CH + 10, hh + 36, (g) => {
        for (const s of part) stick(g, s[0]!, hh + 30, s[1]!, s[2]!, s[3]!, wood[s[4]!]!);
        inkStroke(g, tie.map((v, i) => (i % 2 ? v + 1.2 : v)), 4.4, ink, 0);
        inkStroke(g, tie, 3, straw, 0);
      });
    }
  }

  // 울타리 밖에 놓인 것들: 장독 몇 개, 짚가리
  for (let i = 0; i < 7; i++) {
    const left = rng.chance(0.5);
    const x = (left ? -1 : 1) * (hw + rng.range(54, 150));
    const y = rng.range(-hh * 0.9, hh * 0.9);
    if (rng.chance(0.5)) {
      const r = rng.range(15, 23);
      wall.at(x, y, r * 2.2, (g) => {
        g.fillStyle = '#1f1b25';
        g.beginPath();
        g.ellipse(x, y - r * 0.9, r, r * 1.15, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#685969';
        g.beginPath();
        g.ellipse(x - 1.5, y - r * 0.95, r * 0.86, r * 1.02, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#1f1b25';
        g.beginPath();
        g.ellipse(x, y - r * 1.95, r * 0.62, r * 0.2, 0, 0, Math.PI * 2);
        g.fill();
      });
    } else {
      const w = rng.range(34, 50);
      wall.at(x, y, w * 1.6, (g) => {
        g.fillStyle = '#1f1b25';
        g.beginPath();
        g.moveTo(x - w / 2 - 2, y + 2);
        g.quadraticCurveTo(x - w * 0.3, y - w * 1.25, x, y - w * 1.3);
        g.quadraticCurveTo(x + w * 0.3, y - w * 1.25, x + w / 2 + 2, y + 2);
        g.closePath();
        g.fill();
        g.fillStyle = '#837563';
        g.beginPath();
        g.moveTo(x - w / 2, y);
        g.quadraticCurveTo(x - w * 0.3, y - w * 1.15, x, y - w * 1.22);
        g.quadraticCurveTo(x + w * 0.3, y - w * 1.15, x + w / 2, y);
        g.closePath();
        g.fill();
        g.strokeStyle = '#49403b';
        g.lineWidth = 1.4;
        g.beginPath();
        for (let k = -2; k <= 2; k++) {
          g.moveTo(x + k * w * 0.05, y - w * 1.1);
          g.quadraticCurveTo(x + k * w * 0.16, y - w * 0.5, x + k * w * 0.2, y - 3);
        }
        g.stroke();
      });
    }
  }

  stampBoundaryInk(wall, arena, ink, arena.seed, 4);

  return {
    outer: mix(outside, '#000000', 0.35),
    lights: [],
    mist: 0.15,
    paint(g, rect) {
      g.save();
      g.beginPath();
      g.rect(inner.x0, inner.y0, arena.w, arena.h);
      g.clip();
      floor.paint(g, rect);
      g.restore();
      wall.paint(g, rect);
      paintFibres(g, rect, arena.seed, '#ece1c8', '#08070b');
    },
  };
};
