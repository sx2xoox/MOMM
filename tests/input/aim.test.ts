import { describe, expect, it } from 'vitest';
import { resolveAim } from '@/input/aim';
import type { AimSources, AimState } from '@/input/aim';
import { STICK_AIM_FAR, STICK_AIM_NEAR } from '@/input/maths';
import type { AimContext } from '@/input/types';

const ctx = (over: Partial<AimContext> = {}): AimContext => ({
  playerScreenX: 640,
  playerScreenY: 360,
  unitsPerPixel: 1,
  autoAimAngle: null,
  autoAimDist: 0,
  hasTarget: false,
  ...over,
});

const withTarget = (angle: number, dist: number): AimContext => ctx({ autoAimAngle: angle, autoAimDist: dist, hasTarget: true });

const src = (over: Partial<AimSources> = {}): AimSources => ({
  device: 'keyboard',
  autoAim: false,
  cursorKnown: false,
  cursorX: 0,
  cursorY: 0,
  cursorFresh: false,
  stickX: 0,
  stickY: 0,
  stickPushed: false,
  stickMag: 0,
  moveX: 0,
  moveY: 0,
  ...over,
});

const prev = (): AimState => ({ angle: 1.25, dist: 222 });
const run = (s: AimSources, c: AimContext, p: AimState = prev()): AimState => resolveAim(p, s, c, { angle: 0, dist: 0 });

describe('키보드·마우스로 겨누기', () => {
  it('커서 쪽을 본다', () => {
    const a = run(src({ cursorKnown: true, cursorX: 940, cursorY: 360 }), ctx());
    expect(a.angle).toBeCloseTo(0, 12);
    expect(a.dist).toBeCloseTo(300, 9);
    const b = run(src({ cursorKnown: true, cursorX: 640, cursorY: 160 }), ctx({ unitsPerPixel: 1.5 }));
    expect(b.angle).toBeCloseTo(-Math.PI / 2, 12);
    expect(b.dist).toBeCloseTo(300, 9);
  });

  it('마우스를 아직 본 적 없으면 앞의 조준을 지킨다', () => {
    expect(run(src(), ctx())).toEqual(prev());
  });

  it('커서가 밤손님 위에 있으면 각도는 지키고 거리만 줄인다', () => {
    const a = run(src({ cursorKnown: true, cursorX: 640.5, cursorY: 360 }), ctx());
    expect(a.angle).toBe(1.25);
    expect(a.dist).toBeCloseTo(0.5, 9);
  });

  it('알아서 겨누기가 꺼져 있으면 표적이 있어도 커서를 따른다', () => {
    const a = run(src({ cursorKnown: true, cursorX: 940, cursorY: 360 }), withTarget(2, 400));
    expect(a.angle).toBeCloseTo(0, 12);
  });

  it('알아서 겨누기: 표적이 있으면 표적 쪽', () => {
    const a = run(src({ autoAim: true, cursorKnown: true, cursorX: 940, cursorY: 360 }), withTarget(2, 400));
    expect(a).toEqual({ angle: 2, dist: 400 });
  });

  it('알아서 겨누기: 마우스를 움직이는 동안은 커서가 이긴다', () => {
    const a = run(src({ autoAim: true, cursorFresh: true, cursorKnown: true, cursorX: 940, cursorY: 360 }), withTarget(2, 400));
    expect(a.angle).toBeCloseTo(0, 12);
    expect(a.dist).toBeCloseTo(300, 9);
  });

  it('알아서 겨누기: 표적이 없으면 커서로 돌아간다', () => {
    const a = run(src({ autoAim: true, cursorKnown: true, cursorX: 640, cursorY: 660 }), ctx());
    expect(a.angle).toBeCloseTo(Math.PI / 2, 12);
  });

  it('밤손님의 화면 자리를 아직 모르면(숫자가 아니면) 앞의 조준을 지킨다', () => {
    const a = run(src({ cursorKnown: true, cursorX: 940, cursorY: 360 }), ctx({ playerScreenX: Number.NaN, playerScreenY: Number.NaN }));
    expect(a).toEqual(prev());
    const b = run(src({ cursorKnown: true, cursorX: 940, cursorY: 360 }), ctx({ unitsPerPixel: Number.POSITIVE_INFINITY }));
    expect(Number.isFinite(b.dist)).toBe(true);
  });

  it('표적이 있다면서 각도가 없으면 믿지 않는다', () => {
    const a = run(src({ autoAim: true }), ctx({ hasTarget: true, autoAimAngle: null }));
    expect(a).toEqual(prev());
    const b = run(src({ autoAim: true }), ctx({ hasTarget: true, autoAimAngle: Number.NaN }));
    expect(b).toEqual(prev());
  });
});

