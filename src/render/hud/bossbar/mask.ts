/**
 * 구운 그림 한 장을 기기 픽셀 열마다 다른 짙기로 한 번에 찍는다 (젖은 먹이 마르는 정도, 덧칠의 붓머리).
 * 조각조각 나눠 찍으면 조각마다 짙기가 계단지고 이음매에 선이 선다. 그래서:
 *   열마다의 짙기를 1px 높이의 띠(ramp)에 적고 → 그림을 덧그림(buf)에 옮긴 뒤 띠를 세로로 늘여 destination-in 으로 깎고 → 한 번 찍는다.
 * 덧그림과 띠는 그림 크기가 바뀔 때만 새로 만든다 (프레임마다 새 객체를 만들지 않는다).
 */
import type { Tex } from './bake';

type G2 = CanvasRenderingContext2D;

export class ColumnMask {
  private buf: HTMLCanvasElement | null = null;
  private bg: G2 | null = null;
  private ramp: HTMLCanvasElement | null = null;
  private rg: G2 | null = null;
  private data: ImageData | null = null;
  private T: Tex | null = null;
  /** 기기 픽셀 / CSS 픽셀 */
  private k = 1;
  /** 이번에 채운 열 (기기 픽셀, i1 은 넘지 않는다) */
  i0 = 0;
  i1 = 0;

  /**
   * 그림 T 의 CSS x0..x1 을 쓰겠다. 채울 열이 없으면 false.
   * 다음에 col(i) 로 열의 가운데 자리를 얻어 set(i, a) 로 짙기를 적고 finish() 한다
   */
  begin(T: Tex, x0: number, x1: number): boolean {
    if (T.w <= 0) return false;
    const c = T.c;
    if (this.buf === null || this.buf.width !== c.width || this.buf.height !== c.height) {
      this.buf = document.createElement('canvas');
      this.buf.width = c.width;
      this.buf.height = c.height;
      this.bg = this.buf.getContext('2d')!;
      this.bg.imageSmoothingEnabled = false;
      this.ramp = document.createElement('canvas');
      this.ramp.width = c.width;
      this.ramp.height = 1;
      this.rg = this.ramp.getContext('2d')!;
      this.data = this.rg.createImageData(c.width, 1);
    }
    this.T = T;
    this.k = c.width / T.w;
    this.i0 = Math.max(0, Math.floor((x0 - T.x) * this.k));
    this.i1 = Math.min(c.width, Math.ceil((x1 - T.x) * this.k));
    return this.i1 > this.i0;
  }

  /** 열 i 의 가운데 (CSS x) */
  col(i: number): number {
    return this.T!.x + (i + 0.5) / this.k;
  }

  set(i: number, a: number): void {
    this.data!.data[i * 4 + 3] = a <= 0 ? 0 : a >= 1 ? 255 : Math.round(a * 255);
  }

  finish(): void {
    const T = this.T!;
    const bg = this.bg!;
    const w = this.i1 - this.i0;
    const h = T.c.height;
    this.rg!.putImageData(this.data!, 0, 0, this.i0, 0, w, 1);
    bg.globalCompositeOperation = 'copy';
    bg.drawImage(T.c, this.i0, 0, w, h, this.i0, 0, w, h);
    bg.globalCompositeOperation = 'destination-in';
    bg.drawImage(this.ramp!, this.i0, 0, w, 1, this.i0, 0, w, h);
    bg.globalCompositeOperation = 'source-over';
  }

  /** 깎아 둔 그림의 CSS x0..x1 (채운 열 안에서) 을 찍는다. 열의 경계에서 자르므로 이웃한 찍기와 겹치지 않는다 */
  blit(g: G2, x0: number, x1: number): void {
    const T = this.T;
    if (T === null) return;
    const a = Math.max(this.i0, Math.round((x0 - T.x) * this.k));
    const b = Math.min(this.i1, Math.round((x1 - T.x) * this.k));
    if (b <= a) return;
    g.drawImage(this.buf!, a, 0, b - a, T.c.height, T.x + a / this.k, T.y, (b - a) / this.k, T.h);
  }
}
