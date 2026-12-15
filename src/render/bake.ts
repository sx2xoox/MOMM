/**
 * 구운 스프라이트 창고.
 *
 * 닭은 수백 마리가 나온다. 매 프레임 리그를 그리지 않고, (생김새 × 동작 × 장) 마다 한 번 그려 둔 그림을 찍는다.
 *  - 처음 쓰일 때 굽는다. prewarm 은 한가한 틈에 조금씩(한 번에 6ms 이하) 미리 굽는다.
 *  - 구운 장은 빈 가장자리를 잘라 낸다 — 메모리도, 찍는 넓이도 줄어든다.
 *  - 다 합쳐 maxBytes(기본 96MB)를 넘으면 오래 안 쓴 장부터 버린다.
 *  - size > 96 인 닭(우두머리)은 굽지 않는다. 생김새마다 캔버스 한 장을 두고 (동작, 장)이 바뀔 때만 다시 그린다.
 *
 * pixelRatio = 월드 단위 하나가 몇 픽셀인가(카메라 배율 × 기기 배율). 렌더러가 같은 배율로, 픽셀에 맞춰 찍으면
 * 구운 그림이 1:1 로 놓여 흐려지지 않는다.
 */
import { drawBullet, bulletReach } from './bullets';
import type { Anim, BulletLook, ChickenLook } from './look';
import { P } from './palette';
import type { G, SpriteBank, SpriteFrame } from './rigs/api';
import { ANIMS, ANIM_FRAMES, animFrame, chickenBounds, drawChicken, frameTime, lookKey } from './rigs/chicken';
import { hitFlash } from './rigs/chicken/rc';

/** 이보다 큰 닭은 굽지 않는다 */
export const BAKE_MAX_SIZE = 96;

export interface SpriteBankOptions {
  /** "굵은 탄" 설정: 닭의 탄에 흰 테를 더한다 */
  boldBullets?: boolean;
  /** 구운 닭 그림의 메모리 한도(바이트). 기본 96MB */
  maxBytes?: number;
}

export interface BankStats {
  /** 구워 둔 닭 장 수 */
  frames: number;
  /** 구워 둔 닭 그림의 크기(바이트, RGBA) */
  bytes: number;
  /** 지금까지 구운 횟수 */
  bakes: number;
  /** 한도 때문에 버린 횟수 */
  evictions: number;
  /** 어림한 네모가 모자라 넓혀서 다시 구운 횟수. 0 이 아니면 chicken/bounds.ts 를 다시 재야 한다 */
  regrows: number;
  /** 탄 그림 수 */
  bullets: number;
  /** 우두머리용 캔버스 수 */
  live: number;
}

export interface ChickenSpriteBank extends SpriteBank {
  readonly pixelRatio: number;
  stats(): BankStats;
  /** 설정이 바뀌면 부른다. 탄 그림을 다시 굽는다 */
  setBoldBullets(on: boolean): void;
}

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;

function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function context(c: AnyCanvas, readback = false): G {
  const g = (c as HTMLCanvasElement).getContext('2d', readback ? { willReadFrequently: true } : undefined) as G | null;
  if (!g) throw new Error('2d context unavailable');
  return g;
}

interface Baked extends SpriteFrame {
  bytes: number;
  used: number;
}

/** 우두머리의 한 장: 캔버스째로 들고 있다가 같은 (동작, 장, 번쩍임)이 다시 오면 그대로 내준다 */
interface LiveCel extends SpriteFrame {
  canvas: AnyCanvas;
  g: G;
  shown: string;
  used: number;
}

interface LiveSlot {
  cels: LiveCel[];
  /** 이 생김새에 둘 수 있는 장 수 (캔버스 크기에 따라 정한다) */
  keep: number;
  /** 캔버스 크기(픽셀)와 원점 */
  pw: number;
  ph: number;
  ox: number;
  oy: number;
}

/** 우두머리 한 생김새의 장들에 쓰는 메모리 한도. 걷기 한 바퀴(8장)가 들어가면 걸을 때 다시 그리지 않는다 */
const LIVE_BYTES = 28 * 1024 * 1024;
const LIVE_KEEP_MAX = 12;

const ANIM_INDEX: Record<Anim, number> = Object.fromEntries(ANIMS.map((a, i) => [a, i])) as Record<Anim, number>;

/** 미리 구워 둘 동작. 나머지(울음·날기·땅파기)는 쓰는 닭만 쓰므로 처음 쓰일 때 굽는다 */
const PREWARM_ANIMS: readonly Anim[] = ['walk', 'idle', 'windup', 'attack', 'hurt', 'spawn', 'stun'];

const PAD = 2;
/** 피격 번쩍임의 흰색 */
const FLASH_WHITE = P.white;

