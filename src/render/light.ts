/**
 * 밤과 빛.
 *
 * 빛판(버퍼)을 어둠의 색으로 칠하고, 빛이 있는 자리를 밝힌 다음, 그린 화면에 곱한다.
 * 빛 밖은 쪽빛으로 가라앉고 빛 안은 제 색이 난다. 먹선은 어디서나 검게 남는다.
 *
 * 빛판은 CSS 픽셀의 절반 해상도에서 시작해 화면이 커져도 세로 400칸을 넘지 않는다(1280×720 과 1920×1080 모두
 * 640×360). 빛을 찍는 값이 넓이에 비례해서, 1:1 로 두면 GPU 없는 기기에서 빛판을 채우는 데만 5ms 가까이 든다.
 * 화면에 곱할 때는 부드럽게 늘리지 않고 그대로 키운다 — 부드럽게 늘리는 한 번(약 3.4ms)이 그대로 키워 곱하는 것(약 1.6ms)의
 * 두 배라서다. 빛은 본래 번져 있어 2픽셀 계단이 눈에 띄지 않고, 장판 빛의 가장자리는 장판의 먹선이 덮는다.
 *
 * 종이결과 가장자리 어둠은 어둠의 바탕에 미리 얹어 둔다(따로 화면을 덮지 않는다).
 * 그 위에 얹는 것: 거짓 새벽의 누런 물(화면이 밝아질수록 위험하다), 번쩍임.
 */
import { clamp, clamp01, TAU } from '@/core/math';
import type { Camera } from './camera';
import type { Ambient } from './ground/common';
import { makeCanvas } from './layers/util';
import type { Color } from './look';
import { mix, P } from './palette';

/** 어둠의 밝기(가장 밝은 채널)와, 밤 색의 빛깔을 얼마나 따르는가 */
const NIGHT_LEVEL = 0.56;
const NIGHT_HUE = 0.58;
/** 어둠의 깊이(빛 밖에서 화면이 가라앉는 몫, 가장 밝은 채널 기준). ambient.depth 를 생략하면 이 값이다 */
export const NIGHT_DEPTH = 1 - NIGHT_LEVEL;
/** ambient.depth 로 받는 범위: 빛 밖도 길과 닭의 윤곽이 읽히고, 빛 안과 밖이 갈릴 만큼 */
export const NIGHT_DEPTH_RANGE: readonly [number, number] = [0.3, 0.62];
/** 둘레 빛이 빛 색의 빛깔을 얼마나 따르는가 */
const LIGHT_HUE = 0.42;
const PULSE_MAX = 48;

interface Pulse {
  x: number;
  y: number;
  r: number;
  color: Color;
  strength: number;
  t: number;
  life: number;
}

function rgb(c: Color): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * 빛이 없는 곳에 곱해지는 색. 밤 색(ambient.night)에서 빛깔만 빌린다 —
 * 경마다 밤 색을 얼마나 어둡게 적었든 어둠의 깊이는 같고(NIGHT_DEPTH, 약 44%), 물드는 빛깔만 달라진다.
 * 깊이를 바꾸는 것은 ambient.depth 하나다(가장 어두운 경처럼 일부러 정할 때. NIGHT_DEPTH_RANGE 로 자른다).
 */
export function darknessOf(night: Color, depth?: number): Color {
  const [r, g, b] = rgb(night);
  const m = Math.max(r, g, b, 1);
  const level = depth === undefined || !Number.isFinite(depth) ? NIGHT_LEVEL : 1 - clamp(depth, NIGHT_DEPTH_RANGE[0], NIGHT_DEPTH_RANGE[1]);
  const ch = (v: number): number => Math.round(255 * level * (1 - NIGHT_HUE + (NIGHT_HUE * v) / m));
  return `#${((1 << 24) | (ch(r) << 16) | (ch(g) << 8) | ch(b)).toString(16).slice(1)}`;
}

/**
 * 밤손님 둘레 빛의 색. 빛 색(ambient.light)에서도 빛깔만 조금 빌린다 —
 * 빛은 화면에 곱해지므로 짙은 색을 그대로 쓰면 닭과 주울 것의 색(더운 색·치자색의 뜻)까지 물든다.
 */
export function lightOf(light: Color): Color {
  const [r, g, b] = rgb(light);
  const m = Math.max(r, g, b, 1);
  const ch = (v: number): number => Math.round(255 * (1 - LIGHT_HUE + (LIGHT_HUE * v) / m));
  return `#${((1 << 24) | (ch(r) << 16) | (ch(g) << 8) | ch(b)).toString(16).slice(1)}`;
}

