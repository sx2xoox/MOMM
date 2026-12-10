import { describe, expect, it } from 'vitest';
import { brushLine, brushRing, pressure, strokeOutline } from '@/input/brush';
import { TOUCH_DEAD } from '@/input/maths';
import { FloatingStick, STICK_FOLLOW } from '@/input/stick';
import type { StickBounds } from '@/input/stick';

const TRAVEL = 40;
const bounds: StickBounds = { x0: 60, y0: 60, x1: 784, y1: 330 };
const make = (): FloatingStick => new FloatingStick(TRAVEL, TOUCH_DEAD);

describe('떠 있는 화면 막대', () => {
  it('닿은 자리에 받침이 생긴다', () => {
    const s = make();
    expect(s.held).toBe(false);
    s.begin(7, 200, 250, bounds);
    expect(s.held).toBe(true);
    expect(s.pointer).toBe(7);
    expect([s.baseX, s.baseY]).toEqual([200, 250]);
    expect([s.value.x, s.value.y, s.mag]).toEqual([0, 0, 0]);
  });

  it('조금 움직인 것은 사각지대 안이다', () => {
    const s = make();
    s.begin(1, 200, 250, bounds);
    s.drag(200 + TRAVEL * TOUCH_DEAD * 0.9, 250, bounds);
    expect(s.mag).toBe(0);
    expect(s.knobX).toBeCloseTo(TRAVEL * TOUCH_DEAD * 0.9, 9);
  });

  it('한계까지 밀면 길이 1, 방향은 손가락 쪽', () => {
    const s = make();
    s.begin(1, 200, 250, bounds);
    s.drag(200, 250 - TRAVEL, bounds);
    expect(s.value.x).toBeCloseTo(0, 12);
    expect(s.value.y).toBeCloseTo(-1, 12);
    expect(s.mag).toBeCloseTo(1, 12);
    s.drag(200 + TRAVEL / 2, 250, bounds);
    expect(s.value.x).toBeCloseTo((0.5 - TOUCH_DEAD) / (1 - TOUCH_DEAD), 12);
  });

  it('꼭지는 한계를 넘지 않고, 받침은 조금 더 가야 따라온다', () => {
    const s = make();
    s.begin(1, 200, 250, bounds);
    s.drag(200 + TRAVEL * 1.2, 250, bounds);
    expect(s.knobX).toBeCloseTo(TRAVEL, 9);
    expect(s.baseX).toBe(200);
    expect(s.mag).toBeCloseTo(1, 12);
  });

  it('손가락이 멀리 가면 받침이 끌려온다', () => {
    const s = make();
    s.begin(1, 200, 250, bounds);
    s.drag(400, 250, bounds);
    expect(s.baseX).toBeCloseTo(400 - TRAVEL * STICK_FOLLOW, 9);
    expect(s.baseY).toBe(250);
    expect(s.value.x).toBeCloseTo(1, 12);
    // 끌려온 뒤에는 조금만 되돌려도 반대로 꺾인다
    s.drag(400 - TRAVEL * (STICK_FOLLOW + 1), 250, bounds);
    expect(s.value.x).toBeCloseTo(-1, 12);
  });

  it('받침은 화면 밖으로 나가지 않는다', () => {
    const s = make();
    s.begin(1, 10, 385, bounds);
    expect([s.baseX, s.baseY]).toEqual([bounds.x0, bounds.y1]);
    // 가장자리에 닿았으면 처음부터 그쪽으로 기울어 있다
    expect(s.value.x).toBeLessThan(0);
    expect(s.value.y).toBeGreaterThan(0);
    s.drag(-500, 250, bounds);
    expect(s.baseX).toBe(bounds.x0);
    expect(s.value.x).toBeLessThan(-0.99);
    expect(s.mag).toBeCloseTo(1, 9);
  });

  it('놓으면 가운데로', () => {
    const s = make();
    s.begin(1, 200, 250, bounds);
    s.drag(240, 250, bounds);
    s.end();
    expect(s.held).toBe(false);
    expect([s.knobX, s.knobY, s.value.x, s.value.y, s.mag]).toEqual([0, 0, 0, 0, 0]);
    // 놓은 뒤의 움직임은 듣지 않는다
    s.drag(300, 300, bounds);
    expect(s.mag).toBe(0);
  });

  it('범위가 뒤집힐 만큼 좁은 화면에서도 숫자가 깨지지 않는다', () => {
    const s = make();
    s.begin(1, 50, 50, { x0: 60, y0: 60, x1: 40, y1: 40 });
    expect([s.baseX, s.baseY]).toEqual([50, 50]);
    s.drag(500, 50, { x0: 60, y0: 60, x1: 40, y1: 40 });
    expect(Number.isFinite(s.value.x)).toBe(true);
    expect(s.value.x).toBeCloseTo(1, 9);
  });
});

describe('붓 획', () => {
  const numbers = (d: string): number[] => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

  it('눌림: 닿을 때 굵어지고, 떼면서 가늘어진다', () => {
    expect(pressure(0)).toBeLessThan(pressure(0.07));
    expect(pressure(0.1)).toBeGreaterThan(pressure(0.5));
    expect(pressure(0.5)).toBeGreaterThan(pressure(0.9));
    expect(pressure(1)).toBeLessThan(0.1);
    expect(pressure(1, 0.5)).toBe(0.5);
    for (let t = 0; t <= 1; t += 0.01) {
      expect(pressure(t)).toBeGreaterThan(0);
      expect(pressure(t)).toBeLessThanOrEqual(1);
    }
  });

  it('고리는 닫힌 윤곽 하나이고 반지름 언저리에 있다', () => {
    const d = brushRing(52, 4.2, 3);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    expect(d).not.toMatch(/NaN|Infinity|undefined/);
    const pts = d.slice(1, d.indexOf('A')).split('L').map((p) => p.split(' ').map(Number));
    expect(pts.length).toBeGreaterThan(100);
    for (const [x, y] of pts) {
      const r = Math.hypot(x!, y!);
      expect(r).toBeGreaterThan(52 - 4);
      expect(r).toBeLessThan(52 + 4);
    }
  });

  it('같은 씨앗이면 같은 그림, 다른 씨앗이면 다른 그림', () => {
    expect(brushRing(26, 3, 5)).toBe(brushRing(26, 3, 5));
    expect(brushRing(26, 3, 5)).not.toBe(brushRing(26, 3, 6));
    expect(brushLine(0, 0, 10, 0, 4, 1)).toBe(brushLine(0, 0, 10, 0, 4, 1));
  });

  it('짧은 획은 양 끝 사이에 머문다', () => {
    const d = brushLine(-5, -10, -5, 10, 5, 21, 0, 0.5);
    expect(d).not.toMatch(/NaN|Infinity|undefined/);
    const ns = numbers(d.slice(0, d.indexOf('A')));
    for (let i = 0; i < ns.length; i += 2) {
      expect(ns[i]!).toBeGreaterThan(-9);
      expect(ns[i]!).toBeLessThan(-1);
      expect(ns[i + 1]!).toBeGreaterThanOrEqual(-10.01);
      expect(ns[i + 1]!).toBeLessThanOrEqual(10.01);
    }
  });

  it('점이 모자라면 아무것도 그리지 않는다', () => {
    expect(strokeOutline([])).toBe('');
    expect(strokeOutline([{ x: 0, y: 0, w: 2 }])).toBe('');
  });
});