/**
 * 번쩍임 장을 구운 장의 흰 실루엣으로 만들어도 되는가: 기운 없는 보통 닭(번쩍임을 다 섞는 닭)만.
 * 우두머리 · 곁닭(짝 · 마디 · 곁알 · 뚜껑잡이)은 옅게 번쩍이며 먹선을 지키고, 전조(windup) 중에는 번쩍이지 않는다
 */
export function whiteOut(look: ChickenLook, anim: Anim, flash: boolean): boolean {
  return flash && !look.aura && hitFlash(look, anim, 1) >= 1;
}
/** 우두머리 캔버스에 두르는 여유(size 의 몇 배). 굽지 않으니 잘려도 알아챌 길이 없어 넉넉히 둔다 */
const LIVE_MARGIN = 0.2;

export function createSpriteBank(pixelRatio: number, opts: SpriteBankOptions = {}): ChickenSpriteBank {
  const ratio = pixelRatio > 0 ? pixelRatio : 1;
  const maxBytes = opts.maxBytes ?? 96 * 1024 * 1024;
  let bold = opts.boldBullets === true;

  /** 생김새 이름표 → 그 생김새의 장들. slot = 동작·장·번쩍임 */
  const looks = new Map<string, Map<number, Baked>>();
  /** 같은 객체로 다시 물으면 이름표를 만들지 않고 바로 찾는다 */
  const byObject = new WeakMap<ChickenLook, Map<number, Baked>>();
  const live = new Map<string, LiveSlot>();
  const bullets = new Map<string, SpriteFrame>();
  let bytes = 0;
  let frames = 0;
  let bakes = 0;
  let regrows = 0;
  let evictions = 0;
  let clock = 0;

  let scratch: AnyCanvas | null = null;
  let sg: G | null = null;

  function scratchFor(w: number, h: number): G {
    if (!scratch || !sg || scratch.width < w || scratch.height < h) {
      scratch = makeCanvas(Math.max(w, scratch?.width ?? 0, 64), Math.max(h, scratch?.height ?? 0, 64));
      sg = context(scratch, true);
    }
    return sg;
  }

  function framesOf(look: ChickenLook): Map<number, Baked> {
    let set = byObject.get(look);
    if (set) return set;
    const key = lookKey(look);
    set = looks.get(key);
    if (!set) {
      set = new Map();
      looks.set(key, set);
    }
    byObject.set(look, set);
    return set;
  }

  /** 빈 가장자리를 뺀 네모. 아무것도 없으면 null */
  function trim(g: G, w: number, h: number): [number, number, number, number] | null {
    const px = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer);
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let first = -1;
      let last = -1;
      for (let x = 0; x < w; x++) {
        // 알파가 거의 없는 번짐 끝은 버린다
        if (px[row + x]! >>> 24 > 6) {
          if (first < 0) first = x;
          last = x;
        }
      }
      if (first >= 0) {
        if (first < x0) x0 = first;
        if (last > x1) x1 = last;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
    return x1 < 0 ? null : [x0, y0, x1, y1];
  }

  /** 긁어 둔 그림을 제 크기 캔버스로 옮긴다. 되면 ImageBitmap 으로(버릴 때 바로 메모리를 돌려준다) */
  function lift(src: AnyCanvas, x: number, y: number, w: number, h: number): CanvasImageSource {
    const out = makeCanvas(w, h);
    context(out).drawImage(src, x, y, w, h, 0, 0, w, h);
    if (typeof OffscreenCanvas !== 'undefined' && out instanceof OffscreenCanvas) return out.transferToImageBitmap();
    return out;
  }

  function bake(look: ChickenLook, anim: Anim, frame: number, flash: boolean, slot: number, set: Map<number, Baked>): Baked {
    const b = chickenBounds(look, anim);
    // 기운 없는 보통 닭의 흰 실루엣은 이미 구운 장을 하얗게 덮어 만든다(리그를 다시 돌리지 않는다).
    // 우두머리 · 곁닭은 옅게만 밝아지고 먹선이 남으니 리그로 다시 그린다
    const plain = whiteOut(look, anim, flash) ? set.get(slot - 1) : undefined;
    let grow = 0;
    for (;;) {
      const extra = Math.ceil(grow * look.size * ratio);
      const ox = Math.ceil(-b.x0 * ratio) + PAD + extra;
      const oy = Math.ceil(-b.y0 * ratio) + PAD + extra;
      const w = ox + Math.ceil(b.x1 * ratio) + PAD + extra;
      const h = oy + Math.ceil(b.y1 * ratio) + PAD + extra;
      const g = scratchFor(w, h);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      if (plain) {
        const px = ox - Math.round(plain.ax * ratio);
        const py = oy - Math.round(plain.ay * ratio);
        g.drawImage(plain.img, px, py);
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = FLASH_WHITE;
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'source-over';
      } else {
        g.setTransform(ratio, 0, 0, ratio, ox, oy);
        drawChicken(g, look, { anim, t: frameTime(look, anim, frame), facing: 1, flash: flash ? 1 : 0 });
        g.setTransform(1, 0, 0, 1, 0, 0);
      }

      const box = trim(g, w, h);
      // 그림이 가장자리에 닿았다 = 어림한 네모가 모자랐다. 잘린 닭을 내보내느니 넓혀서 다시 굽는다
      if (box && grow < 3 && (box[0] <= 0 || box[1] <= 0 || box[2] >= w - 1 || box[3] >= h - 1)) {
        grow = grow === 0 ? 0.5 : grow * 2;
        regrows++;
        continue;
      }
      bakes++;
      const used = ++clock;
      if (!box) {
        // 빈 장(완전히 묻힌 순간 등): 1픽셀짜리 투명 그림
        const img = lift(scratch!, 0, 0, 1, 1);
        return { img, w: 1 / ratio, h: 1 / ratio, ax: 0, ay: 0, bytes: 4, used };
      }
      const [x0, y0, x1, y1] = box;
      const cw = x1 - x0 + 1;
      const ch = y1 - y0 + 1;
      return {
        img: lift(scratch!, x0, y0, cw, ch),
        w: cw / ratio,
        h: ch / ratio,
        ax: (ox - x0) / ratio,
        ay: (oy - y0) / ratio,
        bytes: cw * ch * 4,
        used,
      };
    }
  }

  function discard(f: Baked): void {
    const img = f.img as { close?: () => void };
    if (typeof img.close === 'function') img.close();
  }

  /** 한도를 넘으면 오래 안 쓴 장부터 한도의 80% 까지 버린다 */
  function evict(): void {
    if (bytes <= maxBytes) return;
    const all: { set: Map<number, Baked>; slot: number; f: Baked }[] = [];
    for (const set of looks.values()) for (const [slot, f] of set) all.push({ set, slot, f });
    all.sort((a, b) => a.f.used - b.f.used);
    const target = maxBytes * 0.8;
    for (const e of all) {
      if (bytes <= target) break;
      // 이번 프레임에 쓴 장은 건드리지 않는다
      if (e.f.used >= clock - 1) break;
      e.set.delete(e.slot);
      bytes -= e.f.bytes;
      frames--;
      evictions++;
      discard(e.f);
    }
    for (const [key, set] of looks) if (set.size === 0) looks.delete(key);
  }

  function baked(look: ChickenLook, anim: Anim, frame: number, flash: boolean): Baked {
    const set = framesOf(look);
    const slot = (ANIM_INDEX[anim] * 16 + frame) * 2 + (flash ? 1 : 0);
    let f = set.get(slot);
    if (f) {
      f.used = ++clock;
      return f;
    }
    if (whiteOut(look, anim, flash) && !set.has(slot - 1)) baked(look, anim, frame, false);
    f = bake(look, anim, frame, flash, slot, set);
    set.set(slot, f);
    // 버려진 뒤 다시 찾아온 생김새가 빈 묶음을 들고 있을 수 있다
    const key = lookKey(look);
    if (looks.get(key) !== set) looks.set(key, set);
    bytes += f.bytes;
    frames++;
    evict();
    return f;
  }

  /** 우두머리: 생김새마다 캔버스 한 장 */
  function liveFrame(look: ChickenLook, anim: Anim, frame: number, flash: boolean, left: boolean): SpriteFrame {
    const key = lookKey(look);
    let s = live.get(key);
    if (!s) {
      const b = chickenBounds(look);
      const more = Math.ceil(LIVE_MARGIN * look.size * ratio) + PAD;
      const ox = Math.ceil(-b.x0 * ratio) + more;
      const oy = Math.ceil(-b.y0 * ratio) + more;
      const pw = ox + Math.ceil(b.x1 * ratio) + more;
      const ph = oy + Math.ceil(b.y1 * ratio) + more;
      s = { cels: [], keep: Math.max(1, Math.min(LIVE_KEEP_MAX, Math.floor(LIVE_BYTES / (pw * ph * 4)))), pw, ph, ox, oy };
      live.set(key, s);
    }
    // 왼쪽을 보는 장은 뒤집어서 그려 둔다: 큰 그림을 찍을 때마다 뒤집으면 그 한 번이 닭 백 마리 값이다
    const want = `${anim}:${frame}:${flash ? 1 : 0}:${left ? 1 : 0}`;
    let cel: LiveCel | undefined;
    let oldest: LiveCel | undefined;
    for (let i = 0; i < s.cels.length; i++) {
      const c = s.cels[i]!;
      if (c.shown === want) {
        cel = c;
        break;
      }
      if (!oldest || c.used < oldest.used) oldest = c;
    }
    if (cel) {
      cel.used = ++clock;
      return cel;
    }
    if (s.cels.length < s.keep || !oldest) {
      const canvas = makeCanvas(s.pw, s.ph);
      cel = { canvas, g: context(canvas), img: canvas, w: s.pw / ratio, h: s.ph / ratio, ax: s.ox / ratio, ay: s.oy / ratio, shown: '', used: 0 };
      s.cels.push(cel);
    } else {
      cel = oldest;
    }
    const g = cel.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, s.pw, s.ph);
    const ox = left ? s.pw - s.ox : s.ox;
    g.setTransform(left ? -ratio : ratio, 0, 0, ratio, ox, s.oy);
    drawChicken(g, look, { anim, t: frameTime(look, anim, frame), facing: 1, flash: flash ? 1 : 0 });
    g.setTransform(1, 0, 0, 1, 0, 0);
    cel.ax = ox / ratio;
    cel.flipped = left;
    cel.shown = want;
    cel.used = ++clock;
    return cel;
  }

  function chicken(look: ChickenLook, anim: Anim, t: number, flash = false, facing: 1 | -1 = 1): SpriteFrame {
    const frame = animFrame(look, anim, t);
    // 번쩍임을 섞지 않는 때(우두머리 · 곁닭의 전조와 울음)는 맞지 않은 장 그대로다: 같은 그림을 두 번 굽지 않는다
    if (flash && hitFlash(look, anim, 1) <= 0) flash = false;
    if (look.size > BAKE_MAX_SIZE) return liveFrame(look, anim, frame, flash, facing < 0);
    return baked(look, anim, frame, flash);
  }

  function bullet(look: BulletLook, team: 0 | 1, radius: number): SpriteFrame {
    // 반지름은 0.25 단위로 묶는다(재주로 커지는 탄이 장을 끝없이 늘리지 않게)
    const r = Math.max(0.5, Math.round(radius * 4) / 4);
    const key = `${lookKey(look)}|${team}|${r}|${bold ? 1 : 0}`;
    let f = bullets.get(key);
    if (f) return f;
    const reach = bulletReach(look, team, r, bold);
    const half = Math.ceil(reach * ratio) + 1;
    const size = half * 2;
    const g = scratchFor(size, size);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size, size);
    g.setTransform(ratio, 0, 0, ratio, half, half);
    drawBullet(g, look, team, r, bold);
    g.setTransform(1, 0, 0, 1, 0, 0);
    f = { img: lift(scratch!, 0, 0, size, size), w: size / ratio, h: size / ratio, ax: half / ratio, ay: half / ratio };
    bullets.set(key, f);
    return f;
  }

  function prewarm(list: readonly ChickenLook[]): Promise<void> {
    const jobs: [ChickenLook, Anim, number][] = [];
    const seen = new Set<string>();
    for (const look of list) {
      if (look.size > BAKE_MAX_SIZE) continue;
      const key = lookKey(look);
      if (seen.has(key)) continue;
      seen.add(key);
      for (const anim of PREWARM_ANIMS) for (let i = 0; i < ANIM_FRAMES[anim]; i++) jobs.push([look, anim, i]);
    }
    if (jobs.length === 0) return Promise.resolve();
    const now = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);
    const later = (fn: () => void): void => {
      const idle = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      if (typeof idle === 'function') idle(fn, { timeout: 80 });
      else setTimeout(fn, 0);
    };
    return new Promise((resolve) => {
      let i = 0;
      const slice = (): void => {
        const start = now();
        // 3.5ms 가 지나면 새 장을 시작하지 않는다: 마지막 장(보통 1~2.5ms)을 더해도 6ms 안쪽이다
        while (i < jobs.length && now() - start < 3.5) {
          const [look, anim, frame] = jobs[i++]!;
          baked(look, anim, frame, false);
        }
        if (i < jobs.length) later(slice);
        else resolve();
      };
      later(slice);
    });
  }

  function dropBullets(): void {
    for (const f of bullets.values()) discard(f as Baked);
    bullets.clear();
  }

  function clear(): void {
    for (const set of looks.values()) for (const f of set.values()) discard(f);
    for (const set of looks.values()) set.clear();
    looks.clear();
    live.clear();
    dropBullets();
    bytes = 0;
    frames = 0;
  }

  return {
    pixelRatio: ratio,
    chicken,
    bullet,
    prewarm,
    clear,
    stats: () => ({ frames, bytes, bakes, evictions, regrows, bullets: bullets.size, live: live.size }),
    setBoldBullets(on: boolean): void {
      if (on === bold) return;
      bold = on;
      dropBullets();
    },
  };
}
