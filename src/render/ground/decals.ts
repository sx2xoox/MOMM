/**
 * 바닥 자국. 싸움 중에 생겨 끝까지 남는다. 바닥 타일에 그대로 찍는다(프레임마다 다시 그리지 않는다).
 * 원점 = 자국의 중심, 단위 = 월드 단위.
 */
import { TAU, hash01 } from '@/core/math';
import { Rng } from '@/core/rng';
import type { DecalKind, DecalOpts } from '../fx/api';
import { mix, P } from '../palette';
import { cutBlob, fillCut, inkStroke, wander, type G2 } from './common';

const DEFAULT_SIZE: Record<DecalKind, number> = {
  scorch: 34,
  ink: 20,
  feather: 7,
  shell: 9,
  ash: 22,
  crack: 30,
  frost: 28,
  puddle: 30,
};

/** 자국이 차지하는 반지름(타일 고르기용) */
export function decalReach(kind: DecalKind, opts?: DecalOpts): number {
  const s = opts?.size ?? DEFAULT_SIZE[kind];
  return kind === 'ink' || kind === 'scorch' || kind === 'crack' ? s * 1.9 : s * 1.4;
}

export function drawDecal(g: G2, x: number, y: number, kind: DecalKind, opts?: DecalOpts): void {
  const size = opts?.size ?? DEFAULT_SIZE[kind];
  const seed = opts?.seed ?? ((Math.round(x * 7) * 73856093) ^ (Math.round(y * 7) * 19349663)) >>> 0;
  const rng = new Rng(seed);
  const angle = opts?.angle ?? hash01(seed) * TAU;
  const a = opts?.alpha ?? 1;
  g.save();
  g.translate(x, y);
  switch (kind) {
    case 'scorch': {
      const c = opts?.color ?? '#0d0b10';
      g.globalAlpha = 0.34 * a;
      fillCut(g, cutBlob(rng, 0, 0, size * 1.25, size * 0.95, 0.34), c);
      g.globalAlpha = 0.5 * a;
      fillCut(g, cutBlob(rng, 0, 0, size * 0.78, size * 0.6, 0.3), c);
      // 바깥으로 튄 그을음: 마른 붓 자국
      g.globalAlpha = 0.42 * a;
      const n = 6 + rng.int(0, 4);
      for (let i = 0; i < n; i++) {
        const t = (i / n) * TAU + rng.range(-0.3, 0.3);
        const r0 = size * rng.range(0.7, 1.0);
        const r1 = size * rng.range(1.25, 1.75);
        inkStroke(
          g,
          [Math.cos(t) * r0, Math.sin(t) * r0 * 0.8, Math.cos(t) * r1, Math.sin(t) * r1 * 0.8],
          size * rng.range(0.1, 0.2),
          c,
          0.9,
        );
      }
      break;
    }
    case 'ink': {
      const c = opts?.color ?? P.black;
      g.rotate(angle);
      g.globalAlpha = 0.82 * a;
      // 한쪽으로 쏠린 튐: 큰 방울 하나와 날아간 잔방울
      fillCut(g, cutBlob(rng, 0, 0, size * 0.72, size * 0.5, 0.42), c);
      const n = 5 + rng.int(0, 5);
      for (let i = 0; i < n; i++) {
        const t = rng.range(-0.9, 0.9);
        const d = size * rng.range(0.7, 1.8);
        const r = size * rng.range(0.07, 0.2) * (1.6 - d / (size * 1.8));
        g.beginPath();
        g.ellipse(Math.cos(t) * d, Math.sin(t) * d * 0.75, r * 1.7, r, t, 0, TAU);
        g.fillStyle = c;
        g.fill();
      }
      break;
    }
    case 'feather': {
      const c = opts?.color ?? P.henWhite;
      g.rotate(angle);
      g.globalAlpha = 0.9 * a;
      const L = size * 2;
      const W = size * 0.62;
      g.fillStyle = mix(c, P.ink, 0.12);
      g.beginPath();
      g.moveTo(-L / 2, 0);
      g.quadraticCurveTo(-L * 0.1, -W, L / 2, 0);
      g.quadraticCurveTo(-L * 0.05, W * 0.8, -L / 2, 0);
      g.fill();
      // 깃대
      g.strokeStyle = mix(c, P.ink, 0.55);
      g.lineWidth = Math.max(0.6, size * 0.09);
      g.beginPath();
      g.moveTo(-L * 0.62, 0);
      g.lineTo(L * 0.42, 0);
      g.stroke();
      break;
    }
    case 'shell': {
      const c = opts?.color ?? '#cfc7b1';
      const n = 3 + rng.int(0, 2);
      for (let i = 0; i < n; i++) {
        const t = rng.angle();
        const d = size * rng.range(0, 0.95);
        const r = size * rng.range(0.24, 0.5);
        const px = Math.cos(t) * d;
        const py = Math.sin(t) * d * 0.7;
        const rot = rng.angle();
        const tri: number[] = [];
        const k = 3 + rng.int(0, 1);
        for (let j = 0; j < k; j++) {
          const u = rot + (j / k) * TAU + rng.range(-0.3, 0.3);
          tri.push(px + Math.cos(u) * r, py + Math.sin(u) * r * 0.75);
        }
        // 어긋나게 찍힌 먹판
        g.globalAlpha = 0.6 * a;
        g.fillStyle = P.black;
        g.beginPath();
        g.moveTo(tri[0]! + 0.9, tri[1]! + 1.1);
        for (let j = 2; j < tri.length; j += 2) g.lineTo(tri[j]! + 0.9, tri[j + 1]! + 1.1);
        g.closePath();
        g.fill();
        g.globalAlpha = 0.92 * a;
        g.fillStyle = i % 2 ? c : mix(c, P.ink, 0.2);
        g.beginPath();
        g.moveTo(tri[0]!, tri[1]!);
        for (let j = 2; j < tri.length; j += 2) g.lineTo(tri[j]!, tri[j + 1]!);
        g.closePath();
        g.fill();
      }
      break;
    }
    case 'ash': {
      const c = opts?.color ?? '#8a8478';
      g.globalAlpha = 0.16 * a;
      fillCut(g, cutBlob(rng, 0, 0, size, size * 0.7, 0.36), c);
      g.globalAlpha = 0.5 * a;
      g.fillStyle = c;
      g.beginPath();
      const n = 14 + rng.int(0, 10);
      for (let i = 0; i < n; i++) {
        const t = rng.angle();
        const d = size * Math.sqrt(rng.next());
        const s = rng.range(0.8, 2.2);
        g.rect(Math.cos(t) * d, Math.sin(t) * d * 0.7, s, s * 0.8);
      }
      g.fill();
      break;
    }
    case 'crack': {
      const c = opts?.color ?? P.black;
      g.globalAlpha = 0.7 * a;
      const n = 3 + rng.int(0, 2);
      for (let i = 0; i < n; i++) {
        const t = angle + (i / n) * TAU + rng.range(-0.4, 0.4);
        const pts = wander(rng, 0, 0, t, size * 0.33, 4, 0.55);
        inkStroke(g, pts, size * 0.11, c, 0.95);
        if (rng.chance(0.6)) {
          const k = 2 + rng.int(0, 1);
          const bx = pts[k * 2]!;
          const by = pts[k * 2 + 1]!;
          inkStroke(g, wander(rng, bx, by, t + rng.sign() * 0.9, size * 0.22, 2, 0.4), size * 0.07, c, 0.95);
        }
      }
      break;
    }
    case 'frost': {
      const c = opts?.color ?? P.ice;
      g.globalAlpha = 0.16 * a;
      fillCut(g, cutBlob(rng, 0, 0, size, size * 0.75, 0.3), c);
      g.globalAlpha = 0.5 * a;
      const n = 6 + rng.int(0, 3);
      for (let i = 0; i < n; i++) {
        const t = angle + (i / n) * TAU + rng.range(-0.2, 0.2);
        const r0 = size * rng.range(0.15, 0.4);
        const r1 = size * rng.range(0.75, 1.15);
        const x0 = Math.cos(t) * r0;
        const y0 = Math.sin(t) * r0 * 0.75;
        const x1 = Math.cos(t) * r1;
        const y1 = Math.sin(t) * r1 * 0.75;
        inkStroke(g, [x0, y0, x1, y1], size * 0.07, c, 0.9);
        // 곁가지
        const mx = (x0 + x1) / 2;
        const my = (y0 + y1) / 2;
        const bl = size * 0.2;
        inkStroke(g, [mx, my, mx + Math.cos(t + 0.9) * bl, my + Math.sin(t + 0.9) * bl * 0.75], size * 0.05, c, 0.9);
        inkStroke(g, [mx, my, mx + Math.cos(t - 0.9) * bl, my + Math.sin(t - 0.9) * bl * 0.75], size * 0.05, c, 0.9);
      }
      break;
    }
    case 'puddle': {
      const c = opts?.color ?? '#0c0e16';
      const pts = cutBlob(rng, 0, 0, size, size * 0.62, 0.3);
      g.globalAlpha = 0.6 * a;
      fillCut(g, pts, c);
      // 가장자리에 걸린 빛 한 줄
      g.globalAlpha = 0.32 * a;
      const t0 = rng.range(3.4, 4.2);
      const arc: number[] = [];
      for (let i = 0; i <= 5; i++) {
        const t = t0 + (i / 5) * 1.3;
        arc.push(Math.cos(t) * size * 0.72, Math.sin(t) * size * 0.42);
      }
      inkStroke(g, arc, size * 0.09, mix(c, P.ice, 0.5), 0.9);
      break;
    }
  }
  g.restore();
}
