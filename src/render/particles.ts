/**
 * 입자. 깃털·먼지·먹방울·불티 — 싸움의 부스러기를 한 통에 담아 굴린다.
 *
 *  - 통은 하나, 자리는 3072개. 배열을 미리 잡아 두고 돌려쓴다(프레임마다 새로 만드는 것이 없다).
 *  - 전부 평평한 꼴이다. 사라질 때는 흐려지지 않고 작아진다.
 *  - 두 층으로 나뉜다. 부스러기(깃털·먼지·껍데기·먹)는 밤의 어둠을 받고, 기운(불티·고리·광선)은 어둠 위에 찍힌다.
 *  - 더하기로 빛나는 것은 불티·불똥·도깨비불 점 셋뿐이다.
 *
 * 깃털·잎·껍데기·재처럼 모양이 있는 것은 각도별로 미리 그려 둔 판(atlas)에서 찍는다 —
 * 프레임마다 길(path)을 내는 것보다 싸고, 깃대와 먹 테두리까지 그릴 수 있다.
 *
 * 좌표: x, y = 바닥 위의 자리(월드 단위), z = 바닥에서의 높이. 화면에는 (x, y − z) 에 찍힌다.
 * 그리기는 기기 픽셀 그대로(단위행렬)에서 한다.
 */
import { TAU } from '@/core/math';
import type { Camera } from './camera';
import type { Color } from './look';
import { P } from './palette';

export const PARTICLE_CAP = 3072;

/** 입자의 종류. LIT_END 앞은 어둠을 받는 부스러기, 뒤는 어둠 위에 찍히는 기운 */
export const PKind = {
  dust: 0,
  smoke: 1,
  shell: 2,
  leaf: 3,
  ash: 4,
  feather: 5,
  ink: 6,
  crown: 7,
  snow: 8,
  star: 9,
  ember: 10,
  spark: 11,
  mote: 12,
  ring: 13,
  arc: 14,
  slash: 15,
  beam: 16,
  bolt: 17,
  flare: 18,
} as const;
export type ParticleKind = keyof typeof PKind;

const KINDS = 19;
const LIT_END = PKind.snow;
const COLOR_CAP = 512;
const KEY_SHIFT = 9;

const F_AIR = 1;
const F_REST = 2;
/** 고리: 먹 테두리를 두른다 */
export const RING_HARD = 4;
/** 고리: 군데군데 끊긴 붓 자국 */
export const RING_DRY = 8;

/** 착지했을 때: 0 없음 · 1 내려앉아 머문다 · 2 사라지며 자국을 남긴다 · 3 한 번 튀고 머문다 · 4 그냥 사라진다 */
const LAND_NONE = 0;
const LAND_REST = 1;
const LAND_SPLAT = 2;
const LAND_BOUNCE = 3;
const LAND_DIE = 4;

interface KindInfo {
  drag: number;
  /** 아래로 당기는 힘. 음수면 떠오른다 */
  grav: number;
  /** 떨어지는 빠르기의 상한 (0 = 없음) */
  term: number;
  land: number;
  life: readonly [number, number];
  size: readonly [number, number];
  /** 처음 도는 빠르기의 범위(±) */
  spin: number;
  /** 내려앉은 뒤 머무는 시간 */
  rest: number;
}

const K = (
  drag: number,
  grav: number,
  term: number,
  land: number,
  life: readonly [number, number],
  size: readonly [number, number],
  spin = 0,
  rest = 0,
): KindInfo => ({ drag, grav, term, land, life, size, spin, rest });

const INFO: readonly KindInfo[] = [
  /* dust    */ K(4.6, 0, 0, LAND_NONE, [0.26, 0.44], [4, 7]),
  /* smoke   */ K(2.2, -34, 0, LAND_NONE, [0.7, 1.15], [7, 12]),
  /* shell   */ K(1.3, 560, 0, LAND_BOUNCE, [0.9, 1.4], [5, 8], 14, 0.5),
  /* leaf    */ K(2.6, 230, 44, LAND_REST, [1.4, 2.3], [8, 11], 3, 0.7),
  /* ash     */ K(2.0, 70, 24, LAND_REST, [1.0, 1.8], [4, 6], 4, 0.3),
  /* feather */ K(2.8, 300, 36, LAND_REST, [1.2, 1.9], [12, 18], 5, 0.7),
  /* ink     */ K(0.5, 660, 0, LAND_SPLAT, [0.45, 0.9], [1.8, 3.2]),
  /* crown   */ K(0.9, 640, 0, LAND_BOUNCE, [1.5, 1.5], [20, 20], 9, 0.45),
  /* snow    */ K(2.4, 90, 30, LAND_DIE, [0.8, 1.4], [2, 3.4], 2),
  /* star    */ K(0, 0, 0, LAND_NONE, [0.14, 0.2], [8, 12]),
  /* ember   */ K(1.6, -74, 0, LAND_NONE, [0.5, 1.0], [1.6, 2.6]),
  /* spark   */ K(5, 0, 0, LAND_NONE, [0.14, 0.3], [1.2, 2]),
  /* mote    */ K(1.5, 0, 0, LAND_NONE, [0.4, 0.8], [1.6, 2.6]),
  /* ring    */ K(0, 0, 0, LAND_NONE, [0.3, 0.3], [1, 1]),
  /* arc     */ K(1.2, 0, 0, LAND_NONE, [0.6, 0.9], [1, 1], 2.5),
  /* slash   */ K(0, 0, 0, LAND_NONE, [0.16, 0.16], [1, 1]),
  /* beam    */ K(0, 0, 0, LAND_NONE, [0.16, 0.16], [1, 1]),
  /* bolt    */ K(0, 0, 0, LAND_NONE, [0.14, 0.14], [1, 1]),
  /* flare   */ K(0, 0, 0, LAND_NONE, [0.5, 0.5], [1, 1]),
];

/** 판으로 찍는 종류 */
const SPRITE: readonly boolean[] = (() => {
  const a = new Array<boolean>(KINDS).fill(false);
  a[PKind.shell] = a[PKind.leaf] = a[PKind.ash] = a[PKind.feather] = a[PKind.crown] = true;
  return a;
})();

/** 판의 크기 사다리 (월드 단위) */
const LADDER: readonly number[] = [4, 5.6, 8, 11, 15, 21, 30, 42];
const ATLAS_CAP = 160;
/** 판 하나의 넓이 상한(px). 넘으면 낮은 배율로 굽고 늘려 찍는다: 큰 깃은 드물고 금세 지나간다 */
const ATLAS_PX_MAX = 132_000;
/** 판 전체의 메모리 상한. 한 프레임이 쓰는 그림이 수십 MB 를 넘으면 브라우저가 프레임 중간에 그려 버린다 */
const ATLAS_BYTES_MAX = 20 * 1024 * 1024;
/** 판을 굽는 배율의 상한: 이보다 큰 화면에서는 늘려 찍는다(날리는 부스러기라 흐려도 티가 안 난다) */
const ATLAS_SCALE_MAX = 1.6;
/** 한 프레임에 새로 굽는 판의 수. 넘치면 그 입자는 다음 프레임부터 보인다 */
const ATLAS_PER_FRAME = 3;
const LEVELS = 3;
/** 나풀거릴 때 보이는 폭: 넓게, 비스듬히, 모로 */
const WIDTHS: readonly number[] = [1, 0.6, 0.28];

