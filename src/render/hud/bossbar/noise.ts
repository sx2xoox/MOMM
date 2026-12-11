/**
 * 부적의 결을 만드는 난수. 같은 씨앗이면 같은 종이, 같은 획, 같은 탄 자국이 나온다.
 * 프레임마다 흔들리지 않게 전부 위치(x, y)와 씨앗에서만 값을 뽑는다.
 */

/** 정수 하나 → [0, 1) */
export function hash01(n: number): number {
  let h = Math.imul(n | 0, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 두 정수 → [0, 1) */
export function hash2(a: number, b: number): number {
  return hash01(Math.imul(a | 0, 0x27d4eb2d) ^ (b | 0));
}

/** 1차원 값 잡음 (부드럽게 이어진다) → [0, 1) */
export function vnoise(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const a = hash2(i, seed);
  const b = hash2(i + 1, seed);
  const t = f * f * (3 - 2 * f);
  return a + (b - a) * t;
}

/** 2차원 값 잡음 (부드럽게 이어진다) → [0, 1) */
export function vnoise2(x: number, y: number, seed: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = x - i;
  const fy = y - j;
  const tx = fx * fx * (3 - 2 * fx);
  const ty = fy * fy * (3 - 2 * fy);
  const a = hash2(i, hash2(j, seed) * 4294967296);
  const b = hash2(i + 1, hash2(j, seed) * 4294967296);
  const c = hash2(i, hash2(j + 1, seed) * 4294967296);
  const d = hash2(i + 1, hash2(j + 1, seed) * 4294967296);
  const top = a + (b - a) * tx;
  const bot = c + (d - c) * tx;
  return top + (bot - top) * ty;
}

/** 두 겹 잡음 → 대략 [0, 1) */
export function fbm(x: number, seed: number): number {
  return vnoise(x, seed) * 0.66 + vnoise(x * 2.7 + 17.3, seed + 101) * 0.34;
}

/** 문자열 → 씨앗 */
export function seedOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 작은 결정적 난수 (입자용). Math.random 대신: 같은 장면은 같은 재가 날린다 */
export class Dice {
  private s: number;
  constructor(seed: number) {
    this.s = (seed >>> 0) || 0x2545f491;
  }
  reseed(seed: number): void {
    this.s = (seed >>> 0) || 0x2545f491;
  }
  /** [0, 1) */
  next(): number {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x >>> 0;
    return this.s / 4294967296;
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  /** -1 또는 1 */
  sign(): number {
    return this.next() < 0.5 ? -1 : 1;
  }
}
