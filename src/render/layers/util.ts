/**
 * 층들이 함께 쓰는 작은 도구: 캔버스 만들기, 뒤집은 그림·돌린 그림·그림자 창고.
 *
 * 왜 창고가 여럿인가: 변환(뒤집기·회전·확대)이 걸린 drawImage 는 GPU 가 없는 기기에서
 * 정수 자리에 그대로 찍는 것보다 5~14배 느리다. 그래서 뒤집은 닭과 돌린 탄을 한 번만 만들어 두고
 * 그다음부터는 정수 자리에 그대로 찍는다.
 */
import { TAU } from '@/core/math';
import type { SpriteFrame } from '../rigs/api';

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** 한 번 그려 두고 찍기만 하는 그림 */
export type Sprite = HTMLCanvasElement | ImageBitmap;

/**
 * 다 그린 캔버스를 찍기 좋은 그림으로 굳힌다. 캔버스를 그대로 찍으면 찍을 때마다 브라우저가 "지금 내용"을
 * 확인하느라 굳힌 그림(ImageBitmap)의 두 배쯤 든다 — 한 프레임에 천 번 가까이 찍으므로 그 차이가 몇 ms 다.
 * 굳힌 뒤에는 고칠 수 없다. 내용이 바뀌는 캔버스(셀, 빛판)는 굳히지 않는다.
 */
export function freeze(c: HTMLCanvasElement): Sprite {
  if (typeof OffscreenCanvas === 'undefined') return c;
  const o = new OffscreenCanvas(c.width, c.height);
  const g = o.getContext('2d');
  if (!g) return c;
  g.drawImage(c, 0, 0);
  return o.transferToImageBitmap();
}

/** 굳힌 그림을 버릴 때: 메모리를 바로 돌려준다 */
export function release(img: Sprite | undefined): void {
  if (img && 'close' in img) img.close();
}

export const imgW = (img: CanvasImageSource): number => (img as { width: number }).width;
export const imgH = (img: CanvasImageSource): number => (img as { height: number }).height;

/** 좌우로 뒤집은 그림. 오래된 것부터 버린다 */
export class FlipCache {
  private map = new Map<CanvasImageSource, Sprite>();
  private pixels = 0;

  constructor(private budget = 9_000_000) {}

  get(img: CanvasImageSource): Sprite {
    const had = this.map.get(img);
    if (had) return had;
    const w = imgW(img);
    const h = imgH(img);
    const c = makeCanvas(w, h);
    const g = c.getContext('2d')!;
    g.setTransform(-1, 0, 0, 1, w, 0);
    g.drawImage(img, 0, 0);
    const out = freeze(c);
    this.map.set(img, out);
    this.pixels += w * h;
    if (this.pixels > this.budget) {
      for (const [k, v] of this.map) {
        if (this.pixels <= this.budget * 0.8 || v === out) break;
        this.pixels -= v.width * v.height;
        this.map.delete(k);
        release(v);
      }
    }
    return out;
  }

  clear(): void {
    for (const v of this.map.values()) release(v);
    this.map.clear();
    this.pixels = 0;
  }
}

interface RotSet {
  steps: number;
  /** 돌린 그림의 반쪽 크기(픽셀). 중심이 원점이다 */
  half: number;
  frames: Array<Sprite | undefined>;
}

/** 각도별로 미리 돌려 둔 탄 그림 */
export class RotCache {
  private map = new Map<CanvasImageSource, RotSet>();

  /**
   * frame 을 angle 만큼 돌린 그림. pxPerUnit = 지금 화면 배율.
   * 돌려준 그림은 (원점 x − half, 원점 y − half) 에 찍는다.
   */
  get(frame: SpriteFrame, angle: number, pxPerUnit: number): Readonly<{ img: Sprite; half: number }> {
    let set = this.map.get(frame.img);
    if (!set) {
      const w = frame.w * pxPerUnit;
      const h = frame.h * pxPerUnit;
      const ax = frame.ax * pxPerUnit;
      const ay = frame.ay * pxPerUnit;
      // 원점에서 가장 먼 모서리까지
      const half = Math.ceil(Math.hypot(Math.max(ax, w - ax), Math.max(ay, h - ay))) + 1;
      set = { steps: half > 22 ? 64 : 32, half, frames: [] };
      this.map.set(frame.img, set);
    }
    const n = set.steps;
    let step = Math.round((angle / TAU) * n) % n;
    if (step < 0) step += n;
    let img = set.frames[step];
    if (!img) {
      const c = makeCanvas(set.half * 2, set.half * 2);
      const g = c.getContext('2d')!;
      const a = (step / n) * TAU;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      g.setTransform(cs, sn, -sn, cs, set.half, set.half);
      g.drawImage(frame.img, -frame.ax * pxPerUnit, -frame.ay * pxPerUnit, frame.w * pxPerUnit, frame.h * pxPerUnit);
      img = freeze(c);
      set.frames[step] = img;
    }
    // 프레임마다 수백 번 불리므로 돌려줄 것을 새로 만들지 않는다
    this.out.img = img;
    this.out.half = set.half;
    return this.out;
  }

  private out: { img: Sprite; half: number } = { img: null as unknown as Sprite, half: 0 };

  clear(): void {
    for (const set of this.map.values()) for (const f of set.frames) release(f);
    this.map.clear();
  }
}

/** 바닥 그림자: 납작한 타원 두 겹. 반지름(픽셀)별로 한 장씩 */
export class ShadowCache {
  private map = new Map<number, Sprite>();

  /** rx = 가로 반지름(기기 픽셀). 돌려준 그림은 (x − w/2, y − h/2) 에 찍는다 */
  get(rx: number): Sprite {
    const key = Math.max(2, Math.round(rx / 2) * 2);
    const had = this.map.get(key);
    if (had) return had;
    const ry = Math.max(1.5, key * 0.4);
    const c = makeCanvas(key * 2 + 4, Math.ceil(ry) * 2 + 4);
    const g = c.getContext('2d')!;
    const cx = c.width / 2;
    const cy = c.height / 2;
    g.fillStyle = 'rgba(4,4,10,0.2)';
    g.beginPath();
    g.ellipse(cx, cy, key, ry, 0, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(4,4,10,0.26)';
    g.beginPath();
    g.ellipse(cx, cy, key * 0.72, ry * 0.68, 0, 0, TAU);
    g.fill();
    const out = freeze(c);
    this.map.set(key, out);
    return out;
  }

  clear(): void {
    for (const v of this.map.values()) release(v);
    this.map.clear();
  }
}

/** 정수 해시 → 0..1. 개체마다 다른 박자를 줄 때 */
export function idPhase(id: number): number {
  let n = Math.imul(id | 0, 0x9e3779b1);
  n ^= n >>> 15;
  n = Math.imul(n, 0x85ebca6b);
  n ^= n >>> 13;
  return (n >>> 0) / 4294967296;
}
