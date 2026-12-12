/**
 * 카메라: 보이는 넓이의 약속(세로 720, 가로 960..1600), 조준 쪽으로 앞서 보기, 싸움터 묶기, 흔들림, 정수 픽셀.
 */
import { describe, expect, it } from 'vitest';
import { ARENA_MARGIN, Camera, HUD_CLEAR, LEAD_MAX, VIEW_H, VIEW_W_MAX, VIEW_W_MIN, VIEW_W_MIN_TALL } from '@/render/camera';

function settle(cam: Camera, x: number, y: number, aim: number, aimDist: number, seconds = 4): void {
  for (let i = 0; i < seconds * 60; i++) {
    cam.follow(x, y, aim, aimDist, 1 / 60);
    cam.update(1 / 60, 1);
  }
}

describe('보이는 넓이', () => {
  it('16:9 에서는 세로 720 단위가 그대로 보인다', () => {
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    expect(cam.viewH).toBeCloseTo(VIEW_H);
    expect(cam.viewW).toBeCloseTo(1280);
    expect(cam.scale).toBeCloseTo(1);
    cam.setViewport(1920, 1080, 2);
    expect(cam.viewH).toBeCloseTo(VIEW_H);
    expect(cam.zoom).toBeCloseTo(1.5);
    expect(cam.scale).toBeCloseTo(3);
  });

  it('좁은 화면은 가로 960 아래로, 넓은 화면은 1600 위로 가지 않는다', () => {
    const cam = new Camera();
    cam.setViewport(800, 900, 1);
    expect(cam.viewW).toBeCloseTo(VIEW_W_MIN);
    expect(cam.viewH).toBeGreaterThan(VIEW_H);
    cam.setViewport(2560, 800, 1);
    expect(cam.viewW).toBeCloseTo(VIEW_W_MAX);
    expect(cam.viewH).toBeLessThan(VIEW_H);
  });

  it('세로로 긴 화면(폰을 세워 든 것)은 가로 600 까지 당겨 본다: 밤손님이 손톱만 해지지 않는다', () => {
    const cam = new Camera();
    cam.setViewport(390, 844, 3);
    expect(cam.viewW).toBeCloseTo(VIEW_W_MIN_TALL);
    expect(cam.viewH).toBeCloseTo((VIEW_W_MIN_TALL * 844) / 390, 0);
    expect(cam.zoom).toBeCloseTo(390 / VIEW_W_MIN_TALL);
  });
});

describe('따라가기', () => {
  it('조준 쪽으로 앞서 보되 90 단위를 넘지 않는다', () => {
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    settle(cam, 100, 50, 0, 10_000);
    expect(cam.x - 100).toBeGreaterThan(LEAD_MAX * 0.9);
    expect(cam.x - 100).toBeLessThanOrEqual(LEAD_MAX + 0.001);
    expect(cam.y).toBeCloseTo(50, 1);
    // 가까이 겨누면 덜 앞선다
    settle(cam, 100, 50, Math.PI / 2, 100);
    expect(cam.y - 50).toBeGreaterThan(5);
    expect(cam.y - 50).toBeLessThan(LEAD_MAX / 2);
  });

  it('cut 뒤의 첫 follow 는 곧장 자리 잡고, 그 뒤로는 부드럽게 따라간다', () => {
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    cam.follow(500, -300, 0, 0, 1 / 60);
    expect(cam.x).toBe(500);
    expect(cam.y).toBe(-300);
    cam.follow(900, -300, 0, 0, 1 / 60);
    expect(cam.x).toBeGreaterThan(500);
    expect(cam.x).toBeLessThan(700);
    cam.cut();
    cam.follow(900, -300, 0, 0, 1 / 60);
    expect(cam.x).toBe(900);
  });

  it('프레임 길이가 달라도 같은 시간 뒤에는 같은 자리다', () => {
    const a = new Camera();
    const b = new Camera();
    for (const c of [a, b]) {
      c.setViewport(1280, 720, 1);
      c.snapTo(0, 0);
    }
    for (let i = 0; i < 30; i++) a.follow(400, 0, 0, 0, 1 / 30);
    for (let i = 0; i < 120; i++) b.follow(400, 0, 0, 0, 1 / 120);
    expect(a.x).toBeCloseTo(b.x, 3);
  });
});

