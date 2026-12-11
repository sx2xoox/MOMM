/**
 * 카메라. 세로로 항상 720 월드 단위를 보여 준다(가로는 화면 비율을 따르되 960..1600 단위로 묶는다).
 * 이 기기의 밤손님을 따라가고, 겨누는 쪽으로 조금 앞서 본다. 흔들림은 trauma 방식.
 *
 * DOM 을 모른다 — 숫자만 받는다(테스트가 Node 에서 돈다).
 *
 * 좌표:
 *  world  월드 단위
 *  screen CSS 픽셀 (캔버스 왼쪽 위가 0,0)
 *  device 캔버스 실제 픽셀 = screen × dpr.  device = world × scale + (tx, ty), tx·ty 는 정수.
 */
import { clamp, damp } from '@/core/math';

export const VIEW_H = 720;
export const VIEW_W_MIN = 960;
export const VIEW_W_MAX = 1600;
/**
 * 휴대폰을 세워 든 화면(세로가 가로의 1.4배 넘게 길다)의 가로 하한. 960 을 지키면 밤손님이 손톱만 해진다(390 폭에서
 * 12px). 대신 가로를 덜 보고 세로를 더 본다.
 */
export const VIEW_W_MIN_TALL = 600;
/** HUD 에 가린 띠 안쪽으로 밤손님(과 그 발밑 고리)이 들어오지 않게 더 비켜 두는 너비 */
export const HUD_CLEAR = 40;
/** 조준 방향으로 앞서 보는 최대 거리 */
export const LEAD_MAX = 90;
/** 싸움터 밖을 얼마나 보여 주나 (벽 그림이 들어갈 자리) */
export const ARENA_MARGIN = 84;

const SHAKE_MAX = 15; // 월드 단위
const TRAUMA_DECAY = 1.7; // 초당
const FOLLOW_RATE = 11;
const LEAD_RATE = 4.5;

export interface ViewRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Point {
  x: number;
  y: number;
}

export class Camera {
  /** 보는 중심(월드). 흔들림은 들어 있지 않다 */
  x = 0;
  y = 0;
  /** CSS 픽셀 / 월드 단위 */
  zoom = 1;
  /** 기기 픽셀 / 월드 단위 (= zoom × dpr) */
  scale = 1;
  dpr = 1;
  /** 캔버스 크기 (CSS 픽셀) */
  screenW = 1280;
  screenH = 720;
  /** 보이는 넓이 (월드 단위) */
  viewW = 1280;
  viewH = 720;
  /** 기기 픽셀 이동량(정수). device = world × scale + (tx, ty) */
  tx = 0;
  ty = 0;
  /** 지금 보이는 월드 사각형 (흔들림 포함) */
  readonly view: ViewRect = { x0: -640, y0: -360, x1: 640, y1: 360 };
  /** 남은 흔들림 0..1 */
  trauma = 0;

  private leadX = 0;
  private leadY = 0;
  private shakeX = 0;
  private shakeY = 0;
  private shakeClock = 0;
  private bw = 0;
  private bh = 0;
  private bounded = false;
  private margin = ARENA_MARGIN;
  /** 화면 위·아래를 HUD 가 덮는 높이 (월드 단위). 싸움터 가장자리에 선 것이 그 밑에 깔리지 않게 시야를 더 내준다 */
  private insetTop = 0;
  private insetBottom = 0;
  private fresh = true;

  /** 캔버스 크기가 바뀌었을 때. dpr 은 이미 상한(2)을 적용한 값 */
  setViewport(cssW: number, cssH: number, dpr: number): void {
    this.screenW = Math.max(1, cssW);
    this.screenH = Math.max(1, cssH);
    this.dpr = dpr;
    let zoom = this.screenH / VIEW_H;
    const vw = this.screenW / zoom;
    const minW = this.screenH > this.screenW * 1.4 ? VIEW_W_MIN_TALL : VIEW_W_MIN;
    if (vw < minW) zoom = this.screenW / minW;
    else if (vw > VIEW_W_MAX) zoom = this.screenW / VIEW_W_MAX;
    this.zoom = zoom;
    this.scale = zoom * dpr;
    this.viewW = this.screenW / zoom;
    this.viewH = this.screenH / zoom;
    this.place();
  }

  /** 싸움터(원점 중심 사각형) 안으로 시야를 묶는다 */
  setBounds(arenaW: number, arenaH: number, margin = ARENA_MARGIN): void {
    this.bw = arenaW;
    this.bh = arenaH;
    this.margin = margin;
    this.bounded = true;
    this.place();
  }

  clearBounds(): void {
    this.bounded = false;
  }

  /**
   * 화면 위·아래를 HUD 가 덮는 높이(CSS 픽셀). 싸움터 끝에 선 밤손님이 HUD 밑에 깔리지 않도록, 그만큼 시야가
   * 싸움터 밖으로 더 나갈 수 있다 (바깥 그림은 HUD 가 덮는다).
   */
  setInsets(topPx: number, bottomPx: number): void {
    const top = Math.max(0, topPx) / this.zoom;
    const bottom = Math.max(0, bottomPx) / this.zoom;
    if (Math.abs(top - this.insetTop) < 0.5 && Math.abs(bottom - this.insetBottom) < 0.5) return;
    this.insetTop = top;
    this.insetBottom = bottom;
    this.place();
  }

