/**
 * 보기 넓히기(camera.fit): 키 큰 우두머리가 위 벽에 설 때 판 그림만 조금 물려 더 넓게 보이고, HUD 는 화면 크기 그대로다.
 *  - 카메라의 두 면: 'screen'(HUD · 입력) 과 'bake'(판 그림 층). 구운 그림의 배율(bakeScale)은 넓혀도 그대로다.
 *  - 시선 감독(game/lean)이 넓힐 만큼을 정한다: FIT_MIN 까지, 등장 쪽지 동안은 넓히지 않고, 몸이 걷히면 돌아온다.
 *  - 화면 밖 화살표 · 전조 쐐기는 화살촉 끝까지 HUD 의 화살표 칸 안에 든다(재주 줄 위에 얹히지 않는다).
 *  - 내 밤손님 둘레의 타격 숫자는 옅어진다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { EASE_BACK, LeanDirector, bodyBox } from '@/game/lean';
import type { LeanView, Spot } from '@/game/lean';
import { Camera, FIT_MIN, HUD_CLEAR } from '@/render/camera';
import { fitTransforms } from '@/render/fitCtx';
import { arrowReach, arrowSpot, hudInsets, layoutHud, type HudLayout, type Rect } from '@/render/hud/layout';
import { NEAR_ALPHA, nearFade } from '@/render/numbers';
import type { SimEnemy } from '@/sim/internal';
import { makeTestWorld, runTicks } from '@/sim/testkit';
import type { Enemy, Player } from '@/sim/types';
import type { World } from '@/sim/world';

const FRAME = 1 / 60;

describe('카메라의 보기 넓히기', () => {
  it('넓히면 보이는 월드가 1/fit 배로 넓어지고, 구운 그림의 배율은 그대로다', () => {
    const cam = new Camera();
    cam.setViewport(1280, 720, 2);
    const base = cam.bakeScale;
    cam.setFit(0.85);
    expect(cam.fit).toBeCloseTo(0.85);
    expect(cam.viewW).toBeCloseTo(1280 / 0.85);
    expect(cam.viewH).toBeCloseTo(720 / 0.85);
    expect(cam.bakeScale).toBeCloseTo(base);
    // 'screen' 면: 화면에 보이는 그대로 (CSS 픽셀 / 월드 단위가 줄었다)
    expect(cam.zoom).toBeCloseTo(0.85);
    expect(cam.scale).toBeCloseTo(base * 0.85);
    expect(cam.screenW).toBe(1280);
    expect(cam.screenH).toBe(720);
  });

  it('FIT_MIN..1 로 묶는다', () => {
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    cam.setFit(0.5);
    expect(cam.fit).toBe(FIT_MIN);
    cam.setFit(1.4);
    expect(cam.fit).toBe(1);
    cam.setFit(Number.NaN);
    expect(cam.fit).toBe(1);
  });

  it("두 면은 같은 월드 사각형을 본다: 'bake' 면의 가상 캔버스를 fit 만큼 줄이면 'screen' 면의 자리다", () => {
    const cam = new Camera();
    cam.setViewport(1280, 720, 2);
    cam.setBounds(2400, 1600);
    cam.snapTo(130, -210);
    cam.setFit(0.88);
    const view = { ...cam.view };
    const pts: Array<[number, number]> = [
      [130, -210],
      [view.x0 + 10, view.y0 + 20],
      [view.x1 - 30, view.y1 - 5],
    ];
    const onScreen = pts.map(([x, y]) => cam.worldToScreen(x, y));
    // 보이는 사각형의 두 모서리가 화면의 두 모서리다
    const a = cam.worldToScreen(view.x0, view.y0);
    const b = cam.worldToScreen(view.x1, view.y1);
    expect(a.x).toBeCloseTo(0, 6);
    expect(a.y).toBeCloseTo(0, 6);
    expect(b.x).toBeCloseTo(1280, 6);
    expect(b.y).toBeCloseTo(720, 6);
    cam.useFace('bake');
    expect(cam.face).toBe('bake');
    expect(cam.scale).toBeCloseTo(cam.bakeScale);
    expect(cam.screenW).toBeCloseTo(1280 / 0.88);
    expect(cam.view).toEqual(view);
    // 판 그림 층은 정수 픽셀(dx · dy)에 찍고, 캔버스 변환이 fit 만큼 줄인다
    pts.forEach(([x, y], i) => {
      expect((cam.dx(x) * 0.88) / 2).toBeCloseTo(onScreen[i]!.x, 0);
      expect((cam.dy(y) * 0.88) / 2).toBeCloseTo(onScreen[i]!.y, 0);
      expect(Number.isInteger(cam.dx(x))).toBe(true);
    });
    cam.useFace('screen');
    expect(cam.scale).toBeCloseTo(cam.bakeScale * 0.88);
    expect(cam.screenW).toBe(1280);
  });

  it('넓히지 않으면(fit = 1) 두 면이 똑같다', () => {
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    cam.snapTo(40, 60);
    const s = { zoom: cam.zoom, scale: cam.scale, tx: cam.tx, ty: cam.ty, w: cam.screenW, h: cam.screenH, v: { ...cam.view } };
    cam.useFace('bake');
    expect({ zoom: cam.zoom, scale: cam.scale, tx: cam.tx, ty: cam.ty, w: cam.screenW, h: cam.screenH, v: { ...cam.view } }).toEqual(s);
    cam.useFace('screen');
  });

  it('HUD 가 덮는 높이(CSS 픽셀)는 넓힐수록 월드로 더 넓게 덮으므로, 싸움터 끝에 선 것을 비켜 두는 여유도 그만큼 는다', () => {
    const top = (fit: number): number => {
      const cam = new Camera();
      cam.setViewport(1280, 720, 1);
      cam.setBounds(2400, 1600);
      cam.setInsets(120, 90);
      cam.setFit(fit);
      cam.snapTo(0, -5000);
      return cam.view.y0;
    };
    // 위로 끝까지 올렸을 때 보이는 위끝: 싸움터 위끝 - (HUD 띠 + HUD_CLEAR). HUD 띠는 120 / (1 · fit) 월드
    // (이동량을 정수 픽셀에 맞추므로 0.5 단위 안에서)
    expect(Math.abs(top(1) - (-800 - 120 - HUD_CLEAR))).toBeLessThan(0.6);
    expect(Math.abs(top(0.85) - (-800 - 120 / 0.85 - HUD_CLEAR))).toBeLessThan(0.6);
  });
});

describe('판 그림 층의 캔버스 변환', () => {
  class FakeCtx {
    calls: number[][] = [];
    setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void {
      this.calls.push([a, b, c, d, e, f]);
    }
  }

  it('넓히는 동안 setTransform 에 fit 이 곱해지고, 되돌리면 원래 메서드와 단위행렬로 돌아온다', () => {
    const g = new FakeCtx();
    const ctx = g as unknown as CanvasRenderingContext2D;
    const undo = fitTransforms(ctx, 0.8);
    ctx.setTransform(2, 0, 0, 2, 100, 50);
    ctx.setTransform({ a: 1, b: 0, c: 0, d: 1, e: 10, f: 20 } as DOMMatrix2DInit);
    ctx.resetTransform();
    expect(g.calls).toEqual([
      [1.6, 0, 0, 1.6, 80, 40],
      [0.8, 0, 0, 0.8, 8, 16],
      [0.8, 0, 0, 0.8, 0, 0],
    ]);
    undo();
    expect(Object.prototype.hasOwnProperty.call(g, 'setTransform')).toBe(false);
    expect(g.calls.at(-1)).toEqual([1, 0, 0, 1, 0, 0]);
    ctx.setTransform(3, 0, 0, 3, 0, 0);
    expect(g.calls.at(-1)).toEqual([3, 0, 0, 3, 0, 0]);
  });
});

/** game.ts 가 넘기는 것과 같은 셈: 카메라의 지금 값으로 LeanView 를 만든다 */
function viewOf(cam: Camera, lay: HudLayout): LeanView {
  const [top, bottom] = hudInsets(lay, cam.screenH);
  const barFoot = lay.bossBar.y + lay.bossBar.h + 20 * lay.u;
  return { viewW: cam.viewW, viewH: cam.viewH, pads: [Math.max(80, (Math.max(top, barFoot) + 10 * lay.u) / cam.zoom), Math.max(95, (bottom + 10 * lay.u) / cam.zoom)] };
}

