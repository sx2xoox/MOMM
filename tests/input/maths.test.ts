import { describe, expect, it } from 'vitest';
import {
  AIM_STICK_DEAD,
  CURSOR_MIN_PX,
  STICK_AIM_FAR,
  STICK_AIM_NEAR,
  STICK_DEAD,
  aimFromScreen,
  clampLength,
  deadZoneMagnitude,
  digitalMove,
  radialDeadZone,
  stickAimDist,
} from '@/input/maths';
import type { ScreenAim, Vec2 } from '@/input/maths';

const v: Vec2 = { x: 0, y: 0 };
const len = (p: Vec2): number => Math.hypot(p.x, p.y);

describe('둥근 사각지대', () => {
  it('문턱 아래는 0 이다', () => {
    expect(radialDeadZone(0.1, 0.1, STICK_DEAD, v)).toEqual({ x: 0, y: 0 });
    expect(radialDeadZone(STICK_DEAD, 0, STICK_DEAD, v)).toEqual({ x: 0, y: 0 });
    expect(radialDeadZone(0, 0, STICK_DEAD, v)).toEqual({ x: 0, y: 0 });
  });

  it('둥글다: 축마다 따로 자르지 않는다', () => {
    // 두 축이 각각 문턱 아래여도 합친 길이가 문턱을 넘으면 살아 있다
    radialDeadZone(0.15, 0.15, STICK_DEAD, v);
    expect(len(v)).toBeGreaterThan(0);
    expect(v.x).toBeCloseTo(v.y, 10);
  });

  it('문턱에서 값이 튀지 않고 0 부터 다시 편다', () => {
    radialDeadZone(STICK_DEAD + 0.001, 0, STICK_DEAD, v);
    expect(v.x).toBeGreaterThan(0);
    expect(v.x).toBeLessThan(0.01);
    radialDeadZone(0.59, 0, STICK_DEAD, v);
    expect(v.x).toBeCloseTo(0.5, 10);
    radialDeadZone(1, 0, STICK_DEAD, v);
    expect(v.x).toBeCloseTo(1, 10);
  });

  it('방향은 그대로다', () => {
    for (const a of [0.3, 1.2, 2.5, -2.1, -0.7]) {
      radialDeadZone(Math.cos(a) * 0.7, Math.sin(a) * 0.7, STICK_DEAD, v);
      expect(Math.atan2(v.y, v.x)).toBeCloseTo(a, 10);
    }
  });

  it('길이는 1 을 넘지 않는다 (모서리로 민 막대)', () => {
    radialDeadZone(1, 1, STICK_DEAD, v);
    expect(len(v)).toBeCloseTo(1, 10);
    radialDeadZone(-1, 0.9, STICK_DEAD, v);
    expect(len(v)).toBeLessThanOrEqual(1 + 1e-12);
  });

  it('숫자가 아닌 값은 0 으로 본다', () => {
    expect(radialDeadZone(Number.NaN, 0.9, STICK_DEAD, v).x).toBe(0);
    expect(v.y).toBeGreaterThan(0.8);
    expect(radialDeadZone(Number.POSITIVE_INFINITY, Number.NaN, STICK_DEAD, v)).toEqual({ x: 0, y: 0 });
  });

  it('길이만 구해도 같은 값이다', () => {
    radialDeadZone(0.4, -0.5, AIM_STICK_DEAD, v);
    expect(deadZoneMagnitude(0.4, -0.5, AIM_STICK_DEAD)).toBeCloseTo(len(v), 12);
    expect(deadZoneMagnitude(0.1, 0.1, AIM_STICK_DEAD)).toBe(0);
    expect(deadZoneMagnitude(1, 1, AIM_STICK_DEAD)).toBe(1);
  });
});