/** 한 번에 여럿 뿌릴 때의 주문. 값은 [최소, 최대] */
export interface BurstSpec {
  /** 처음 속력 (월드 단위/초) */
  speed?: readonly [number, number];
  /** 방향(rad). spread 와 함께 쓴다. 생략하면 사방 */
  angle?: number;
  /** 벌어짐(rad, 전체 폭) */
  spread?: number;
  /** 수명(초). 생략하면 종류의 기본값 */
  life?: readonly [number, number];
  /** 크기(월드 단위). 생략하면 종류의 기본값 */
  size?: readonly [number, number];
  /** 처음 높이 */
  z?: readonly [number, number];
  /** 위로 솟는 속력 */
  up?: readonly [number, number];
  /** 시작 자리의 흩어짐 반지름 */
  scatter?: number;
  /** 색. 여럿이면 고루 섞는다 */
  color?: Color | readonly Color[];
  /** 늦게 나타난다(초) */
  delay?: readonly [number, number];
  /** 공기 저항(초당). 음수면 갈수록 빨라진다 */
  drag?: number;
  /** 중력 배율 (기본 1) */
  gravity?: number;
  /** 사방으로 뿌릴 때 위아래를 납작하게 (바닥에 깔리는 느낌, 기본 0.72) */
  squash?: number;
}

export interface RingOpts {
  /** 시작 반지름 (기본 0) */
  from?: number;
  /** 수명(초, 기본 0.32) */
  life?: number;
  /** 선 굵기(월드 단위, 기본 반지름의 9%) */
  width?: number;
  /** 먹 테두리를 두른 단단한 고리 */
  hard?: boolean;
  /** 끊긴 붓 자국 */
  dry?: boolean;
  delay?: number;
}

export interface ShapeOpts {
  life?: number;
  /** 굵기(월드 단위) */
  width?: number;
  delay?: number;
}

interface Atlas {
  canvas: HTMLCanvasElement;
  /** 칸 한 변(픽셀) */
  cell: number;
  rots: number;
  used: number;
  /** 그릴 때 키우는 배율 (큰 화면에서는 판을 작게 굽고 늘려 찍는다) */
  up: number;
  bytes: number;
}

type G = CanvasRenderingContext2D;

const INK = '#0b0908';

function parseHex(c: string): [number, number, number] | null {
  if (c.charCodeAt(0) !== 35) return null;
  if (c.length === 7) {
    const n = parseInt(c.slice(1), 16);
    return Number.isNaN(n) ? null : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  if (c.length === 4) {
    const n = parseInt(c.slice(1), 16);
    return Number.isNaN(n) ? null : [((n >> 8) & 15) * 17, ((n >> 4) & 15) * 17, (n & 15) * 17];
  }
  return null;
}

const hex = (r: number, g: number, b: number): string =>
  `#${((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1)}`;

/**
 * 한 색에서 그림자 면의 색을 낸다. 밝은 색은 먹 쪽으로, 어두운 색은 종이 쪽으로 —
 * 검은 닭의 깃도 밤 바닥 위에서 안쪽 결이 보인다. 읽지 못하는 색은 그대로 돌려준다.
 */
export function secondTone(c: Color, amount = 0.3): Color {
  const v = parseHex(c);
  if (!v) return c;
  const lum = (0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]) / 255;
  const to = lum < 0.26 ? [0xb9, 0xa6, 0x7d] : [0x15, 0x11, 0x0f];
  const k = lum < 0.26 ? amount * 1.25 : amount;
  return hex(v[0] + (to[0]! - v[0]) * k, v[1] + (to[1]! - v[1]) * k, v[2] + (to[2]! - v[2]) * k);
}

const easeOut3 = (t: number): number => 1 - (1 - t) * (1 - t) * (1 - t);

export class Particles {
  readonly cap: number;
  /** 살아 있는 입자 수 */
  count = 0;
  /** 먹방울이 바닥에 닿았을 때 (자국을 남기는 쪽이 건다) */
  onSplat: ((x: number, y: number, size: number, color: Color) => void) | null = null;

  private kind: Uint8Array;
  private flag: Uint8Array;
  private sidx: Uint8Array;
  private col: Uint16Array;
  private col2: Uint16Array;
  private x: Float32Array;
  private y: Float32Array;
  private z: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private vz: Float32Array;
  private age: Float32Array;
  private life: Float32Array;
  private size: Float32Array;
  private rot: Float32Array;
  private spin: Float32Array;
  private drag: Float32Array;
  private grav: Float32Array;
  /** 종류마다 뜻이 다른 값 셋 (깃털: 나풀거림의 박자 · 고리: 반지름과 굵기 · 광선: 길이와 굵기) */
  private a: Float32Array;
  private b: Float32Array;
  private c: Float32Array;

  private order: Uint16Array;
  private counts: Uint16Array;
  private litEnd = 0;
  private sorted = 0;
  private sx: Float32Array;
  private sy: Float32Array;
  private sr: Float32Array;
  private sa: Float32Array;

  private colors: Color[] = [];
  private tones: Color[] = [];
  private colorIds = new Map<Color, number>();
  private atlases = new Map<number, Atlas>();
  private atlasScale = 0;
  private atlasBytes = 0;
  private runAtlas: Array<Atlas | null | undefined> = new Array<Atlas | null | undefined>(LADDER.length).fill(null);
  private built = 0;
  private frame = 0;
  private seed = 0x2f6e2b1;
  private evict = 0;

  constructor(cap = PARTICLE_CAP) {
    this.cap = cap;
    this.kind = new Uint8Array(cap);
    this.flag = new Uint8Array(cap);
    this.sidx = new Uint8Array(cap);
    this.col = new Uint16Array(cap);
    this.col2 = new Uint16Array(cap);
    const f = (): Float32Array => new Float32Array(cap);
    this.x = f();
    this.y = f();
    this.z = f();
    this.vx = f();
    this.vy = f();
    this.vz = f();
    this.age = f();
    this.life = f();
    this.size = f();
    this.rot = f();
    this.spin = f();
    this.drag = f();
    this.grav = f();
    this.a = f();
    this.b = f();
    this.c = f();
    this.order = new Uint16Array(cap);
    this.counts = new Uint16Array((KINDS << KEY_SHIFT) + 1);
    this.sx = f();
    this.sy = f();
    this.sr = f();
    this.sa = f();
  }

  /** 통이 얼마나 찼는가 0..1 */
  get load(): number {
    return this.count / this.cap;
  }

  /** 값싼 난수 0..1 (그림용. 시뮬레이션과 무관하다) */
  rnd(): number {
    let s = this.seed;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.seed = s;
    return (s >>> 0) / 4294967296;
  }

  reseed(seed: number): void {
    this.seed = (seed | 0) === 0 ? 0x2f6e2b1 : seed | 0;
  }

  private colorId(c: Color): number {
    let id = this.colorIds.get(c);
    if (id !== undefined) return id;
    if (this.colors.length >= COLOR_CAP) {
      // 색이 이만큼 많아질 일은 없다. 넘치면 아무 색에나 얹는다(틀려도 깨지지는 않는다)
      let h = 0;
      for (let i = 0; i < c.length; i++) h = (Math.imul(h, 31) + c.charCodeAt(i)) | 0;
      return (h >>> 0) % COLOR_CAP;
    }
    id = this.colors.length;
    this.colors.push(c);
    this.tones.push(secondTone(c));
    this.colorIds.set(c, id);
    return id;
  }