export class LightBuffer {
  readonly canvas: HTMLCanvasElement = makeCanvas(4, 4);
  private g: CanvasRenderingContext2D = this.canvas.getContext('2d', { alpha: false })!;
  /** 빛판 픽셀 / 기기 픽셀 */
  private k = 1;
  private w = 4;
  private h = 4;
  /** 이번 프레임에 쓰는 넓이 (빛판 픽셀). 보기 넓히기 동안은 캔버스 / fit 만큼 넓다 */
  private uw = 4;
  private uh = 4;
  private sprites = new Map<string, HTMLCanvasElement>();
  private mistSprite: HTMLCanvasElement | null = null;
  private mistColor = '';
  /** 어둠의 바탕: 어둠의 색 + 가장자리 어둠 + 종이결. 색이 바뀔 때만 다시 굽는다 */
  private nightImg: HTMLCanvasElement | null = null;
  private nightKey = '';
  private pulses: Pulse[] = [];
  private night: Color = '#101a3a';
  private depth: number | undefined = undefined;
  private dark: Color = darknessOf('#101a3a');
  private base: Color = this.dark;
  /** 빛판 픽셀 / 월드 단위, 이동량 */
  private s = 1;
  private tx = 0;
  private ty = 0;
  /** 이번 프레임에 찍은 빛의 수 (진단용) */
  count = 0;

  resize(deviceW: number, deviceH: number, dpr: number): void {
    // 빛판의 한 칸 = 화면 높이의 1/360 쯤(월드 2단위). 큰 화면에서 빛판이 같이 커지면 빛을 찍는 값이 넓이만큼 는다
    const n = Math.max(2, Math.ceil(deviceH / 400 - 0.001));
    this.k = 1 / n;
    this.w = Math.max(2, Math.round(deviceW * this.k));
    this.h = Math.max(2, Math.round(deviceH * this.k));
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.uw = this.w;
    this.uh = this.h;
    this.sprites.clear();
    this.mistSprite = null;
    this.nightImg = null;
  }

  /**
   * 이번 프레임에 그릴 넓이(기기 픽셀). 보기 넓히기 동안 renderer 가 가상 캔버스 크기를 넘긴다. 빛판 한 칸의 크기(k)는
   * resize 의 것을 그대로 쓰고(빛 그림을 다시 굽지 않게), 모자라면 빛판만 키운다
   */
  fitTo(deviceW: number, deviceH: number): void {
    this.uw = Math.max(2, Math.round(deviceW * this.k));
    this.uh = Math.max(2, Math.round(deviceH * this.k));
    if (this.uw > this.canvas.width || this.uh > this.canvas.height) {
      this.canvas.width = Math.max(this.uw, this.canvas.width);
      this.canvas.height = Math.max(this.uh, this.canvas.height);
    }
  }

  setAmbient(ambient: Ambient): void {
    if (ambient.night === this.night && ambient.depth === this.depth) return;
    this.night = ambient.night;
    this.depth = ambient.depth;
    this.dark = darknessOf(ambient.night, ambient.depth);
  }

