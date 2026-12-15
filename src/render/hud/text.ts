/**
 * 싸움 화면의 글. 캔버스에 쓰는 글은 전부 여기를 거친다.
 *
 * 글꼴 이름은 밖에서 받는다(FontSet) — 화면(ui) 쪽 글꼴을 그대로 꽂으면 된다.
 * 같은 글은 한 번만 그려 두고 다음부터는 그림으로 찍는다. 프레임마다 fillText 를 부르지 않는다.
 */
import type { Color } from '../look';

export interface FontSet {
  /** 제목·큰 숫자 */
  display: string;
  /** 이야기 줄·이름 */
  read: string;
  /** 이름표·작은 글 */
  ui: string;
  /** 줄 맞춰 서는 숫자 */
  num: string;
}

export type FontRole = keyof FontSet;

/** 화면 쪽 글꼴이 없을 때의 기본. src/ui/fonts.ts 와 같은 이름을 먼저 찾는다 */
export const DEFAULT_FONTS: FontSet = {
  display: "'Cheotdak Display', 'Hahmlet', 'Nanum Myeongjo', 'AppleMyungjo', 'Batang', serif",
  read: "'Cheotdak Read', 'Gowun Batang', 'Nanum Myeongjo', 'AppleMyungjo', 'Batang', serif",
  ui: "'Cheotdak UI', 'IBM Plex Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', system-ui, sans-serif",
  num: "'Cheotdak UI', 'IBM Plex Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', system-ui, sans-serif",
};

export interface TextStyle {
  role: FontRole;
  /** 글자 크기 (기기 픽셀) */
  size: number;
  weight: number;
  color: Color;
  /** 먹 테두리. 어두운 싸움 화면 위에 뜨는 글에 두른다 */
  outline?: Color;
  /** 테두리 굵기 (기기 픽셀). 생략하면 크기의 16% */
  outlineWidth?: number;
}

export interface TextSprite {
  img: HTMLCanvasElement;
  /** 글의 너비 (테두리 빼고) */
  w: number;
  /** 그림 왼쪽 위에서 글의 왼쪽·눈높이 가운데까지 */
  ox: number;
  oy: number;
}

const CACHE_CAP = 420;

export class TextPainter {
  /** 그려 둔 글을 버릴 때마다 오른다. 글자 그림을 따로 쥐고 있는 쪽이 이것으로 낡았는지 안다 */
  version = 0;
  private fonts: FontSet;
  private cache = new Map<string, TextSprite>();
  private probe: CanvasRenderingContext2D | null = null;
  private listening = false;

  constructor(fonts?: Partial<FontSet>) {
    this.fonts = { ...DEFAULT_FONTS, ...fonts };
  }

  setFonts(fonts: Partial<FontSet>): void {
    this.fonts = { ...this.fonts, ...fonts };
    this.invalidate();
  }

  family(role: FontRole): string {
    return this.fonts[role];
  }

  /** 그려 둔 글을 버린다 (글꼴이 늦게 올라왔을 때) */
  invalidate(): void {
    this.cache.clear();
    this.version++;
  }

  private listen(): void {
    if (this.listening || typeof document === 'undefined' || !document.fonts) return;
    this.listening = true;
    // 글꼴 파일이 뒤늦게 올라오면 임시 글꼴로 그려 둔 것을 버린다
    document.fonts.addEventListener?.('loadingdone', () => this.invalidate());
  }

  private fontOf(style: TextStyle): string {
    return `${style.weight} ${style.size}px ${this.fonts[style.role]}`;
  }

  sprite(text: string, style: TextStyle): TextSprite {
    const key = `${style.role}|${style.weight}|${style.size}|${style.color}|${style.outline ?? ''}|${style.outlineWidth ?? 0}|${text}`;
    const hit = this.cache.get(key);
    if (hit) return hit;
    this.listen();
    if (!this.probe) this.probe = document.createElement('canvas').getContext('2d')!;
    const font = this.fontOf(style);
    const m = this.probe;
    m.font = font;
    const tm = m.measureText(text);
    const w = Math.ceil(tm.width);
    const ow = style.outline ? (style.outlineWidth ?? Math.max(2, style.size * 0.16)) : 0;
    const pad = Math.ceil(ow) + 1;
    const ascent = Math.ceil(Math.max(tm.fontBoundingBoxAscent ?? 0, tm.actualBoundingBoxAscent ?? 0, style.size * 0.8));
    const descent = Math.ceil(Math.max(tm.fontBoundingBoxDescent ?? 0, tm.actualBoundingBoxDescent ?? 0, style.size * 0.2));
    const img = document.createElement('canvas');
    img.width = Math.max(1, w + pad * 2);
    img.height = Math.max(1, ascent + descent + pad * 2);
    const g = img.getContext('2d')!;
    g.font = font;
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.lineJoin = 'round';
    if (style.outline && ow > 0) {
      g.strokeStyle = style.outline;
      g.lineWidth = ow * 2;
      g.strokeText(text, pad, pad + ascent);
    }
    g.fillStyle = style.color;
    g.fillText(text, pad, pad + ascent);
    // 한글과 숫자의 눈높이 가운데는 글줄에서 크기의 0.36 쯤 위다
    const sp: TextSprite = { img, w, ox: pad, oy: pad + ascent - Math.round(style.size * 0.36) };
    if (this.cache.size >= CACHE_CAP) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(key, sp);
    return sp;
  }

  /** 글의 너비 (기기 픽셀) */
  width(text: string, style: TextStyle): number {
    return this.sprite(text, style).w;
  }

  /**
   * 글을 찍는다. (x, y) = 가로 기준점과 글의 눈높이 가운데 (기기 픽셀).
   * align: 0 = 왼쪽에서 시작, 0.5 = 가운데, 1 = 오른쪽에서 끝. 너비를 돌려준다.
   */
  draw(g: CanvasRenderingContext2D, text: string, x: number, y: number, style: TextStyle, align = 0): number {
    if (text === '') return 0;
    const sp = this.sprite(text, style);
    g.drawImage(sp.img, Math.round(x - sp.w * align) - sp.ox, Math.round(y) - sp.oy);
    return sp.w;
  }
}

/** 수를 천 단위 쉼표 없이 정수로 */
export function intText(v: number): string {
  return String(Math.max(0, Math.round(v)));
}

/** 초 → "1:05" */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}
