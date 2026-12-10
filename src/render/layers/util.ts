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

export const imgW = (img: CanvasImageSource): number => (img as { width: number }).width;
export const imgH = (img: CanvasImageSource): number => (img as { height: number }).height;

/** 좌우로 뒤집은 그림. 오래된 것부터 버린다 */
export class FlipCache {
  private map = new Map<CanvasImageSource, HTMLCanvasElement>();
  private pixels = 0;

  constructor(private budget = 9_000_000) {}

  get(img: CanvasImageSource): HTMLCanvasElement {
    let c = this.map.get(img);
    if (c) return c;
    const w = imgW(img);
    const h = imgH(img);
    c = makeCanvas(w, h);
    const g = c.getContext('2d')!;
    g.setTransform(-1, 0, 0, 1, w, 0);
    g.drawImage(img, 0, 0);
    this.map.set(img, c);
    this.pixels += w * h;
    if (this.pixels > this.budget) {
      for (const [k, v] of this.map) {
        if (this.pixels <= this.budget * 0.8) break;
        this.pixels -= v.width * v.height;
        this.map.delete(k);
      }
    }
    return c;
  }

  clear(): void {
    this.map.clear();
    this.pixels = 0;
  }
}

interface RotSet {
  steps: number;
  /** 돌린 그림의 반쪽 크기(픽셀). 중심이 원점이다 */
  half: number;
  frames: Array<HTMLCanvasElement | undefined>;
}

/** 각도별로 미리 돌려 둔 탄 그림 */
export class RotCache {
  private map = new Map<CanvasImageSource, RotSet>();

  /**
   * frame 을 angle 만큼 돌린 그림. pxPerUnit = 지금 화면 배율.
   * 돌려준 그림은 (원점 x − half, 원점 y − half) 에 찍는다.
   */
  get(frame: SpriteFrame, angle: number, pxPerUnit: number): { img: HTMLCanvasElement; half: number } {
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
    let c = set.frames[step];
    if (!c) {
      c = makeCanvas(set.half * 2, set.half * 2);
      const g = c.getContext('2d')!;
      const a = (step / n) * TAU;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      g.setTransform(cs, sn, -sn, cs, set.half, set.half);
      g.drawImage(frame.img, -frame.ax * pxPerUnit, -frame.ay * pxPerUnit, frame.w * pxPerUnit, frame.h * pxPerUnit);
      set.frames[step] = c;
    }
    return { img: c, half: set.half };
  }

  clear(): void {
    this.map.clear();
  }
}

/** 바닥 그림자: 납작한 타원 두 겹. 반지름(픽셀)별로 한 장씩 */
export class ShadowCache {
  private map = new Map<number, HTMLCanvasElement>();

  /** rx = 가로 반지름(기기 픽셀). 돌려준 그림은 (x − w/2, y − h/2) 에 찍는다 */
  get(rx: number): HTMLCanvasElement {
    const key = Math.max(2, Math.round(rx / 2) * 2);
    let c = this.map.get(key);
    if (c) return c;
    const ry = Math.max(1.5, key * 0.4);
    c = makeCanvas(key * 2 + 4, Math.ceil(ry) * 2 + 4);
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
    this.map.set(key, c);
    return c;
  }

  clear(): void {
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