function tallFight(): { world: World; player: Player; boss: Enemy } {
  const { world, player } = makeTestWorld({ seed: 11, players: 1, spec: { objective: 'boss', kind: 'boss', bossId: 'mujeongran', act: 3 } });
  const boss = world.getEnemy(world.combat.bossId)!;
  runTicks(world, 900, {}, () => boss.boss!.introT <= 0);
  return { world, player, boss };
}

function place(e: { x: number; y: number; px: number; py: number }, x: number, y: number): void {
  e.x = e.px = x;
  e.y = e.py = y;
}

/** 시선 감독과 카메라를 game.ts 처럼 프레임마다 맞물려 돌린다 */
function run(lean: LeanDirector, cam: Camera, lay: HudLayout, world: World, n: number, intro = false): Spot | null {
  let s: Spot | null = null;
  for (let i = 0; i < n; i++) {
    s = lean.update({ world, alpha: 1, dt: FRAME, view: viewOf(cam, lay), intro, calm: false });
    cam.setFit(s === null ? 1 : (s.fit ?? 1));
  }
  return s;
}

describe('시선 감독의 넓히기', () => {
  const lay = layoutHud(1280, 720, { boss: true });

  it('키 큰 우두머리 머리 위와 밤손님 발밑을 함께 담을 수 없으면 넓히고, 넓힌 화면에는 둘이 함께 든다', () => {
    const { world, player, boss } = tallFight();
    const e = boss as SimEnemy;
    e.anim = 'idle';
    e.crow = 0;
    place(e, 0, -420);
    place(player, 0, -262);
    player.aimDist = 0;
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    const lean = new LeanDirector();
    // 넓히지 않은 화면에는 둘이 함께 들지 않는다 (머리 위 12 · 밤손님 아래 12% 를 남기고)
    const v1 = viewOf(cam, lay);
    const box = bodyBox(boss, e.x, e.y);
    const need = player.y + 20 - (box.y0 - 12);
    expect(need).toBeGreaterThan(v1.viewH - v1.pads[0] - v1.pads[1] - v1.viewH * 0.12);
    const s = run(lean, cam, lay, world, 300)!;
    expect(s.fit).toBeLessThan(1);
    expect(s.fit).toBeGreaterThanOrEqual(FIT_MIN);
    expect(cam.fit).toBeCloseTo(s.fit!, 4);
    // 넓힌 화면: 머리는 위 HUD 띠 밑에 들지 않고, 밤손님은 아래 넉넉한 자리 안에 있다
    const v = viewOf(cam, lay);
    expect(box.y0).toBeGreaterThanOrEqual(s.y - v.viewH / 2 + v.pads[0] - 1);
    expect(player.y + 20).toBeLessThanOrEqual(s.y + v.viewH / 2 - v.pads[1] - v.viewH * 0.12 + 1);
  });

  it('몸이 이미 함께 들면 넓히지 않는다', () => {
    const { world, player, boss } = tallFight();
    const e = boss as SimEnemy;
    e.anim = 'idle';
    place(e, 0, -200);
    place(player, 0, -140);
    player.aimDist = 0;
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    const s = run(new LeanDirector(), cam, lay, world, 200)!;
    expect(s.fit).toBe(1);
  });

  it('넓히기는 부드럽다: 한 프레임에 조금씩만 바뀌고, FIT_MIN 아래로 가지 않는다', () => {
    const { world, player, boss } = tallFight();
    const e = boss as SimEnemy;
    e.anim = 'idle';
    place(e, 0, -world.arena.h / 2 + 60);
    place(player, 0, world.arena.h / 2 - 60);
    player.aimDist = 0;
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    const lean = new LeanDirector();
    let prev = 1;
    for (let i = 0; i < 240; i++) {
      const s = run(lean, cam, lay, world, 1)!;
      expect(Math.abs(s.fit! - prev)).toBeLessThan(0.006);
      expect(s.fit!).toBeGreaterThanOrEqual(FIT_MIN);
      prev = s.fit!;
    }
    expect(prev).toBeCloseTo(FIT_MIN, 2);
  });

  it('등장 쪽지 동안은 넓히지 않는다', () => {
    const { world, player, boss } = tallFight();
    place(boss as SimEnemy, 0, -world.arena.h / 2 + 60);
    place(player, 0, world.arena.h / 2 - 60);
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    const lean = new LeanDirector();
    run(lean, cam, lay, world, 120);
    expect(lean.fit).toBeLessThan(1);
    const s = run(lean, cam, lay, world, 1, true)!;
    expect(s.fit).toBe(1);
    expect(cam.fit).toBe(1);
  });

  it('몸이 걷히면 담기가 돌아오는 시간 안에 같이 돌아오고, 그다음 시선을 놓는다', () => {
    const { world, player, boss } = tallFight();
    const e = boss as SimEnemy;
    e.anim = 'idle';
    place(e, 0, -world.arena.h / 2 + 60);
    place(player, 0, world.arena.h / 2 - 60);
    const cam = new Camera();
    cam.setViewport(1280, 720, 1);
    const lean = new LeanDirector();
    run(lean, cam, lay, world, 240);
    expect(lean.fit).toBeLessThan(0.9);
    e.dead = true;
    run(lean, cam, lay, world, Math.round(EASE_BACK / FRAME) + 2);
    expect(lean.fit).toBe(1);
    expect(run(lean, cam, lay, world, 1)).toBeNull();
    expect(cam.fit).toBe(1);
  });
});