  /** 다음 follow 가 부드럽게 따라가지 않고 곧장 자리 잡게 한다 (길목 시작, 순간이동) */
  cut(): void {
    this.fresh = true;
  }

  /** 곧장 그 자리를 본다 */
  snapTo(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.leadX = 0;
    this.leadY = 0;
    this.fresh = false;
    this.place();
  }

  /**
   * 대상을 따라간다. aim/aimDist 는 조준 각도와 조준점까지 거리(월드 단위).
   * 조준점 쪽으로 최대 LEAD_MAX 만큼 앞서 본다.
   */
  follow(x: number, y: number, aim: number, aimDist: number, dt: number): void {
    const lead = Math.min(LEAD_MAX, Math.max(0, aimDist) * 0.24);
    const lx = Math.cos(aim) * lead;
    const ly = Math.sin(aim) * lead;
    if (this.fresh) {
      this.fresh = false;
      this.leadX = lx;
      this.leadY = ly;
      this.x = x + lx;
      this.y = y + ly;
      return;
    }
    this.leadX = damp(this.leadX, lx, LEAD_RATE, dt);
    this.leadY = damp(this.leadY, ly, LEAD_RATE, dt);
    this.x = damp(this.x, x + this.leadX, FOLLOW_RATE, dt);
    this.y = damp(this.y, y + this.leadY, FOLLOW_RATE, dt);
  }

  /** 흔들림을 더한다. amount 0..1 (0.2 잔떨림, 0.5 묵직한 한 방, 1 우두머리) */
  addShake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + Math.max(0, amount));
  }

  /** 프레임마다 한 번. shakeScale = 설정의 흔들림 세기 0..1(+) */
  update(dt: number, shakeScale: number): void {
    this.trauma = Math.max(0, this.trauma - TRAUMA_DECAY * dt);
    this.shakeClock += dt;
    const k = this.trauma * this.trauma * SHAKE_MAX * shakeScale;
    if (k > 0.01) {
      const t = this.shakeClock;
      // 서로 맞물리지 않는 사인 셋을 섞은 값싼 잡음
      this.shakeX = k * (Math.sin(t * 61.3) * 0.6 + Math.sin(t * 37.7 + 1.3) * 0.3 + Math.sin(t * 97.1 + 4.1) * 0.1);
      this.shakeY = k * (Math.sin(t * 53.9 + 2.2) * 0.6 + Math.sin(t * 41.1 + 0.4) * 0.3 + Math.sin(t * 89.3 + 5.7) * 0.1);
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
    this.place();
  }

  private place(): void {
    if (this.bounded) {
      const hw = this.viewW / 2;
      const hh = this.viewH / 2;
      const maxX = this.bw / 2 + this.margin - hw;
      // HUD 가 덮는 띠만큼은 여백이 모자라면 더 내준다
      const up = Math.max(0, this.insetTop + HUD_CLEAR - this.margin);
      const down = Math.max(0, this.insetBottom + HUD_CLEAR - this.margin);
      const minY = -(this.bh / 2 + this.margin + up) + hh;
      const maxY = this.bh / 2 + this.margin + down - hh;
      // 싸움터가 화면보다 좁으면 가운데에 둔다
      this.x = maxX <= 0 ? 0 : clamp(this.x, -maxX, maxX);
      this.y = maxY <= minY ? (minY + maxY) / 2 : clamp(this.y, minY, maxY);
    }
    const cx = this.x + this.shakeX;
    const cy = this.y + this.shakeY;
    const s = this.scale;
    // 정수 픽셀에 맞춘다 — 구운 그림이 흐려지지 않는다
    this.tx = Math.round((this.screenW * this.dpr) / 2 - cx * s);
    this.ty = Math.round((this.screenH * this.dpr) / 2 - cy * s);
    const v = this.view;
    v.x0 = -this.tx / s;
    v.y0 = -this.ty / s;
    v.x1 = v.x0 + (this.screenW * this.dpr) / s;
    v.y1 = v.y0 + (this.screenH * this.dpr) / s;
  }

  /** 월드 → 화면(CSS 픽셀) */
  worldToScreen(wx: number, wy: number, out: Point = { x: 0, y: 0 }): Point {
    out.x = (wx * this.scale + this.tx) / this.dpr;
    out.y = (wy * this.scale + this.ty) / this.dpr;
    return out;
  }

  /** 화면(CSS 픽셀) → 월드 */
  screenToWorld(sx: number, sy: number, out: Point = { x: 0, y: 0 }): Point {
    out.x = (sx * this.dpr - this.tx) / this.scale;
    out.y = (sy * this.dpr - this.ty) / this.scale;
    return out;
  }

  /** 월드 x → 기기 픽셀(정수) */
  dx(wx: number): number {
    return Math.round(wx * this.scale) + this.tx;
  }

  /** 월드 y → 기기 픽셀(정수) */
  dy(wy: number): number {
    return Math.round(wy * this.scale) + this.ty;
  }

  /** 반지름 r 인 것이 화면에 걸치는가 */
  sees(wx: number, wy: number, r: number): boolean {
    const v = this.view;
    return wx + r >= v.x0 && wx - r <= v.x1 && wy + r >= v.y0 && wy - r <= v.y1;
  }
}