  /** 프레임의 시작: 어둠을 깐다. dawn = 싸움터의 거짓 새벽 0..1 */
  begin(cam: Camera, dawn: number): void {
    const g = this.g;
    this.s = cam.scale * this.k;
    this.tx = cam.tx * this.k;
    this.ty = cam.ty * this.k;
    this.count = 0;
    let base = this.dark;
    // 거짓 새벽이 차오르면 어둠 자체가 누렇게 걷힌다 (바탕을 자주 굽지 않게 40단계로 끊는다)
    const dq = Math.round(clamp01(dawn) * 40) / 40;
    if (dq > 0) base = mix(base, '#fff0c2', dq * 0.82);
    this.base = base;
    if (!this.nightImg || this.nightKey !== base) {
      this.nightImg = bakeNight(this.w, this.h, base);
      this.nightKey = base;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    // 가장자리 어둠이 지금 쓰는 넓이의 가장자리에 오게 (넓히는 동안은 늘여 깐다)
    if (this.uw === this.w && this.uh === this.h) g.drawImage(this.nightImg, 0, 0);
    else g.drawImage(this.nightImg, 0, 0, this.uw, this.uh);
    g.globalCompositeOperation = 'lighter';
  }

  /** 둥근 빛. 월드 좌표, 반지름은 월드 단위, strength 0..1 */
  point(x: number, y: number, r: number, color: Color, strength: number): void {
    if (strength <= 0.01) return;
    const rp = r * this.s;
    // 크기를 계단으로 묶어 그림 수를 줄인다
    const q = rp <= 32 ? 4 : rp <= 128 ? 8 : 16;
    const rq = Math.max(q, Math.round(rp / q) * q);
    const cx = Math.round(x * this.s + this.tx);
    const cy = Math.round(y * this.s + this.ty);
    if (cx + rq < 0 || cy + rq < 0 || cx - rq > this.uw || cy - rq > this.uh) return;
    const g = this.g;
    g.globalAlpha = strength > 1 ? 1 : strength;
    g.drawImage(this.sprite(rq, color), cx - rq, cy - rq);
    this.count++;
  }

  /**
   * 평평한 빛: 장판의 꼴 그대로 바닥이 밝아진다. trace 는 월드 단위로 길을 낸다(beginPath 는 여기서).
   * 돌려준 컨텍스트에 translate/rotate 를 걸어도 된다 — save/restore 로 감싸 준다.
   */
  shape(color: Color, strength: number, evenodd: boolean, trace: (g: CanvasRenderingContext2D) => void): void {
    if (strength <= 0.01) return;
    const g = this.g;
    g.save();
    g.setTransform(this.s, 0, 0, this.s, this.tx, this.ty);
    g.globalAlpha = strength > 1 ? 1 : strength;
    g.fillStyle = color;
    g.beginPath();
    trace(g);
    if (evenodd) g.fill('evenodd');
    else g.fill();
    g.restore();
    this.count++;
  }

  /** 떠다니는 안개: 어둠 속에 옅은 얼룩이 흘러간다 */
  mist(cam: Camera, amount: number, color: Color, time: number): void {
    if (amount < 0.05) return;
    if (!this.mistSprite || this.mistColor !== color) {
      this.mistColor = color;
      const w = Math.round(460 * this.s);
      const h = Math.round(190 * this.s);
      const c = makeCanvas(w, h);
      const sg = c.getContext('2d')!;
      const [r, gg, b] = rgb(color);
      sg.fillStyle = '#000';
      sg.fillRect(0, 0, c.width, c.height);
      sg.translate(c.width / 2, c.height / 2);
      sg.scale(1, h / w);
      const grad = sg.createRadialGradient(0, 0, 0, 0, 0, w / 2);
      grad.addColorStop(0, `rgba(${r},${gg},${b},1)`);
      grad.addColorStop(0.55, `rgba(${r},${gg},${b},0.5)`);
      grad.addColorStop(1, `rgba(${r},${gg},${b},0)`);
      sg.fillStyle = grad;
      sg.beginPath();
      sg.arc(0, 0, w / 2, 0, TAU);
      sg.fill();
      this.mistSprite = c;
    }
    const g = this.g;
    const sp = this.mistSprite;
    const n = Math.max(1, Math.round(amount * 4));
    // 월드에 붙박인 격자 위를 천천히 흐른다. 화면 밖으로 나가면 반대쪽에서 돌아온다
    const spanX = cam.viewW + 520;
    const spanY = cam.viewH + 240;
    g.globalAlpha = 0.16 + amount * 0.14;
    for (let i = 0; i < n; i++) {
      const wx = i * 437.3 + time * (9 + i * 3.1);
      const wy = i * 291.7 + Math.sin(time * 0.11 + i * 2.2) * 40;
      const lx = ((((wx - cam.view.x0) % spanX) + spanX) % spanX) - 260 + cam.view.x0;
      const ly = ((((wy - cam.view.y0) % spanY) + spanY) % spanY) - 120 + cam.view.y0;
      g.drawImage(sp, Math.round(lx * this.s + this.tx - sp.width / 2), Math.round(ly * this.s + this.ty - sp.height / 2));
    }
  }

  /** 잠깐 켜졌다 꺼지는 빛을 더한다 */
  pulse(x: number, y: number, r: number, color: Color, strength: number, seconds: number): void {
    if (this.pulses.length >= PULSE_MAX) this.pulses.shift();
    this.pulses.push({ x, y, r, color, strength, t: 0, life: Math.max(0.03, seconds) });
  }

  /** 켜져 있는 순간 빛들을 찍고 시간을 보낸다 */
  drawPulses(dt: number): void {
    const ps = this.pulses;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i]!;
      p.t += dt;
      const k = 1 - p.t / p.life;
      if (k <= 0) {
        ps[i] = ps[ps.length - 1]!;
        ps.pop();
        continue;
      }
      this.point(p.x, p.y, p.r * (0.85 + 0.15 * k), p.color, p.strength * k * k);
    }
  }

  clearPulses(): void {
    this.pulses.length = 0;
  }

  /** 프레임의 끝: 그린 화면에 곱한다. main 의 변환은 단위행렬이어야 한다 */
  composite(main: CanvasRenderingContext2D, deviceW: number, deviceH: number): void {
    this.g.globalCompositeOperation = 'source-over';
    this.g.globalAlpha = 1;
    main.globalCompositeOperation = 'multiply';
    main.imageSmoothingEnabled = false;
    main.drawImage(this.canvas, 0, 0, this.uw, this.uh, 0, 0, deviceW, deviceH);
    main.imageSmoothingEnabled = true;
    main.globalCompositeOperation = 'source-over';
  }

  /** 지금 어둠의 색 (진단용) */
  get darkness(): Color {
    return this.base;
  }

  private sprite(rq: number, color: Color): HTMLCanvasElement {
    const key = `${color}|${rq}`;
    let c = this.sprites.get(key);
    if (c) return c;
    c = makeCanvas(rq * 2, rq * 2);
    const g = c.getContext('2d', { alpha: false })!;
    const [r, gg, b] = rgb(color);
    g.fillStyle = '#000';
    g.fillRect(0, 0, rq * 2, rq * 2);
    const grad = g.createRadialGradient(rq, rq, 0, rq, rq, rq);
    // 가운데는 넉넉히 밝고, 바깥 절반에서 천천히 스러진다
    const stops: Array<[number, number]> = [
      [0, 1],
      [0.22, 0.94],
      [0.42, 0.7],
      [0.6, 0.42],
      [0.78, 0.18],
      [0.9, 0.06],
      [1, 0],
    ];
    for (const [t, a] of stops) grad.addColorStop(t, `rgb(${Math.round(r * a)},${Math.round(gg * a)},${Math.round(b * a)})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, rq * 2, rq * 2);
    this.sprites.set(key, c);
    if (this.sprites.size > 160) {
      const first = this.sprites.keys().next().value;
      if (first !== undefined) this.sprites.delete(first);
    }
    return c;
  }
}

/**
 * 어둠의 바탕 그림: 어둠의 색 위에 가장자리 어둠과 종이결(섬유·티)을 미리 얹어 둔다.
 * 빛판에 깔리므로 화면에 곱해질 때 같이 묻어 나온다 — 화면 전체를 한 번 더 덮는 일이 없다.
 * 결은 화면에 붙박여 있다(찍힌 종이를 들여다보는 느낌).
 */
function bakeNight(w: number, h: number, base: Color): HTMLCanvasElement {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d', { alpha: false })!;
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  // 가장자리 어둠
  g.save();
  g.translate(w / 2, h / 2);
  g.scale(1, h / w);
  const R = Math.hypot(w / 2, w / 2);
  const v = g.createRadialGradient(0, 0, R * 0.55, 0, 0, R);
  v.addColorStop(0, 'rgba(6,7,14,0)');
  v.addColorStop(0.6, 'rgba(6,7,14,0.2)');
  v.addColorStop(1, 'rgba(6,7,14,0.56)');
  g.fillStyle = v;
  g.fillRect(-w / 2, -w / 2, w, w);
  g.restore();

  // 결: 값싼 고정 난수 (화면마다 같은 무늬여도 된다)
  let seed = 0x9e3779b9;
  const rnd = (): number => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const area = w * h;
  const fibres = Math.round(area / 5200);
  g.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    g.strokeStyle = pass === 0 ? 'rgba(255,255,255,0.1)' : 'rgba(3,3,8,0.13)';
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i < fibres; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const a = rnd() * TAU;
      const len = 6 + rnd() * 22;
      const bend = (rnd() - 0.5) * len * 0.8;
      const ex = x + Math.cos(a) * len;
      const ey = y + Math.sin(a) * len;
      g.moveTo(x, y);
      g.quadraticCurveTo((x + ex) / 2 - Math.sin(a) * bend, (y + ey) / 2 + Math.cos(a) * bend, ex, ey);
    }
    g.stroke();
  }
  const specks = Math.round(area / 260);
  for (let pass = 0; pass < 2; pass++) {
    g.fillStyle = pass === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(3,3,8,0.13)';
    g.beginPath();
    for (let i = 0; i < specks; i++) g.rect(Math.floor(rnd() * w), Math.floor(rnd() * h), 1, 1);
    g.fill();
  }
  return c;
}

/**
 * 거짓 새벽이 가장자리에서 밀려드는 빛. 더하기로 얹는다(가운데는 비어 있다).
 * 크기가 바뀔 때 한 번 굽는다.
 */
export function bakeDawnEdge(w: number, h: number): HTMLCanvasElement {
  const c = makeCanvas(w, h);
  const g = c.getContext('2d', { alpha: false })!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.save();
  g.translate(w / 2, h / 2);
  g.scale(1, h / w);
  const R = Math.hypot(w / 2, w / 2);
  const [r, gg, b] = rgb(P.dawn);
  const v = g.createRadialGradient(0, 0, R * 0.34, 0, 0, R);
  v.addColorStop(0, 'rgb(0,0,0)');
  v.addColorStop(0.5, `rgb(${Math.round(r * 0.2)},${Math.round(gg * 0.2)},${Math.round(b * 0.2)})`);
  v.addColorStop(0.8, `rgb(${Math.round(r * 0.62)},${Math.round(gg * 0.62)},${Math.round(b * 0.62)})`);
  v.addColorStop(1, `rgb(${r},${gg},${b})`);
  g.fillStyle = v;
  g.fillRect(-w / 2, -w / 2, w, w);
  g.restore();
  return c;
}
