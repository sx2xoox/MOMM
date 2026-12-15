/**
 * 장판의 꼴: 그리는 꼴이 시뮬레이션의 판정과 같은 자리를 덮는지.
 * 그림과 판정이 어긋나면 전조를 믿을 수 없게 된다.
 */
import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';
import { traceZone, zoneCenter, zoneContains, zoneOutline, zoneReach } from '@/render/layers/zoneShapes';
import { inZone } from '@/sim/zones';
import type { ZoneShape } from '@/sim/types';

const SHAPES: ZoneShape[] = [
  { kind: 'circle', r: 90 },
  { kind: 'ring', r: 160, width: 44 },
  { kind: 'rect', w: 220, h: 80 },
  { kind: 'cone', r: 200, arc: 1.1 },
  { kind: 'line', len: 420, width: 36 },
];

type SimZoneArg = Parameters<typeof inZone>[0];

describe('그린 꼴과 판정', () => {
  for (const shape of SHAPES) {
    it(`${shape.kind}: 꼴 안팎이 판정과 같다`, () => {
      const rng = new Rng(77);
      const reach = zoneReach(shape);
      for (const angle of [0, 0.7, -2.1, Math.PI]) {
        const zone = { x: 40, y: -25, angle, shape } as unknown as SimZoneArg;
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        let inside = 0;
        for (let i = 0; i < 1500; i++) {
          const lx = (rng.next() * 2 - 1) * (reach + 30);
          const ly = (rng.next() * 2 - 1) * (reach + 30);
          const wx = 40 + lx * c - ly * s;
          const wy = -25 + lx * s + ly * c;
          const mine = zoneContains(shape, lx, ly);
          const sim = inZone(zone, wx, wy, 0);
          if (mine !== sim) {
            // 경계선 바로 위의 점은 반올림 탓에 갈릴 수 있다 — 살짝 안/밖으로 옮겨도 갈리면 진짜 어긋난 것
            const near = zoneContains(shape, lx * 1.002, ly * 1.002) !== zoneContains(shape, lx * 0.998, ly * 0.998);
            expect(near, `${shape.kind} (${lx.toFixed(1)}, ${ly.toFixed(1)}) angle ${angle}`).toBe(true);
          }
          if (mine) inside++;
        }
        expect(inside).toBeGreaterThan(20);
      }
    });

    it(`${shape.kind}: 닿는 거리 안에 다 들어 있다`, () => {
      const out: number[] = [];
      const loops = zoneOutline(shape, 8, out);
      expect(loops.reduce((a, b) => a + b, 0) * 4).toBe(out.length);
      const reach = zoneReach(shape);
      for (let i = 0; i < out.length; i += 4) {
        expect(Math.hypot(out[i]!, out[i + 1]!)).toBeLessThanOrEqual(reach + 1e-6);
        // 법선은 길이 1
        expect(Math.hypot(out[i + 2]!, out[i + 3]!)).toBeCloseTo(1, 5);
      }
    });

    it(`${shape.kind}: 테두리의 점은 꼴의 경계에 놓이고 법선은 바깥을 본다`, () => {
      const out: number[] = [];
      zoneOutline(shape, 10, out);
      let checked = 0;
      for (let i = 0; i < out.length; i += 4) {
        const x = out[i]!;
        const y = out[i + 1]!;
        const nx = out[i + 2]!;
        const ny = out[i + 3]!;
        const inP = zoneContains(shape, x - nx * 1.5, y - ny * 1.5);
        const outP = zoneContains(shape, x + nx * 1.5, y + ny * 1.5);
        // 모서리(꼭짓점)에서는 안쪽 점이 꼴을 벗어날 수 있다 — 대부분의 점에서 성립하면 된다
        if (inP && !outP) checked++;
      }
      expect(checked).toBeGreaterThan((out.length / 4) * 0.85);
    });
  }

  it('가운데 점은 꼴 안이다 (고리는 비어 있다)', () => {
    for (const shape of SHAPES) {
      const c = zoneCenter(shape);
      expect(zoneContains(shape, c.x, c.y)).toBe(shape.kind !== 'ring');
    }
  });
});

describe('차오르는 전조', () => {
  /** 길을 내는 호출을 받아 적는 가짜 */
  function record(shape: ZoneShape, k: number): { reach: number; calls: number } {
    let reach = 0;
    let calls = 0;
    const see = (x: number, y: number): void => {
      reach = Math.max(reach, Math.hypot(x, y));
    };
    const g = {
      moveTo: (x: number, y: number) => (calls++, see(x, y)),
      lineTo: (x: number, y: number) => (calls++, see(x, y)),
      arc: (x: number, y: number, r: number) => (calls++, see(Math.abs(x) + r, y)),
      rect: (x: number, y: number, w: number, h: number) => (calls++, see(x, y), see(x + w, y + h)),
      closePath: () => void calls++,
      ellipse: () => void calls++,
      quadraticCurveTo: () => void calls++,
    };
    traceZone(g, shape, k);
    return { reach, calls };
  }

  it('다 차면 꼴 전체와 같고, 차는 동안에는 꼴을 넘지 않는다', () => {
    for (const shape of SHAPES) {
      const full = record(shape, 1);
      expect(full.calls).toBeGreaterThan(0);
      expect(full.reach).toBeLessThanOrEqual(zoneReach(shape) + 1e-6);
      expect(full.reach).toBeGreaterThan(zoneReach(shape) * 0.7);
      for (const k of [0, 0.25, 0.5, 0.75]) {
        const part = record(shape, k);
        expect(part.reach).toBeLessThanOrEqual(full.reach + 1e-6);
      }
    }
  });
});