  /**
   * 입자 하나. 돌려준 번호는 이번 프레임에만 쓴다(-1 = 자리가 없다).
   * 종류의 기본 저항·중력·회전이 걸린다. 수명이나 크기가 0 이하면 종류의 기본값에서 고른다.
   */
  spawn(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: Color): number {
    let i = this.count;
    if (i >= this.cap) {
      // 꽉 찼다: 고리 같은 큰 꼴은 부스러기 하나를 밀어내고 들어간다
      if (kind < PKind.ring) return -1;
      i = this.evict = (this.evict + 97) % this.cap;
    } else {
      this.count = i + 1;
    }
    const info = INFO[kind]!;
    this.kind[i] = kind;
    this.col[i] = this.colorId(color);
    this.col2[i] = this.col[i]!;
    this.x[i] = x;
    this.y[i] = y;
    this.z[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.age[i] = 0;
    this.life[i] = life > 0 ? life : info.life[0] + (info.life[1] - info.life[0]) * this.rnd();
    const sz = size > 0 ? size : info.size[0] + (info.size[1] - info.size[0]) * this.rnd();
    this.size[i] = sz;
    this.rot[i] = this.rnd() * TAU;
    this.spin[i] = info.spin * (this.rnd() * 2 - 1);
    this.drag[i] = info.drag;
    this.grav[i] = info.grav;
    this.a[i] = this.rnd() * TAU;
    this.b[i] = 5 + this.rnd() * 6;
    this.c[i] = this.rnd() * 3;
    this.flag[i] = info.land !== LAND_NONE || info.grav !== 0 ? F_AIR : 0;
    if (SPRITE[kind]) {
      let k = 0;
      while (k < LADDER.length - 1 && sz > (LADDER[k]! + LADDER[k + 1]!) / 2) k++;
      this.sidx[i] = k;
    }
    return i;
  }

  /** 여럿을 한 번에. spec 은 상수로 두고 돌려쓴다(부를 때마다 만드는 것이 없게) */
  burst(kind: ParticleKind | number, x: number, y: number, n: number, spec: BurstSpec, color?: Color): void {
    const k = typeof kind === 'number' ? kind : PKind[kind];
    const info = INFO[k]!;
    const sp = spec.speed;
    const lf = spec.life;
    const sz = spec.size;
    const zz = spec.z;
    const up = spec.up;
    const dl = spec.delay;
    const all = spec.angle === undefined;
    const a0 = spec.angle ?? 0;
    const spread = spec.spread ?? (all ? TAU : 0.6);
    const squash = spec.squash ?? (all ? 0.72 : 1);
    const scatter = spec.scatter ?? 0;
    const sc = color ?? spec.color;
    const many = typeof sc !== 'string' && sc !== undefined;
    const one: Color = typeof sc === 'string' ? sc : P.white;
    for (let j = 0; j < n; j++) {
      const ang = a0 + (this.rnd() - 0.5) * spread;
      const v = sp ? sp[0] + (sp[1] - sp[0]) * this.rnd() : 0;
      const cs = Math.cos(ang);
      const sn = Math.sin(ang);
      let px = x;
      let py = y;
      if (scatter > 0) {
        const r = scatter * Math.sqrt(this.rnd());
        const t = this.rnd() * TAU;
        px += Math.cos(t) * r;
        py += Math.sin(t) * r * squash;
      }
      const c: Color = many ? (sc as readonly Color[])[(this.rnd() * (sc as readonly Color[]).length) | 0]! : one;
      const i = this.spawn(
        k,
        px,
        py,
        zz ? zz[0] + (zz[1] - zz[0]) * this.rnd() : 0,
        cs * v,
        sn * v * squash,
        up ? up[0] + (up[1] - up[0]) * this.rnd() : 0,
        lf ? lf[0] + (lf[1] - lf[0]) * this.rnd() : 0,
        sz ? sz[0] + (sz[1] - sz[0]) * this.rnd() : 0,
        c,
      );
      if (i < 0) return;
      if (spec.drag !== undefined) this.drag[i] = spec.drag;
      if (spec.gravity !== undefined) this.grav[i] = info.grav * spec.gravity;
      if (dl) this.age[i] = -(dl[0] + (dl[1] - dl[0]) * this.rnd());
      if ((zz || up) && info.land === LAND_NONE) this.flag[i] = F_AIR;
    }
  }

  /** 퍼지는 고리 */
  ring(x: number, y: number, radius: number, color: Color, o?: RingOpts): void {
    const i = this.spawn(PKind.ring, x, y, 0, 0, 0, 0, o?.life ?? 0.32, 1, color);
    if (i < 0) return;
    this.a[i] = o?.from ?? 0;
    this.b[i] = radius;
    this.c[i] = o?.width ?? Math.max(2, radius * 0.09);
    this.flag[i] = (o?.hard ? RING_HARD : 0) | (o?.dry ? RING_DRY : 0);
    this.spin[i] = 0;
    if (o?.delay) this.age[i] = -o.delay;
  }

  /** 고리의 깨진 조각. 떨어지면서 재가 된다(to 색으로 바뀐다) */
  shard(x: number, y: number, radius: number, start: number, span: number, color: Color, to: Color, width: number, life = 0): void {
    const i = this.spawn(PKind.arc, x, y, 0, 0, 0, 0, life, 1, color);
    if (i < 0) return;
    this.col2[i] = this.colorId(to);
    this.rot[i] = start;
    this.a[i] = radius;
    this.b[i] = span;
    this.c[i] = width;
    // 조각의 가운데 방향으로 조금 튀어 나갔다가 떨어진다
    const mid = start + span / 2;
    const v = 30 + this.rnd() * 50;
    this.vx[i] = Math.cos(mid) * v;
    this.vy[i] = Math.sin(mid) * v - 40;
  }

  /** 베는 호 (초승달) */
  slash(x: number, y: number, angle: number, radius: number, color: Color, o?: ShapeOpts & { arc?: number }): void {
    const i = this.spawn(PKind.slash, x, y, 0, 0, 0, 0, o?.life ?? 0.18, 1, color);
    if (i < 0) return;
    this.rot[i] = angle;
    this.spin[i] = 0;
    this.a[i] = radius;
    this.b[i] = o?.arc ?? 2.1;
    this.c[i] = o?.width ?? Math.max(5, radius * 0.24);
    if (o?.delay) this.age[i] = -o.delay;
  }

  /** 순간 광선 */
  beam(x: number, y: number, angle: number, length: number, color: Color, o?: ShapeOpts): void {
    const i = this.spawn(PKind.beam, x, y, 0, 0, 0, 0, o?.life ?? 0.18, 1, color);
    if (i < 0) return;
    this.rot[i] = angle;
    this.spin[i] = 0;
    this.a[i] = length;
    this.c[i] = o?.width ?? 9;
    if (o?.delay) this.age[i] = -o.delay;
  }

  /** 벼락 줄기 */
  bolt(x: number, y: number, angle: number, length: number, color: Color, o?: ShapeOpts): void {
    const i = this.spawn(PKind.bolt, x, y, 0, 0, 0, 0, o?.life ?? 0.16, 1, color);
    if (i < 0) return;
    this.rot[i] = angle;
    this.spin[i] = 0;
    this.a[i] = length;
    this.b[i] = this.rnd() * 1000;
    this.c[i] = o?.width ?? 3.2;
    if (o?.delay) this.age[i] = -o.delay;
  }

  /** 솟는 불기둥 한 줄기 */
  flare(x: number, y: number, height: number, color: Color, o?: ShapeOpts): void {
    const i = this.spawn(PKind.flare, x, y, 0, 0, 0, 0, o?.life ?? 0.5, 1, color);
    if (i < 0) return;
    this.spin[i] = 0;
    this.a[i] = height;
    this.c[i] = o?.width ?? Math.max(5, height * 0.16);
    if (o?.delay) this.age[i] = -o.delay;
  }

  /** 대장 표식이 벗겨져 날아간다 */
  crown(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: Color = P.vermilion): void {
    this.spawn(PKind.crown, x, y, z, vx, vy, vz, 0, 0, color);
  }

  clear(): void {
    this.count = 0;
    this.sorted = 0;
    this.litEnd = 0;
  }

  /** 한 프레임 굴린다. 그리기 전에 한 번 */
  update(dt: number): void {
    this.frame++;
    this.built = 0;
    const kind = this.kind;
    const flag = this.flag;
    const x = this.x;
    const y = this.y;
    const z = this.z;
    const vx = this.vx;
    const vy = this.vy;
    const vz = this.vz;
    const age = this.age;
    const life = this.life;
    const rot = this.rot;
    const spin = this.spin;
    const drag = this.drag;
    const grav = this.grav;
    // 꽉 찰수록 내려앉은 것부터 빨리 치운다
    const hurry = this.load > 0.7 ? 1 + (this.load - 0.7) * 8 : 1;
    let n = this.count;
    let i = 0;
    while (i < n) {
      const fl = flag[i]!;
      const ag = age[i]! + (fl & F_REST ? dt * hurry : dt);
      if (ag >= life[i]!) {
        n--;
        if (i !== n) this.move(n, i);
        continue;
      }
      age[i] = ag;
      if (ag < 0 || dt === 0) {
        i++;
        continue;
      }
      const k = kind[i]!;
      if (k < PKind.ring) {
        const d = drag[i]!;
        if (d !== 0) {
          const f = d > 0 ? 1 / (1 + d * dt) : 1 - d * dt;
          vx[i] = vx[i]! * f;
          vy[i] = vy[i]! * f;
        }
        x[i] = x[i]! + vx[i]! * dt;
        y[i] = y[i]! + vy[i]! * dt;
        rot[i] = rot[i]! + spin[i]! * dt;
        if (fl & F_AIR) {
          const info = INFO[k]!;
          let w = vz[i]! - grav[i]! * dt;
          if (info.term > 0 && w < -info.term) w = -info.term;
          let h = z[i]! + w * dt;
          if (h <= 0 && info.land !== LAND_NONE && w < 0) {
            h = 0;
            if (info.land === LAND_BOUNCE && w < -90) {
              w = -w * 0.38;
              vx[i] = vx[i]! * 0.5;
              vy[i] = vy[i]! * 0.5;
              spin[i] = spin[i]! * 0.5;
            } else if (info.land === LAND_SPLAT || info.land === LAND_DIE) {
              if (info.land === LAND_SPLAT && this.onSplat) this.onSplat(x[i]!, y[i]!, this.size[i]!, this.colors[this.col[i]!]!);
              n--;
              if (i !== n) this.move(n, i);
              continue;
            } else {
              w = 0;
              vx[i] = 0;
              vy[i] = 0;
              spin[i] = 0;
              flag[i] = (fl & ~F_AIR) | F_REST;
              life[i] = Math.min(life[i]!, ag + info.rest * (0.6 + 0.8 * this.rnd()) + 0.24);
            }
          }
          vz[i] = w;
          z[i] = h;
        }
      } else if (k === PKind.arc) {
        vy[i] = vy[i]! + 420 * dt;
        x[i] = x[i]! + vx[i]! * dt;
        y[i] = y[i]! + vy[i]! * dt;
        rot[i] = rot[i]! + spin[i]! * dt * 0.4;
      }
      i++;
    }
    this.count = n;
    this.sort();
  }

  private move(from: number, to: number): void {
    this.kind[to] = this.kind[from]!;
    this.flag[to] = this.flag[from]!;
    this.sidx[to] = this.sidx[from]!;
    this.col[to] = this.col[from]!;
    this.col2[to] = this.col2[from]!;
    this.x[to] = this.x[from]!;
    this.y[to] = this.y[from]!;
    this.z[to] = this.z[from]!;
    this.vx[to] = this.vx[from]!;
    this.vy[to] = this.vy[from]!;
    this.vz[to] = this.vz[from]!;
    this.age[to] = this.age[from]!;
    this.life[to] = this.life[from]!;
    this.size[to] = this.size[from]!;
    this.rot[to] = this.rot[from]!;
    this.spin[to] = this.spin[from]!;
    this.drag[to] = this.drag[from]!;
    this.grav[to] = this.grav[from]!;
    this.a[to] = this.a[from]!;
    this.b[to] = this.b[from]!;
    this.c[to] = this.c[from]!;
  }

  /** 종류와 색이 같은 것끼리 모은다(셈 정렬). 같은 색을 한 번에 칠하려고 */
  private sort(): void {
    const n = this.count;
    const counts = this.counts;
    const kind = this.kind;
    const col = this.col;
    const order = this.order;
    counts.fill(0);
    for (let i = 0; i < n; i++) counts[((kind[i]! << KEY_SHIFT) | col[i]!) + 1]!++;
    const lit = LIT_END << KEY_SHIFT;
    const end = KINDS << KEY_SHIFT;
    let sum = 0;
    for (let k = 1; k <= end; k++) {
      sum += counts[k]!;
      counts[k] = sum;
      if (k === lit) this.litEnd = sum;
    }
    for (let i = 0; i < n; i++) {
      const key = (kind[i]! << KEY_SHIFT) | col[i]!;
      order[counts[key]!++] = i;
    }
    this.sorted = n;
  }

  // ── 그리기 ────────────────────────────────────────────────────────────────

  /** 어둠을 받는 부스러기. g 의 변환은 단위행렬(기기 픽셀)이어야 한다 */
  drawLit(g: G, cam: Camera, w: number, h: number): void {
    this.drawRange(g, cam, w, h, 0, Math.min(this.litEnd, this.sorted));
  }

  /** 어둠 위에 찍히는 기운 */
  drawGlow(g: G, cam: Camera, w: number, h: number): void {
    this.drawRange(g, cam, w, h, Math.min(this.litEnd, this.sorted), this.sorted);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  private drawRange(g: G, cam: Camera, w: number, h: number, from: number, to: number): void {
    if (cam.scale !== this.atlasScale) {
      this.atlases.clear();
      this.atlasBytes = 0;
      this.atlasScale = cam.scale;
    }
    const order = this.order;
    const kind = this.kind;
    const col = this.col;
    let p = from;
    while (p < to) {
      const i0 = order[p]!;
      const k = kind[i0]!;
      const c = col[i0]!;
      let q = p + 1;
      while (q < to) {
        const j = order[q]!;
        if (kind[j] !== k || col[j] !== c) break;
        q++;
      }
      switch (k) {
        case PKind.dust:
        case PKind.smoke:
          this.drawPuffs(g, cam, w, h, p, q, c);
          break;
        case PKind.shell:
        case PKind.leaf:
        case PKind.ash:
        case PKind.feather:
        case PKind.crown:
          this.drawSprites(g, cam, w, h, p, q, k, c);
          break;
        case PKind.ink:
          this.drawInk(g, cam, w, h, p, q, c);
          break;
        case PKind.snow:
          this.drawSnow(g, cam, w, h, p, q, c);
          break;
        case PKind.star:
          this.drawStars(g, cam, w, h, p, q, c);
          break;
        case PKind.ember:
          this.drawEmbers(g, cam, w, h, p, q, c);
          break;
        case PKind.spark:
          this.drawSparks(g, cam, w, h, p, q, c);
          break;
        case PKind.mote:
          this.drawMotes(g, cam, w, h, p, q, c);
          break;
        default:
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = 1;
          for (let j = p; j < q; j++) this.drawShape(g, cam, w, h, order[j]!);
          break;
      }
      p = q;
    }
  }

  /** 먼지·연기: 겹친 원들이 구름 한 덩이로 읽히게 먹을 먼저 깔고 색을 올린다 */
  private drawPuffs(g: G, cam: Camera, w: number, h: number, p: number, q: number, c: number): void {
    const s = cam.scale;
    const tx = cam.tx;
    const ty = cam.ty;
    const order = this.order;
    const sx = this.sx;
    const sy = this.sy;
    const sr = this.sr;
    const sa = this.sa;
    let m = 0;
    for (let j = p; j < q; j++) {
      const i = order[j]!;
      const ag = this.age[i]!;
      if (ag < 0) continue;
      const t = ag / this.life[i]!;
      // 금세 부풀고 천천히 줄어든다
      const r = this.size[i]! * s * Math.pow(1 - t, 0.8) * (t < 0.16 ? 0.45 + t * 3.44 : 1);
      const X = this.x[i]! * s + tx;
      const Y = (this.y[i]! - this.z[i]!) * s + ty;
      if (r < 0.6 || X < -r * 2 || Y < -r * 2 || X > w + r * 2 || Y > h + r * 2) continue;
      sx[m] = X;
      sy[m] = Y;
      sr[m] = r;
      // 두 번째 봉오리의 방향
      sa[m] = this.rot[i]!;
      m++;
    }
    if (m === 0) return;
    const ow = Math.max(1, 0.9 * s);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    for (let pass = 0; pass < 2; pass++) {
      const grow = pass === 0 ? ow : 0;
      g.fillStyle = pass === 0 ? INK : this.colors[c]!;
      g.beginPath();
      for (let j = 0; j < m; j++) {
        const X = sx[j]!;
        const Y = sy[j]!;
        const r = sr[j]!;
        const a = sa[j]!;
        g.moveTo(X + r + grow, Y);
        g.arc(X, Y, r + grow, 0, TAU);
        const lx = X + Math.cos(a) * r * 0.82;
        const ly = Y + Math.sin(a) * r * 0.5;
        const lr = r * 0.62 + grow;
        g.moveTo(lx + lr, ly);
        g.arc(lx, ly, lr, 0, TAU);
      }
      g.fill();
    }
  }

  private drawSprites(g: G, cam: Camera, w: number, h: number, p: number, q: number, k: number, c: number): void {
    const s = cam.scale;
    const tx = cam.tx;
    const ty = cam.ty;
    const order = this.order;
    const run = this.runAtlas;
    for (let j = 0; j < run.length; j++) run[j] = null;
    const flutter = k === PKind.feather || k === PKind.leaf || k === PKind.ash;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    for (let j = p; j < q; j++) {
      const i = order[j]!;
      const ag = this.age[i]!;
      if (ag < 0) continue;
      const zz = this.z[i]!;
      let X = this.x[i]! * s + tx;
      const Y = (this.y[i]! - zz) * s + ty;
      const si = this.sidx[i]!;
      let at = run[si];
      if (at === undefined) continue;
      if (!at) {
        at = this.atlas(k, c, si, s);
        // 이번 프레임에는 더 못 굽는다: 이 크기는 건너뛴다
        if (!at) {
          run[si] = undefined;
          continue;
        }
        run[si] = at;
      }
      const cell = at.cell;
      const dc = cell * at.up;
      if (X < -dc || Y < -dc || X > w + dc || Y > h + dc) continue;
      let ang = this.rot[i]!;
      let level = 0;
      const fl = this.flag[i]!;
      if (flutter && fl & F_AIR) {
        const ph = this.a[i]!;
        const air = zz < 14 ? zz / 14 : 1;
        // 좌우로 흔들리며 내려온다: 높이가 줄면 흔들림도 잦아든다
        X += Math.sin(ag * 2.7 + ph * 3) * 5.5 * air * s;
        ang += Math.sin(ag * 3.3 + ph) * 0.5 * air;
        const f = Math.abs(Math.cos(ph + ag * this.b[i]!));
        level = f > 0.72 ? 0 : f > 0.36 ? 1 : 2;
      } else if (k === PKind.shell) {
        level = this.c[i]! | 0;
      }
      const R = at.rots;
      let step = Math.floor((ang / TAU) * R) % R;
      if (step < 0) step += R;
      const left = this.life[i]! - ag;
      if (left < 0.22) {
        const d = Math.max(1, dc * (left / 0.22));
        g.drawImage(at.canvas, step * cell, level * cell, cell, cell, Math.round(X - d / 2), Math.round(Y - d / 2), d, d);
      } else if (at.up === 1) {
        g.drawImage(at.canvas, step * cell, level * cell, cell, cell, Math.round(X) - (cell >> 1), Math.round(Y) - (cell >> 1), cell, cell);
      } else {
        g.drawImage(at.canvas, step * cell, level * cell, cell, cell, X - dc / 2, Y - dc / 2, dc, dc);
      }
    }
  }

  /** 먹방울: 날아가는 쪽으로 꼬리가 끌린다 */
  private drawInk(g: G, cam: Camera, w: number, h: number, p: number, q: number, c: number): void {
    const s = cam.scale;
    const tx = cam.tx;
    const ty = cam.ty;
    const order = this.order;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = this.colors[c]!;
    g.beginPath();
    for (let j = p; j < q; j++) {
      const i = order[j]!;
      if (this.age[i]! < 0) continue;
      const X = this.x[i]! * s + tx;
      const Y = (this.y[i]! - this.z[i]!) * s + ty;
      if (X < -20 || Y < -20 || X > w + 20 || Y > h + 20) continue;
      const r = this.size[i]! * s;
      const dx = this.vx[i]!;
      const dy = this.vy[i]! - this.vz[i]!;
      const sp = Math.hypot(dx, dy);
      g.moveTo(X + r, Y);
      g.arc(X, Y, r, 0, TAU);
      if (sp > 30) {
        const ux = dx / sp;
        const uy = dy / sp;
        const tail = Math.min(r * 4.5, sp * 0.03 * s);
        g.moveTo(X - uy * r, Y + ux * r);
        g.lineTo(X - ux * tail, Y - uy * tail);
        g.lineTo(X + uy * r, Y - ux * r);
        g.closePath();
      }
    }
    g.fill();
  }

  private drawSnow(g: G, cam: Camera, w: number, h: number, p: number, q: number, c: number): void {
    const s = cam.scale;
    const tx = cam.tx;
    const ty = cam.ty;
    const order = this.order;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = this.colors[c]!;
    g.beginPath();
    for (let j = p; j < q; j++) {
      const i = order[j]!;
      const ag = this.age[i]!;
      if (ag < 0) continue;
      const t = ag / this.life[i]!;
      const ph = this.a[i]!;
      const X = (this.x[i]! + Math.sin(ag * 3 + ph) * 3) * s + tx;
      const Y = (this.y[i]! - this.z[i]!) * s + ty;
      if (X < -8 || Y < -8 || X > w + 8 || Y > h + 8) continue;
      // 긴 마름모: 얼음 조각
      const r = this.size[i]! * s * (t > 0.7 ? (1 - t) / 0.3 : 1);
      const a = this.rot[i]!;
      const cx = Math.cos(a) * r;
      const cy = Math.sin(a) * r;
      g.moveTo(X + cx * 1.5, Y + cy * 1.5);
      g.lineTo(X - cy * 0.6, Y + cx * 0.6);
      g.lineTo(X - cx * 1.5, Y - cy * 1.5);
      g.lineTo(X + cy * 0.6, Y - cx * 0.6);
      g.closePath();
    }
    g.fill();
  }

  /** 네 갈래 별: 맞은 자리에 한순간 찍힌다. 먹 테두리가 있어 어떤 바탕에서도 뜬다 */
  private drawStars(g: G, cam: Camera, w: number, h: number, p: number, q: number, c: number): void {
    const s = cam.scale;
    const tx = cam.tx;
    const ty = cam.ty;
    const order = this.order;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    for (let pass = 0; pass < 2; pass++) {
      const grow = pass === 0 ? Math.max(1.2, 1.5 * s) : 0;
      g.fillStyle = pass === 0 ? INK : this.colors[c]!;
      g.beginPath();
      for (let j = p; j < q; j++) {
        const i = order[j]!;
        const ag = this.age[i]!;
        if (ag < 0) continue;
        const X = this.x[i]! * s + tx;
        const Y = (this.y[i]! - this.z[i]!) * s + ty;
        if (X < -40 || Y < -40 || X > w + 40 || Y > h + 40) continue;
        const t = ag / this.life[i]!;
        const pop = t < 0.28 ? 0.35 + (t / 0.28) * 0.65 : 1 - ((t - 0.28) / 0.72) * ((t - 0.28) / 0.72);
        const R = this.size[i]! * s * pop + grow;
        const r = R * 0.3 + grow * 0.4;
        const a0 = this.rot[i]!;
        for (let v = 0; v < 8; v++) {
          const a = a0 + (v * TAU) / 8;
          const rr = v & 1 ? r : R;
          const px = X + Math.cos(a) * rr;
          const py = Y + Math.sin(a) * rr;
          if (v === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath();
      }
      g.fill();
    }
  }

  /** 불티: 떠오르며 깜빡인다. 더하기로 빛난다 */
  private drawEmbers(g: G, cam: Camera, w: number, h: number, p: number, q: number, c: number): void {
    const s = cam.scale;
    const tx = cam.tx;
    const ty = cam.ty;
    const order = this.order;
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = this.colors[c]!;
    for (let pass = 0; pass < 2; pass++) {
      const k = pass === 0 ? 2.5 : 1;
      g.globalAlpha = pass === 0 ? 0.22 : 1;
      g.beginPath();
      for (let j = p; j < q; j++) {
        const i = order[j]!;
        const ag = this.age[i]!;
        if (ag < 0) continue;
        const ph = this.a[i]!;
        const X = (this.x[i]! + Math.sin(ag * 5 + ph) * 2.4) * s + tx;
        const Y = (this.y[i]! - this.z[i]!) * s + ty;
        if (X < -12 || Y < -12 || X > w + 12 || Y > h + 12) continue;
        const t = ag / this.life[i]!;
        const r = this.size[i]! * s * Math.sqrt(1 - t) * (0.72 + 0.28 * Math.sin(ag * 31 + ph * 7)) * k;
        g.moveTo(X, Y - r * 1.25);
        g.lineTo(X + r, Y);
        g.lineTo(X, Y + r * 1.25);
        g.lineTo(X - r, Y);
        g.closePath();
      }
      g.fill();
    }
    g.globalAlpha = 1;
  }

  /** 불똥: 날아가는 쪽으로 길게 늘어진 줄 */
  private drawSparks(g: G, cam: Camera, w: number, h: number, p: number, q: number, c: number): void {
    const s = cam.scale;
    const tx = cam.tx;
    const ty = cam.ty;
    const order = this.order;
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 1;
    g.fillStyle = this.colors[c]!;
    g.beginPath();
    for (let j = p; j < q; j++) {
      const i = order[j]!;
      const ag = this.age[i]!;
      if (ag < 0) continue;
      const X = this.x[i]! * s + tx;
      const Y = (this.y[i]! - this.z[i]!) * s + ty;
      if (X < -30 || Y < -30 || X > w + 30 || Y > h + 30) continue;
      const dx = this.vx[i]!;
      const dy = this.vy[i]! - this.vz[i]!;
      const sp = Math.hypot(dx, dy);
      if (sp < 1) continue;
      const t = ag / this.life[i]!;
      const ux = dx / sp;
      const uy = dy / sp;
      const hw = Math.max(0.5, this.size[i]! * s * (1 - t));
      const len = Math.min(26, Math.max(3, sp * 0.045)) * s;
      g.moveTo(X - uy * hw, Y + ux * hw);
      g.lineTo(X - ux * len, Y - uy * len);
      g.lineTo(X + uy * hw, Y - ux * hw);
      g.lineTo(X + ux * hw * 1.6, Y + uy * hw * 1.6);
      g.closePath();
    }
    g.fill();
  }

  /** 도깨비불 점: 작은 빛 알갱이 */
  private drawMotes(g: G, cam: Camera, w: number, h: number, p: number, q: number, c: number): void {
    const s = cam.scale;
    const tx = cam.tx;
    const ty = cam.ty;
    const order = this.order;
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = this.colors[c]!;
    for (let pass = 0; pass < 2; pass++) {
      const k = pass === 0 ? 2.6 : 1;
      g.globalAlpha = pass === 0 ? 0.2 : 1;
      g.beginPath();
      for (let j = p; j < q; j++) {
        const i = order[j]!;
        const ag = this.age[i]!;
        if (ag < 0) continue;
        const X = this.x[i]! * s + tx;
        const Y = (this.y[i]! - this.z[i]!) * s + ty;
        if (X < -12 || Y < -12 || X > w + 12 || Y > h + 12) continue;
        const t = ag / this.life[i]!;
        const r = this.size[i]! * s * (t < 0.15 ? t / 0.15 : Math.sqrt(1 - (t - 0.15) / 0.85)) * k;
        if (r < 0.4) continue;
        g.moveTo(X + r, Y);
        g.arc(X, Y, r, 0, TAU);
      }
      g.fill();
    }
    g.globalAlpha = 1;
  }

  /** 고리·호·광선처럼 하나씩 그리는 꼴 */
  private drawShape(g: G, cam: Camera, w: number, h: number, i: number): void {
    const ag = this.age[i]!;
    if (ag < 0) return;
    const s = cam.scale;
    const X = this.x[i]! * s + cam.tx;
    const Y = (this.y[i]! - this.z[i]!) * s + cam.ty;
    const t = ag / this.life[i]!;
    const color = this.colors[this.col[i]!]!;
    switch (this.kind[i]) {
      case PKind.ring: {
        const r = (this.a[i]! + (this.b[i]! - this.a[i]!) * easeOut3(t)) * s;
        if (X + r < 0 || Y + r < 0 || X - r > w || Y - r > h) return;
        const lw = this.c[i]! * s * Math.pow(1 - t, 1.15);
        if (lw < 0.5 || r < 0.5) return;
        const fl = this.flag[i]!;
        g.lineCap = 'butt';
        if (fl & RING_DRY) {
          g.setLineDash([r * 1.15, r * 0.13, r * 0.52, r * 0.08, r * 0.3, r * 0.1]);
          g.lineDashOffset = this.rot[i]! * r;
        }
        g.beginPath();
        g.arc(X, Y, r, 0, TAU);
        if (fl & RING_HARD) {
          g.strokeStyle = INK;
          g.lineWidth = lw + Math.max(2, 3 * s);
          g.stroke();
        }
        g.strokeStyle = color;
        g.lineWidth = lw;
        g.stroke();
        if (fl & RING_DRY) g.setLineDash([]);
        return;
      }
      case PKind.arc: {
        const r = this.a[i]! * s;
        if (X + r < 0 || Y + r < 0 || X - r > w || Y - r > h) return;
        const lw = this.c[i]! * s * (1 - t);
        if (lw < 0.5) return;
        const a0 = this.rot[i]!;
        g.lineCap = 'butt';
        g.strokeStyle = t > 0.35 ? this.colors[this.col2[i]!]! : color;
        g.lineWidth = lw;
        g.beginPath();
        g.arc(X, Y, r, a0, a0 + this.b[i]! * (1 - t * 0.5));
        g.stroke();
        return;
      }
      case PKind.slash: {
        const R = this.a[i]! * s;
        if (X + R < 0 || Y + R < 0 || X - R > w || Y - R > h) return;
        const span = this.b[i]!;
        const mid = this.rot[i]!;
        // 한쪽 끝에서 다른 끝으로 그어진 뒤 가늘어진다
        const grow = t < 0.4 ? t / 0.4 : 1;
        const a0 = mid - span / 2;
        const a1 = a0 + span * grow;
        const th = this.c[i]! * s * (t < 0.4 ? 1 : 1 - (t - 0.4) / 0.6);
        if (th < 0.6) return;
        const am = (a0 + a1) / 2;
        for (let pass = 0; pass < 2; pass++) {
          const k = pass === 0 ? 1 : 0.42;
          const rr = pass === 0 ? R : R - th * 0.16;
          g.fillStyle = pass === 0 ? color : P.white;
          g.beginPath();
          g.arc(X, Y, rr, a0, a1);
          g.quadraticCurveTo(X + Math.cos(am) * (rr - th * 2 * k), Y + Math.sin(am) * (rr - th * 2 * k), X + Math.cos(a0) * rr, Y + Math.sin(a0) * rr);
          g.fill();
        }
        return;
      }
      case PKind.beam: {
        const len = this.a[i]! * s;
        const a = this.rot[i]!;
        const ux = Math.cos(a);
        const uy = Math.sin(a);
        const hw = (this.c[i]! * s * Math.pow(1 - t, 1.4)) / 2;
        if (hw < 0.4) return;
        for (let pass = 0; pass < 2; pass++) {
          const k = pass === 0 ? hw : hw * 0.4;
          g.fillStyle = pass === 0 ? color : P.white;
          g.beginPath();
          g.moveTo(X - ux * k, Y - uy * k);
          g.lineTo(X - uy * k, Y + ux * k);
          g.lineTo(X + ux * (len - k * 3) - uy * k * 0.7, Y + uy * (len - k * 3) + ux * k * 0.7);
          g.lineTo(X + ux * len, Y + uy * len);
          g.lineTo(X + ux * (len - k * 3) + uy * k * 0.7, Y + uy * (len - k * 3) - ux * k * 0.7);
          g.lineTo(X + uy * k, Y - ux * k);
          g.closePath();
          g.fill();
        }
        return;
      }
      case PKind.bolt: {
        const len = this.a[i]! * s;
        const a = this.rot[i]!;
        const ux = Math.cos(a);
        const uy = Math.sin(a);
        const lw = this.c[i]! * s * (1 - t * 0.8);
        // 몇 프레임마다 꺾임이 바뀐다
        const seed = this.b[i]! + Math.floor(ag / 0.045) * 13.7;
        const segs = Math.max(3, Math.min(9, Math.round(len / (26 * s))));
        const amp = Math.min(16 * s, len * 0.12);
        g.lineJoin = 'miter';
        g.lineCap = 'butt';
        g.beginPath();
        g.moveTo(X, Y);
        for (let v = 1; v <= segs; v++) {
          const f = v / segs;
          const n = v === segs ? 0 : (Math.sin(seed + v * 91.7) * 43758.5453) % 1;
          const off = n * amp;
          g.lineTo(X + ux * len * f - uy * off, Y + uy * len * f + ux * off);
        }
        g.strokeStyle = color;
        g.lineWidth = lw;
        g.stroke();
        g.strokeStyle = P.white;
        g.lineWidth = Math.max(0.6, lw * 0.36);
        g.stroke();
        return;
      }
      case PKind.flare: {
        const rise = t < 0.35 ? easeOut3(t / 0.35) : 1;
        const hh = this.a[i]! * s * rise;
        const hw = this.c[i]! * s * (t < 0.2 ? 1 : 1 - (t - 0.2) / 0.8);
        if (hw < 0.5) return;
        // 솟은 뒤에는 밑동이 따라 올라가며 사라진다
        const base = t > 0.45 ? ((t - 0.45) / 0.55) * hh * 0.8 : 0;
        for (let pass = 0; pass < 2; pass++) {
          const k = pass === 0 ? hw : hw * 0.4;
          g.fillStyle = pass === 0 ? color : P.dawnHot;
          g.beginPath();
          g.moveTo(X, Y - base);
          g.quadraticCurveTo(X - k * 1.5, Y - base - (hh - base) * 0.3, X, Y - hh);
          g.quadraticCurveTo(X + k * 1.5, Y - base - (hh - base) * 0.3, X, Y - base);
          g.fill();
        }
        return;
      }
    }
  }

  // ── 미리 그려 둔 판 ─────────────────────────────────────────────────────────

  private atlas(kind: number, c: number, si: number, view: number): Atlas | null {
    const key = ((kind * COLOR_CAP + c) << 3) | si;
    let at = this.atlases.get(key);
    if (at) {
      at.used = this.frame;
      return at;
    }
    if (this.built >= ATLAS_PER_FRAME) return null;
    this.built++;
    let scale = Math.min(view, ATLAS_SCALE_MAX);
    const size = LADDER[si]!;
    const pad = kind === PKind.crown ? 1.5 : 1.22;
    const cellOf = (sc: number): number => {
      const c0 = Math.ceil(size * sc * pad) + 4;
      return c0 + (c0 & 1);
    };
    let cell = cellOf(scale);
    // 회전 단계는 화면에 보이는 크기로 정한다: 판을 작게 구워도 도는 결은 그대로다
    const seen = size * scale;
    const rots = kind === PKind.shell ? 10 : seen < 13 ? 14 : seen < 30 ? 18 : 22;
    const area = cell * cell * rots * LEVELS;
    if (area > ATLAS_PX_MAX) {
      scale *= Math.sqrt(ATLAS_PX_MAX / area);
      cell = cellOf(scale);
    }
    const canvas = document.createElement('canvas');
    canvas.width = cell * rots;
    canvas.height = cell * LEVELS;
    const g = canvas.getContext('2d')!;
    const color = this.colors[c]!;
    const tone = this.tones[c]!;
    for (let lv = 0; lv < LEVELS; lv++) {
      for (let r = 0; r < rots; r++) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.translate(r * cell + cell / 2, lv * cell + cell / 2);
        g.rotate((r / rots) * TAU);
        g.scale(scale, scale);
        paintShape(g, kind, size, lv, color, tone, scale);
      }
    }
    at = { canvas, cell, rots, used: this.frame, up: view / scale, bytes: canvas.width * canvas.height * 4 };
    this.atlases.set(key, at);
    this.atlasBytes += at.bytes;
    // 오래 안 쓴 판부터 버린다. 이번 프레임에 쓴 판은 남긴다(버리면 바로 다시 굽게 된다)
    while (this.atlases.size > ATLAS_CAP || this.atlasBytes > ATLAS_BYTES_MAX) {
      let oldest = -1;
      let when = this.frame;
      for (const [k2, v] of this.atlases) {
        if (v.used < when) {
          when = v.used;
          oldest = k2;
        }
      }
      if (oldest < 0) break;
      this.atlasBytes -= this.atlases.get(oldest)!.bytes;
      this.atlases.delete(oldest);
    }
    return at;
  }

  /** 판 수 (진단용) */
  get atlasCount(): number {
    return this.atlases.size;
  }
}

// ── 꼴 ──────────────────────────────────────────────────────────────────────
// 원점 = 꼴의 가운데, +x = 끝(깃 끝·잎 끝)이 향하는 쪽, 단위 = 월드 단위.

/** 깃털 한 장: 가늘게 휜 깃판, 한쪽은 그림자 면, 가운데 깃대. 이 게임의 얼굴이다 */
export function paintFeather(g: G, L: number, wide: number, color: Color, tone: Color, scale = 1): void {
  const W = L * 0.21 * wide;
  const ink = Math.max(0.8 / scale, L * 0.045);
  const x0 = -L * 0.3;
  const x1 = L * 0.5;
  // 끝이 한쪽으로 휜다
  const bend = L * 0.11;
  const upper = (): void => g.bezierCurveTo(-L * 0.2, -W * 1.7, L * 0.26, -W * 1.5 + bend * 0.2, x1, bend);
  const lower = (): void => g.bezierCurveTo(L * 0.3, W * 1.0 + bend * 0.9, -L * 0.16, W * 1.4, x0, 0);
  const blade = (): void => {
    g.beginPath();
    g.moveTo(x0, 0);
    upper();
    lower();
    g.closePath();
  };
  const shaft = (to: number): void => {
    g.beginPath();
    g.moveTo(-L * 0.5, -L * 0.02);
    g.quadraticCurveTo(L * 0.05, -L * 0.03, to, bend * (to / x1) * 0.92);
  };
  g.lineJoin = 'round';
  g.lineCap = 'round';
  // 먹 테두리(깃촉까지)
  g.strokeStyle = INK;
  g.lineWidth = ink * 2;
  blade();
  g.stroke();
  shaft(x0 + L * 0.05);
  g.lineWidth = ink * 2 + Math.max(0.6 / scale, L * 0.045);
  g.stroke();
  // 깃판
  blade();
  g.fillStyle = color;
  g.fill();
  // 그림자 면: 깃대 아래쪽
  g.beginPath();
  g.moveTo(x0, 0);
  g.quadraticCurveTo(L * 0.1, -L * 0.01, x1, bend);
  lower();
  g.closePath();
  g.fillStyle = tone;
  g.fill();
  // 깃대와 깃촉
  g.strokeStyle = secondTone(tone, 0.4);
  g.lineWidth = Math.max(0.6 / scale, L * 0.045);
  shaft(L * 0.42);
  g.stroke();
  // 깃판의 갈라진 틈 (넓게 보일 때만)
  if (wide > 0.8 && L * scale >= 10) {
    g.strokeStyle = INK;
    g.lineWidth = Math.max(0.5 / scale, L * 0.03);
    g.beginPath();
    g.moveTo(L * 0.2, -W * 1.02);
    g.lineTo(L * 0.1, -W * 0.3);
    g.moveTo(L * 0.02, W * 0.98);
    g.lineTo(L * 0.1, W * 0.36);
    g.stroke();
  }
}

function paintLeaf(g: G, L: number, wide: number, color: Color, tone: Color, scale: number): void {
  const W = L * 0.3 * wide;
  const ink = Math.max(0.9 / scale, L * 0.07);
  const blade = (): void => {
    g.beginPath();
    g.moveTo(-L * 0.42, 0);
    g.quadraticCurveTo(-L * 0.05, -W * 1.9, L * 0.5, 0);
    g.quadraticCurveTo(-L * 0.05, W * 1.9, -L * 0.42, 0);
    g.closePath();
  };
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = INK;
  g.lineWidth = ink * 2;
  blade();
  g.stroke();
  blade();
  g.fillStyle = color;
  g.fill();
  g.beginPath();
  g.moveTo(-L * 0.42, 0);
  g.lineTo(L * 0.5, 0);
  g.quadraticCurveTo(-L * 0.05, W * 1.9, -L * 0.42, 0);
  g.fillStyle = tone;
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(0.6 / scale, L * 0.045);
  g.beginPath();
  g.moveTo(-L * 0.5, 0);
  g.lineTo(L * 0.36, 0);
  g.stroke();
}

/** 껍데기 조각: 모난 조각 셋 가운데 하나 */
function paintShard(g: G, L: number, variant: number, color: Color, tone: Color, scale: number): void {
  const r = L * 0.5;
  const shapes: ReadonlyArray<readonly number[]> = [
    [-0.9, -0.3, 0.2, -0.95, 1, 0.1, -0.1, 0.8],
    [-0.8, 0.5, -0.3, -0.9, 0.9, -0.4, 0.6, 0.7],
    [-1, 0, 0, -0.75, 0.95, 0.55],
  ];
  const pts = shapes[variant % shapes.length]!;
  const path = (): void => {
    g.beginPath();
    g.moveTo(pts[0]! * r, pts[1]! * r);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i]! * r, pts[i + 1]! * r);
    g.closePath();
  };
  g.lineJoin = 'miter';
  path();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1.8 / scale, L * 0.14);
  g.stroke();
  g.fillStyle = color;
  g.fill();
  // 그림자 면: 아래 모서리 쪽
  g.save();
  path();
  g.clip();
  g.fillStyle = tone;
  g.beginPath();
  g.moveTo(-r, r * 0.25);
  g.lineTo(r, r * 0.05);
  g.lineTo(r, r);
  g.lineTo(-r, r);
  g.closePath();
  g.fill();
  g.restore();
}

