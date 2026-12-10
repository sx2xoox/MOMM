/**
 * 사경 — 계림. 안개 낀 흰 숲. 축축한 흙 위로 뿌리가 기어들고 흰 깃이 떨어져 있다. 둘레는 자작나무 줄기.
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
  GROUND_BORDER,
  type G2,
  type GroundPainter,
} from './common';

export const paintGrove: GroundPainter = (arena, ambient) => {
  const rng = new Rng((arena.seed ^ 0x6b0e4004) >>> 0);
  const { inner, outer } = arenaRects(arena);
  const hw = arena.w / 2;
  const hh = arena.h / 2;

  const soil = mix('#2c3843', ambient.fog, 0.08);
  const soilDark = mix('#222d37', ambient.night, 0.2);
  const moss = mix('#2e4241', ambient.fog, 0.06);
  const mist = mix('#4a5a68', ambient.fog, 0.3);
  const pit = mix('#17202a', ambient.night, 0.25);
  const ink = '#0a0e14';
  const root = '#19212b';
  const rootRim = '#48566a';
  const birch = '#cfcec4';
  const birchShade = '#9b9d9b';
  const birchFar = '#56626f';
  const feather = '#dcdad0';
  const outside = '#131a23';

  const floor = new StampList();
  const wall = new StampList();

  // ── 바닥 ──
  stampRect(floor, inner, soil);
  stampPatches(floor, rng, inner, 240, 0.8, 80, 190, soilDark);
  stampPatches(floor, rng, inner, 260, 0.6, 60, 150, moss, 0.9);
  stampPatches(floor, rng, inner, 170, 0.35, 14, 36, pit, 0.8);

  // 낙엽: 작은 세모 점들
  scatter(rng, inner, 64, 0.5, (x, y) => {
    const n = 1 + rng.int(0, 2);
    const leaves: number[] = [];
    for (let i = 0; i < n; i++) leaves.push(x + rng.range(-12, 12), y + rng.range(-9, 9), rng.angle(), rng.range(2.4, 4.4));
    const c = rng.chance(0.55) ? pit : '#3c4a55';
    floor.at(x, y, 18, (g) => {
      g.fillStyle = c;
      g.beginPath();
      for (let i = 0; i < leaves.length; i += 4) {
        const lx = leaves[i]!;
        const ly = leaves[i + 1]!;
        const a = leaves[i + 2]!;
        const s = leaves[i + 3]!;
        g.moveTo(lx + Math.cos(a) * s, ly + Math.sin(a) * s * 0.7);
        g.lineTo(lx + Math.cos(a + 2.3) * s * 0.7, ly + Math.sin(a + 2.3) * s * 0.5);
        g.lineTo(lx + Math.cos(a - 2.3) * s * 0.7, ly + Math.sin(a - 2.3) * s * 0.5);
        g.closePath();
      }
      g.fill();
    });
  });

  // 뿌리: 벽에서 안으로 기어든다. 굵게 시작해 가늘게 끝난다
  const rootsFrom = (x: number, y: number, a: number): void => {
    const len = 7 + rng.int(0, 8);
    const pts = wander(rng, x, y, a, 26, len, 0.42);
    const w = rng.range(7, 13);
    const b = boundsOf(pts, w + 4);
    const branch: number[][] = [];
    for (let i = 4; i < pts.length - 4; i += 4) {
      if (rng.chance(0.5)) {
        const ba = Math.atan2(pts[i + 3]! - pts[i + 1]!, pts[i + 2]! - pts[i]!) + rng.sign() * rng.range(0.6, 1.1);
        branch.push(wander(rng, pts[i]!, pts[i + 1]!, ba, 18, 3 + rng.int(0, 2), 0.4));
      }
    }
    for (const br of branch) {
      const bb = boundsOf(br, 8);
      b.x0 = Math.min(b.x0, bb.x0);
      b.y0 = Math.min(b.y0, bb.y0);
      b.x1 = Math.max(b.x1, bb.x1);
      b.y1 = Math.max(b.y1, bb.y1);
    }
    floor.add(b.x0, b.y0, b.x1, b.y1, (g) => {
      const half = (p: number[], width: number): void => {
        // 시작은 굵고 끝은 가늘게: 끝 쪽만 가늘어지도록 앞에 한 점을 덧댄다
        const ext = [p[0]! * 2 - p[2]!, p[1]! * 2 - p[3]!, ...p];
        inkStroke(g, ext.map((v, i) => (i % 2 ? v - 1.6 : v - 1)), width + 1.2, rootRim, 1);
        inkStroke(g, ext, width + 1.6, root, 1);
      };
      for (const br of branch) half(br, w * 0.5);
      half(pts, w);
    });
  };
  for (let x = -hw + 80; x < hw - 40; x += rng.range(150, 300)) {
    rootsFrom(x, -hh - 6, Math.PI / 2 + rng.range(-0.5, 0.5));
    if (rng.chance(0.75)) rootsFrom(x + rng.range(-60, 60), hh + 6, -Math.PI / 2 + rng.range(-0.5, 0.5));
  }
  for (let y = -hh + 80; y < hh - 40; y += rng.range(150, 300)) {
    rootsFrom(-hw - 6, y, rng.range(-0.5, 0.5));
    if (rng.chance(0.75)) rootsFrom(hw + 6, y + rng.range(-60, 60), Math.PI + rng.range(-0.5, 0.5));
  }

  // 안개 얼룩: 가로로 길게 누운 옅은 면
  scatter(rng, inner, 360, 0.75, (x, y) => {
    stampBlob(floor, cutBlob(rng, x, y, rng.range(120, 220), rng.range(26, 48), 0.3), mist, 0.2);
  });

  // 떨어진 흰 깃
  const drawFeather = (g: G2, x: number, y: number, a: number, s: number): void => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(-s - 1, 1);
    g.quadraticCurveTo(-s * 0.1, -s * 0.62 - 0.4, s + 1, 1);
    g.quadraticCurveTo(-s * 0.05, s * 0.5 + 1.6, -s - 1, 1);
    g.fill();
    g.fillStyle = feather;
    g.beginPath();
    g.moveTo(-s, 0);
    g.quadraticCurveTo(-s * 0.1, -s * 0.62, s, 0);
    g.quadraticCurveTo(-s * 0.05, s * 0.5, -s, 0);
    g.fill();
    g.strokeStyle = '#7f858a';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(-s * 1.25, 0);
    g.lineTo(s * 0.8, 0);
    g.stroke();
    g.restore();
  };
  scatter(rng, inner, 150, 0.5, (x, y) => {
    const a = rng.angle();
    const s = rng.range(4.5, 7.5);
    floor.at(x, y, 12, (g) => drawFeather(g, x, y, a, s));
  });

  stampWallShade(floor, arena, '#05080d', arena.seed);

  // ── 바깥: 숲 ──
  stampRect(wall, { x0: outer.x0, y0: outer.y0, x1: outer.x1, y1: inner.y0 }, outside);
  stampRect(wall, { x0: outer.x0, y0: inner.y1, x1: outer.x1, y1: outer.y1 }, outside);
  stampRect(wall, { x0: outer.x0, y0: inner.y0, x1: inner.x0, y1: inner.y1 }, outside);
  stampRect(wall, { x0: inner.x1, y0: inner.y0, x1: outer.x1, y1: inner.y1 }, outside);

  /** 자작나무 줄기 하나. (x, base) 에서 위로 h 만큼 */
  const trunk = (g: G2, r: Rng, x: number, base: number, w: number, h: number, far: boolean): void => {
    const lean = r.range(-0.035, 0.035) * h;
    const body = far ? birchFar : birch;
    const shade = far ? '#3f4a57' : birchShade;
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(x - w * 0.66 - 1.6, base + 1.5);
    g.lineTo(x - w * 0.44 - 1.6 + lean, base - h);
    g.lineTo(x + w * 0.44 + 1.6 + lean, base - h);
    g.lineTo(x + w * 0.66 + 1.6, base + 1.5);
    g.closePath();
    g.fill();
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(x - w * 0.66, base);
    g.quadraticCurveTo(x - w * 0.46, base - 8, x - w * 0.44 + lean, base - h);
    g.lineTo(x + w * 0.44 + lean, base - h);
    g.quadraticCurveTo(x + w * 0.46, base - 8, x + w * 0.66, base);
    g.closePath();
    g.fill();
    // 그림자 면: 오른쪽 삼분의 일
    g.fillStyle = shade;
    g.beginPath();
    g.moveTo(x + w * 0.16, base);
    g.lineTo(x + w * 0.14 + lean, base - h);
    g.lineTo(x + w * 0.44 + lean, base - h);
    g.quadraticCurveTo(x + w * 0.46, base - 8, x + w * 0.66, base);
    g.closePath();
    g.fill();
    // 껍질의 검은 눈과 가로 금
    g.fillStyle = far ? '#27313c' : ink;
    for (let y = base - r.range(8, 22); y > base - h + 6; y -= r.range(12, 34)) {
      const t = (base - y) / h;
      const cx = x + lean * t;
      if (r.chance(0.3)) {
        // 눈 모양 옹이
        const kx = cx + r.range(-w * 0.2, w * 0.15);
        g.beginPath();
        g.moveTo(kx - w * 0.26, y);
        g.quadraticCurveTo(kx, y - 3.6, kx + w * 0.26, y);
        g.quadraticCurveTo(kx, y + 3.6, kx - w * 0.26, y);
        g.fill();
      } else {
        const left = r.chance(0.5);
        const len = w * r.range(0.25, 0.6);
        const x0 = left ? cx - w * 0.45 : cx + w * 0.45 - len;
        g.beginPath();
        g.moveTo(x0, y);
        g.lineTo(x0 + len, y - 0.8);
        g.lineTo(x0 + len, y + 1);
        g.lineTo(x0, y + 1.9);
        g.closePath();
        g.fill();
      }
    }
  };

  // 위쪽: 먼 줄, 가까운 줄, 밑동을 덮는 안개 띠
  {
    const top = outer.y0;
    const CH = 260;
    for (let x0 = -hw - GROUND_BORDER; x0 < hw + GROUND_BORDER; x0 += CH) {
      const s = rng.u32();
      const xa = x0;
      wall.add(xa - 40, top, xa + CH + 40, -hh + 6, (g) => {
        const r = new Rng(s);
        for (let x = xa + r.range(0, 20); x < xa + CH; x += r.range(26, 54)) {
          trunk(g, r, x, -hh - r.range(46, 78), r.range(9, 15), GROUND_BORDER, true);
        }
        // 안개 띠
        g.globalAlpha = 0.5;
        g.fillStyle = '#34414e';
        g.fillRect(xa - 1, -hh - 96, CH + 2, 34);
        g.globalAlpha = 1;
        for (let x = xa + r.range(6, 40); x < xa + CH; x += r.range(48, 104)) {
          trunk(g, r, x, -hh - r.range(0, 10), r.range(16, 30), GROUND_BORDER + 10, false);
        }
      });
    }
    // 밑동의 안개
    for (let x = -hw - 40; x < hw + 40; x += rng.range(150, 260)) {
      const pts = cutBlob(rng, x, -hh - 14, rng.range(90, 150), rng.range(10, 18), 0.3);
      stampBlob(wall, pts, mist, 0.3);
    }
  }

  // 옆: 줄기가 아래로 겹쳐 선다
  for (const sx of [-1, 1]) {
    const CH = 280;
    for (let y0 = -hh - 40; y0 < hh + 80; y0 += CH) {
      const s = rng.u32();
      const ya = y0;
      const xEdge = sx * hw;
      wall.add(sx < 0 ? outer.x0 : xEdge - 4, ya - GROUND_BORDER - 40, sx < 0 ? xEdge + 4 : outer.x1, ya + CH + 6, (g) => {
        const r = new Rng(s);
        g.save();
        g.beginPath();
        if (sx < 0) g.rect(outer.x0, outer.y0, -hw + 2 - outer.x0, outer.y1 - outer.y0);
        else g.rect(hw - 2, outer.y0, outer.x1 - hw + 2, outer.y1 - outer.y0);
        g.clip();
        for (let y = ya + r.range(0, 30); y < ya + CH; y += r.range(34, 76)) {
          const far = r.chance(0.35);
          const w = far ? r.range(10, 15) : r.range(17, 30);
          const x = xEdge + sx * (w * 0.7 + r.range(2, far ? 90 : 46));
          trunk(g, r, x, y, w, r.range(190, 260), far);
        }
        g.restore();
      });
    }
  }

  // 아래쪽: 그루터기와 뿌리 뭉치, 고사리
  {
    for (let x = -hw - 20; x < hw + 20; ) {
      const w = rng.range(26, 44);
      const s = rng.u32();
      const cx = x + w / 2;
      const stump = rng.chance(0.4);
      wall.add(cx - 60, hh - 2, cx + 60, hh + 70, (g) => {
        const r = new Rng(s);
        if (stump) {
          const by = hh + r.range(34, 50);
          const h = r.range(18, 28);
          g.fillStyle = ink;
          g.fillRect(cx - w / 2 - 1.6, by - h - 1.6, w + 3.2, h + 3.2);
          g.fillStyle = birch;
          g.fillRect(cx - w / 2, by - h, w, h);
          g.fillStyle = birchShade;
          g.fillRect(cx + w * 0.16, by - h, w * 0.34, h);
          g.fillStyle = ink;
          g.beginPath();
          g.ellipse(cx, by - h, w / 2 + 1.6, 6.6, 0, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#aeb0a9';
          g.beginPath();
          g.ellipse(cx, by - h, w / 2, 5, 0, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = '#7b7f7c';
          g.lineWidth = 0.9;
          g.beginPath();
          g.ellipse(cx, by - h, w * 0.28, 2.6, 0, 0, Math.PI * 2);
          g.stroke();
          g.fillStyle = ink;
          g.fillRect(cx - w * 0.3, by - h * 0.55, w * 0.3, 1.6);
        } else {
          // 고사리: 부채꼴로 뻗은 잎줄기
          const by = hh + r.range(22, 46);
          for (let i = -3; i <= 3; i++) {
            const a = -Math.PI / 2 + i * 0.3 + r.range(-0.1, 0.1);
            const len = r.range(20, 34) * (1 - Math.abs(i) * 0.08);
            inkStroke(
              g,
              [cx, by, cx + Math.cos(a) * len * 0.6, by + Math.sin(a) * len * 0.7, cx + Math.cos(a + i * 0.12) * len, by + Math.sin(a + i * 0.12) * len * 0.8],
              4.2,
              i % 2 ? '#2f4640' : '#263a37',
              0.8,
            );
          }
        }
      });
      x += w + rng.range(10, 60);
    }
  }

  stampBoundaryInk(wall, arena, ink, arena.seed, 4);

  return {
    outer: '#0a0f15',
    lights: [],
    mist: 0.9,
    paint(g, rect) {
      g.save();
      g.beginPath();
      g.rect(inner.x0, inner.y0, arena.w, arena.h);
      g.clip();
      floor.paint(g, rect);
      g.restore();
      wall.paint(g, rect);
      paintFibres(g, rect, arena.seed, '#dfe7f2', '#04060a');
    },
  };
};
