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
 *
 * 보기 넓히기(fit, FIT_MIN..1): 키 큰 우두머리와 싸울 때 시선 감독이 화면을 조금 물려 더 넓게 보인다. 구운 그림은
 * 배율마다 다시 구워야 하므로, 그림의 배율(bakeScale)은 그대로 두고 판 그림 전체를 fit 만큼 줄여 찍는다.
 *  - 'screen' 면(기본): 화면에 보이는 그대로의 값. zoom · scale · tx · ty 에 fit 이 들어 있고, screenW/H 는 캔버스 크기.
 *    HUD · 입력 · 화면 밖 표시가 쓴다.
 *  - 'bake' 면: 판 그림 층을 그리는 동안(renderer). zoom · scale 은 굽는 배율, tx · ty · screenW/H 는 fit 로 넓힌
 *    가상 캔버스(캔버스 / fit)의 값. 이 동안 캔버스 변환에 fit 이 곱해진다(renderer 가 건다).
 *  두 면의 view · viewW · viewH (보이는 월드 넓이)는 같다. fit = 1 이면 두 면이 똑같다.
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
/** 보기 넓히기의 하한: 이보다 더 물리지 않는다 (몸과 글씨가 15% 넘게 작아지지 않게) */
export const FIT_MIN = 0.85;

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

/** 카메라 값의 면. Camera 머리말 참고 */
export type CameraFace = 'screen' | 'bake';

export class Camera {
  /** 보는 중심(월드). 흔들림은 들어 있지 않다 */
  x = 0;
  y = 0;
  /** CSS 픽셀 / 월드 단위 (지금 면의 값) */
  zoom = 1;
  /** 기기 픽셀 / 월드 단위 (= zoom × dpr, 지금 면의 값) */
  scale = 1;
  dpr = 1;
  /** 캔버스 크기 (CSS 픽셀). 'bake' 면에서는 fit 로 넓힌 가상 캔버스의 크기 */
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
  private insetTopPx = 0;
  private insetBottomPx = 0;
  private fresh = true;
  /** 보기 넓히기 (FIT_MIN..1) */
  private fitK = 1;
  private faceNow: CameraFace = 'screen';
  /** 굽는 배율 (fit 과 상관없다) */
  private zoomB = 1;
  private cssW = 1280;
  private cssH = 720;
  /** 'bake' 면의 이동량 (가상 캔버스의 기기 픽셀, 정수) */
  private txB = 0;
  private tyB = 0;

  /** 캔버스 크기가 바뀌었을 때. dpr 은 이미 상한(2)을 적용한 값 */
  setViewport(cssW: number, cssH: number, dpr: number): void {
    this.cssW = Math.max(1, cssW);
    this.cssH = Math.max(1, cssH);
    this.dpr = dpr;
    let zoom = this.cssH / VIEW_H;
    const vw = this.cssW / zoom;
    const minW = this.cssH > this.cssW * 1.4 ? VIEW_W_MIN_TALL : VIEW_W_MIN;
    if (vw < minW) zoom = this.cssW / minW;
    else if (vw > VIEW_W_MAX) zoom = this.cssW / VIEW_W_MAX;
    this.zoomB = zoom;
    this.place();
  }

  /** 굽는 배율: 기기 픽셀 / 월드 단위 (fit 과 상관없다). 구운 그림의 크기는 이것을 따른다 */
  get bakeScale(): number {
    return this.zoomB * this.dpr;
  }

  /** 보기 넓히기 (FIT_MIN..1, 1 = 넓히지 않는다) */
  get fit(): number {
    return this.fitK;
  }

  /** 보기 넓히기를 정한다. FIT_MIN..1 로 묶는다 */
  setFit(k: number): void {
    const f = Number.isFinite(k) ? Math.min(1, Math.max(FIT_MIN, k)) : 1;
    if (Math.abs(f - this.fitK) < 1e-5) return;
    this.fitK = f;
    this.place();
  }

  /** 지금 면 */
  get face(): CameraFace {
    return this.faceNow;
  }

  /** 면을 바꾼다 (renderer 가 판 그림 층 동안 'bake' 로 두었다가 'screen' 으로 돌린다) */
  useFace(face: CameraFace): void {
    if (face === this.faceNow) return;
    this.faceNow = face;
    this.expose();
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
    const top = Math.max(0, topPx);
    const bottom = Math.max(0, bottomPx);
    if (Math.abs(top - this.insetTopPx) < 0.5 && Math.abs(bottom - this.insetBottomPx) < 0.5) return;
    this.insetTopPx = top;
    this.insetBottomPx = bottom;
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
    // 화면에 보이는 배율 (CSS 픽셀 / 월드 단위): 넓히면 그만큼 작아진다
    const zs = this.zoomB * this.fitK;
    this.viewW = this.cssW / zs;
    this.viewH = this.cssH / zs;
    if (this.bounded) {
      const hw = this.viewW / 2;
      const hh = this.viewH / 2;
      const maxX = this.bw / 2 + this.margin - hw;
      // HUD 가 덮는 띠만큼은 여백이 모자라면 더 내준다 (HUD 는 화면 크기 그대로이므로 넓힐수록 월드로는 넓게 덮는다)
      const up = Math.max(0, this.insetTopPx / zs + HUD_CLEAR - this.margin);
      const down = Math.max(0, this.insetBottomPx / zs + HUD_CLEAR - this.margin);
      const minY = -(this.bh / 2 + this.margin + up) + hh;
      const maxY = this.bh / 2 + this.margin + down - hh;
      // 싸움터가 화면보다 좁으면 가운데에 둔다
      this.x = maxX <= 0 ? 0 : clamp(this.x, -maxX, maxX);
      this.y = maxY <= minY ? (minY + maxY) / 2 : clamp(this.y, minY, maxY);
    }
    const cx = this.x + this.shakeX;
    const cy = this.y + this.shakeY;
    const s = this.zoomB * this.dpr;
    // 가상 캔버스(캔버스 / fit)의 기기 픽셀. 정수 픽셀에 맞춘다 — 구운 그림이 흐려지지 않는다
    const W = (this.cssW * this.dpr) / this.fitK;
    const H = (this.cssH * this.dpr) / this.fitK;
    this.txB = Math.round(W / 2 - cx * s);
    this.tyB = Math.round(H / 2 - cy * s);
    const v = this.view;
    v.x0 = -this.txB / s;
    v.y0 = -this.tyB / s;
    v.x1 = v.x0 + W / s;
    v.y1 = v.y0 + H / s;
    this.expose();
  }

  /** 지금 면의 값을 내놓는다 */
  private expose(): void {
    const k = this.fitK;
    if (this.faceNow === 'bake') {
      this.zoom = this.zoomB;
      this.scale = this.zoomB * this.dpr;
      this.tx = this.txB;
      this.ty = this.tyB;
      this.screenW = this.cssW / k;
      this.screenH = this.cssH / k;
    } else {
      this.zoom = this.zoomB * k;
      this.scale = this.zoomB * this.dpr * k;
      this.tx = this.txB * k;
      this.ty = this.tyB * k;
      this.screenW = this.cssW;
      this.screenH = this.cssH;
    }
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