describe('싸움터 묶기', () => {
  it('벽 밖으로 여백(margin)까지만 보인다', () => {
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    cam.setBounds(2400, 1800);
    cam.snapTo(5000, 5000);
    expect(cam.view.x1).toBeLessThanOrEqual(1200 + ARENA_MARGIN + 1);
    expect(cam.view.y1).toBeLessThanOrEqual(900 + ARENA_MARGIN + 1);
    cam.snapTo(-5000, -5000);
    expect(cam.view.x0).toBeGreaterThanOrEqual(-1200 - ARENA_MARGIN - 1);
    expect(cam.view.y0).toBeGreaterThanOrEqual(-900 - ARENA_MARGIN - 1);
  });

  it('덧판이 덮는 띠만큼 벽 쪽을 더 보여, 벽에 붙은 밤손님이 덧판 밑에 깔리지 않는다', () => {
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    cam.setBounds(2400, 1800);
    cam.setInsets(90, 120);
    cam.snapTo(0, 5000);
    // 아래 벽(900)에 선 밤손님은 아래 덧판(120) 위로, HUD_CLEAR 만큼 띄워 보인다
    expect(cam.worldToScreen(0, 900).y).toBeLessThanOrEqual(720 - 120 - HUD_CLEAR + 1);
    cam.snapTo(0, -5000);
    expect(cam.worldToScreen(0, -900).y).toBeGreaterThanOrEqual(90 + HUD_CLEAR - 1);
    // 덮는 띠가 없으면 여백까지만
    cam.setInsets(0, 0);
    cam.snapTo(0, 5000);
    expect(cam.view.y1).toBeLessThanOrEqual(900 + ARENA_MARGIN + 1);
  });

  it('싸움터가 화면보다 좁으면 가운데에 둔다', () => {
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    cam.setBounds(900, 500);
    cam.snapTo(300, 200);
    expect(cam.x).toBe(0);
    expect(cam.y).toBe(0);
  });
});

describe('흔들림', () => {
  it('더하면 1 에서 멈추고, 시간이 지나면 가라앉는다', () => {
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    cam.addShake(0.7);
    cam.addShake(0.7);
    expect(cam.trauma).toBe(1);
    for (let i = 0; i < 180; i++) cam.update(1 / 60, 1);
    expect(cam.trauma).toBe(0);
    expect(cam.tx).toBe(640);
    expect(cam.ty).toBe(360);
  });

  it('설정에서 흔들림을 끄면 화면이 움직이지 않는다', () => {
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    cam.snapTo(0, 0);
    cam.addShake(1);
    for (let i = 0; i < 20; i++) {
      cam.update(1 / 60, 0);
      expect(cam.tx).toBe(640);
      expect(cam.ty).toBe(360);
    }
  });

  it('흔들리는 동안에도 이동량은 정수 픽셀이다', () => {
    const cam = new Camera();
    cam.setViewport(1366, 768, 1.25);
    cam.snapTo(123.4, -56.7);
    cam.addShake(1);
    let moved = false;
    for (let i = 0; i < 30; i++) {
      const before = cam.tx;
      cam.update(1 / 60, 1);
      if (cam.tx !== before) moved = true;
      expect(Number.isInteger(cam.tx)).toBe(true);
      expect(Number.isInteger(cam.ty)).toBe(true);
    }
    expect(moved).toBe(true);
  });
});

describe('좌표 바꾸기', () => {
  it('월드 → 화면 → 월드가 제자리로 돌아온다', () => {
    const cam = new Camera();
    cam.setViewport(1600, 900, 2);
    cam.snapTo(321, -123);
    const s = cam.worldToScreen(400, -200);
    const w = cam.screenToWorld(s.x, s.y);
    expect(w.x).toBeCloseTo(400, 0);
    expect(w.y).toBeCloseTo(-200, 0);
    // 화면 가운데는 보는 중심이다 (정수 픽셀 맞춤만큼의 오차)
    const c = cam.screenToWorld(800, 450);
    expect(Math.abs(c.x - 321)).toBeLessThan(1);
    expect(Math.abs(c.y + 123)).toBeLessThan(1);
  });

  it('sees 는 화면에 걸치는 것만 참이다', () => {
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    cam.snapTo(0, 0);
    expect(cam.sees(0, 0, 10)).toBe(true);
    expect(cam.sees(660, 0, 30)).toBe(true);
    expect(cam.sees(700, 0, 30)).toBe(false);
    expect(cam.sees(0, -420, 30)).toBe(false);
  });
});