describe('패드로 겨누기', () => {
  it('오른쪽 막대 쪽을 본다. 많이 밀수록 멀리', () => {
    const a = run(src({ device: 'gamepad', stickX: 0, stickY: 1, stickPushed: true, stickMag: 1 }), ctx());
    expect(a.angle).toBeCloseTo(Math.PI / 2, 12);
    expect(a.dist).toBe(STICK_AIM_FAR);
    const b = run(src({ device: 'gamepad', stickX: -0.3, stickY: 0, stickPushed: true, stickMag: 0.05 }), ctx());
    expect(b.angle).toBeCloseTo(Math.PI, 12);
    expect(b.dist).toBeGreaterThan(STICK_AIM_NEAR);
    expect(b.dist).toBeLessThan(STICK_AIM_NEAR + 30);
  });

  it('막대를 놓으면 마지막 각도를 지킨다', () => {
    expect(run(src({ device: 'gamepad' }), ctx())).toEqual(prev());
    // 알아서 겨누기가 꺼져 있으면 표적이 있어도 지킨다
    expect(run(src({ device: 'gamepad' }), withTarget(2, 400))).toEqual(prev());
  });

  it('알아서 겨누기는 막대를 놓았을 때만 든다', () => {
    expect(run(src({ device: 'gamepad', autoAim: true }), withTarget(2, 400))).toEqual({ angle: 2, dist: 400 });
    const a = run(src({ device: 'gamepad', autoAim: true, stickX: 1, stickY: 0, stickPushed: true, stickMag: 0.5 }), withTarget(2, 400));
    expect(a.angle).toBeCloseTo(0, 12);
  });

  it('마우스 커서는 보지 않는다', () => {
    expect(run(src({ device: 'gamepad', cursorKnown: true, cursorX: 0, cursorY: 0, cursorFresh: true }), ctx())).toEqual(prev());
  });
});

describe('터치로 겨누기', () => {
  it('오른쪽 화면 막대를 밀면 그쪽', () => {
    const a = run(src({ device: 'touch', stickX: 0.7, stickY: -0.7, stickPushed: true, stickMag: 1 }), withTarget(2, 400));
    expect(a.angle).toBeCloseTo(-Math.PI / 4, 12);
    expect(a.dist).toBe(STICK_AIM_FAR);
  });

  it('막대를 밀지 않았고 표적이 있으면 설정과 상관없이 표적 쪽', () => {
    expect(run(src({ device: 'touch', autoAim: false }), withTarget(-1, 310))).toEqual({ angle: -1, dist: 310 });
  });

  it('표적도 없으면 걷는 쪽을 본다', () => {
    const a = run(src({ device: 'touch', moveX: 0, moveY: -1 }), ctx());
    expect(a.angle).toBeCloseTo(-Math.PI / 2, 12);
    expect(a.dist).toBe(222);
  });

  it('서 있으면 그대로', () => {
    expect(run(src({ device: 'touch' }), ctx())).toEqual(prev());
    expect(run(src({ device: 'touch', moveX: 0.1, moveY: 0.1 }), ctx())).toEqual(prev());
  });
});

describe('같은 것을 넣고 받아도 된다', () => {
  it('prev 와 out 이 같은 객체', () => {
    const state: AimState = { angle: 0.5, dist: 100 };
    resolveAim(state, src({ cursorKnown: true, cursorX: 640, cursorY: 460 }), ctx(), state);
    expect(state.angle).toBeCloseTo(Math.PI / 2, 12);
    expect(state.dist).toBeCloseTo(100, 9);
    resolveAim(state, src(), ctx(), state);
    expect(state.angle).toBeCloseTo(Math.PI / 2, 12);
  });
});