describe('화면 밖 화살표 · 전조 쐐기의 자리', () => {
  const inside = (A: Rect, x: number, y: number): boolean => x >= A.x - 1e-6 && x <= A.x + A.w + 1e-6 && y >= A.y - 1e-6 && y <= A.y + A.h + 1e-6;
  const hits = (r: Rect, x: number, y: number): boolean => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;

  for (const [w, h] of [
    [1280, 720],
    [1920, 1080],
    [390, 844],
  ] as const) {
    it(`${w}x${h}: 화살촉 끝까지 칸 안에 들고, 재주 줄 · 체력 칸 · 엽전 칸에 얹히지 않는다`, () => {
      const lay = layoutHud(w, h, { boss: true });
      const A = lay.arrows;
      const blocked = [lay.weapon, lay.active, lay.health, lay.dash, lay.coins, ...lay.skills];
      for (const s of [17, 14, 12, 10]) {
        const reach = arrowReach(s * lay.u, Math.max(2, 2.4 * lay.u));
        for (let k = 0; k < 72; k++) {
          const a = (k / 72) * Math.PI * 2;
          const p = arrowSpot(A, A.x + A.w / 2 + Math.cos(a) * 5000, A.y + A.h / 2 + Math.sin(a) * 5000, reach);
          const tipX = p.x + p.dx * reach;
          const tipY = p.y + p.dy * reach;
          expect(inside(A, tipX, tipY), `${a.toFixed(2)}`).toBe(true);
          for (const r of blocked) expect(hits(r, tipX, tipY), `${a.toFixed(2)} 화살촉`).toBe(false);
        }
      }
    });
  }

  it('아래 가장자리의 우두머리 표는 재주 줄 위에서 끝난다 (1280x720)', () => {
    const lay = layoutHud(1280, 720, { boss: true });
    const reach = arrowReach(17 * lay.u, Math.max(2, 2.4 * lay.u));
    const p = arrowSpot(lay.arrows, 640, 5000, reach);
    expect(p.y + reach).toBeLessThanOrEqual(lay.weapon.y - 8 * lay.u);
  });
});

describe('내 밤손님 둘레의 타격 숫자', () => {
  it('가운데는 옅고, 반지름 밖은 그대로, 그 사이는 고르게 짙어진다', () => {
    expect(nearFade(0, 76)).toBeCloseTo(NEAR_ALPHA);
    expect(nearFade(30, 76)).toBeCloseTo(NEAR_ALPHA);
    expect(nearFade(76, 76)).toBe(1);
    expect(nearFade(500, 76)).toBe(1);
    let prev = 0;
    for (let d = 0; d <= 76; d += 2) {
      const f = nearFade(d, 76);
      expect(f).toBeGreaterThanOrEqual(prev - 1e-9);
      prev = f;
    }
  });
});