describe('네 방향 키', () => {
  it('한 방향은 길이 1', () => {
    expect(digitalMove(true, false, false, false, v)).toEqual({ x: 0, y: -1 });
    expect(digitalMove(false, false, false, true, v)).toEqual({ x: 1, y: 0 });
  });

  it('대각선도 길이 1', () => {
    digitalMove(true, false, false, true, v);
    expect(len(v)).toBeCloseTo(1, 12);
    expect(v.x).toBeCloseTo(Math.SQRT1_2, 12);
    expect(v.y).toBeCloseTo(-Math.SQRT1_2, 12);
  });

  it('마주 보는 키는 서로 지운다', () => {
    expect(digitalMove(true, true, false, false, v)).toEqual({ x: 0, y: 0 });
    expect(digitalMove(true, true, true, false, v)).toEqual({ x: -1, y: 0 });
    expect(digitalMove(true, true, true, true, v)).toEqual({ x: 0, y: 0 });
  });
});

describe('길이 묶기', () => {
  it('넘치면 줄이고, 안 넘치면 그대로 둔다', () => {
    clampLength(3, 4, 1, v);
    expect(v.x).toBeCloseTo(0.6, 12);
    expect(v.y).toBeCloseTo(0.8, 12);
    expect(clampLength(0.3, -0.4, 1, v)).toEqual({ x: 0.3, y: -0.4 });
    expect(clampLength(0, 0, 1, v)).toEqual({ x: 0, y: 0 });
  });
});

describe('커서로 겨누기', () => {
  const out: ScreenAim = { angle: null, dist: 0 };

  it('밤손님에서 커서 쪽 각도, 화면은 아래가 +y', () => {
    expect(aimFromScreen(400, 300, 500, 300, 1, out).angle).toBeCloseTo(0, 12);
    expect(aimFromScreen(400, 300, 400, 400, 1, out).angle).toBeCloseTo(Math.PI / 2, 12);
    expect(aimFromScreen(400, 300, 300, 300, 1, out).angle).toBeCloseTo(Math.PI, 12);
    expect(aimFromScreen(400, 300, 500, 200, 1, out).angle).toBeCloseTo(-Math.PI / 4, 12);
  });

  it('거리는 픽셀 × 월드 배율', () => {
    expect(aimFromScreen(100, 100, 400, 500, 1, out).dist).toBeCloseTo(500, 9);
    expect(aimFromScreen(100, 100, 400, 500, 1.5, out).dist).toBeCloseTo(750, 9);
    expect(aimFromScreen(100, 100, 400, 500, 0.5, out).dist).toBeCloseTo(250, 9);
  });

  it('커서가 밤손님 위에 있으면 각도를 내지 않는다', () => {
    expect(aimFromScreen(400, 300, 400, 300, 1, out).angle).toBeNull();
    expect(aimFromScreen(400, 300, 400 + CURSOR_MIN_PX * 0.5, 300, 1, out).angle).toBeNull();
    expect(out.dist).toBeCloseTo(CURSOR_MIN_PX * 0.5, 12);
    expect(aimFromScreen(400, 300, 400 + CURSOR_MIN_PX, 300, 1, out).angle).toBe(0);
  });

  it('배율이 이상하면 1 로 본다', () => {
    expect(aimFromScreen(0, 0, 30, 40, 0, out).dist).toBe(50);
    expect(aimFromScreen(0, 0, 30, 40, Number.NaN, out).dist).toBe(50);
  });
});

describe('막대로 겨눌 때의 거리', () => {
  it('살짝 밀면 가까이, 끝까지 밀면 멀리', () => {
    expect(stickAimDist(0)).toBe(STICK_AIM_NEAR);
    expect(stickAimDist(1)).toBe(STICK_AIM_FAR);
    expect(stickAimDist(0.5)).toBeCloseTo((STICK_AIM_NEAR + STICK_AIM_FAR) / 2, 9);
    expect(stickAimDist(7)).toBe(STICK_AIM_FAR);
    expect(stickAimDist(-1)).toBe(STICK_AIM_NEAR);
  });
});