/** 재: 타다 남은 종잇조각 */
function paintAsh(g: G, L: number, wide: number, color: Color, tone: Color, scale: number): void {
  const r = L * 0.5;
  const W = wide;
  g.lineJoin = 'miter';
  g.beginPath();
  g.moveTo(-r, -r * 0.3 * W);
  g.lineTo(-r * 0.1, -r * 0.8 * W);
  g.lineTo(r, -r * 0.1 * W);
  g.lineTo(r * 0.4, r * 0.7 * W);
  g.lineTo(-r * 0.5, r * 0.6 * W);
  g.closePath();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1.4 / scale, L * 0.14);
  g.stroke();
  g.fillStyle = color;
  g.fill();
  g.beginPath();
  g.moveTo(-r * 0.1, -r * 0.8 * W);
  g.lineTo(r, -r * 0.1 * W);
  g.lineTo(r * 0.2, -r * 0.05 * W);
  g.closePath();
  g.fillStyle = tone;
  g.fill();
}

/** 대장 표식(볏 관). 머리 위 표식과 같은 꼴이라 벗겨져 날아가는 것으로 읽힌다 */
function paintCrown(g: G, L: number, color: Color, tone: Color, scale: number): void {
  const k = L / 20;
  g.save();
  g.scale(k, k);
  g.translate(0, 7.5);
  const path = (): void => {
    g.beginPath();
    g.moveTo(-8.5, 0);
    g.lineTo(-8.5, -4);
    g.quadraticCurveTo(-10.5, -11, -6, -11.5);
    g.quadraticCurveTo(-2.6, -11.8, -2.8, -7);
    g.quadraticCurveTo(-3.2, -15.5, 0.4, -15.5);
    g.quadraticCurveTo(4, -15.5, 3.2, -7);
    g.quadraticCurveTo(3.4, -11.6, 6.6, -11);
    g.quadraticCurveTo(10.6, -10, 8.5, -4);
    g.lineTo(8.5, 0);
    g.closePath();
  };
  g.lineJoin = 'round';
  path();
  g.strokeStyle = P.white;
  g.lineWidth = 6.4;
  g.stroke();
  g.strokeStyle = INK;
  g.lineWidth = Math.max(3, 1.6 / (scale * k));
  g.stroke();
  g.fillStyle = color;
  g.fill();
  g.save();
  path();
  g.clip();
  g.fillStyle = tone;
  g.fillRect(1.5, -16, 9, 17);
  g.fillStyle = INK;
  g.fillRect(-9, -3.4, 18, 1.5);
  g.restore();
  g.restore();
}

function paintShape(g: G, kind: number, size: number, level: number, color: Color, tone: Color, scale: number): void {
  switch (kind) {
    case PKind.feather:
      paintFeather(g, size, WIDTHS[level]!, color, tone, scale);
      break;
    case PKind.leaf:
      paintLeaf(g, size, WIDTHS[level]!, color, tone, scale);
      break;
    case PKind.ash:
      paintAsh(g, size, WIDTHS[level]!, color, tone, scale);
      break;
    case PKind.shell:
      paintShard(g, size, level, color, tone, scale);
      break;
    case PKind.crown:
      paintCrown(g, size, color, tone, scale);
      break;
  }
}
