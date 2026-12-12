/**
 * 장단. 장구 구음을 박 자리(pulse)에 적은 표다.
 *
 * 구음
 *  덩   양손. 궁편(쿵)과 채편(덕)을 함께 친다. 장단의 머리
 *  쿵   궁편(왼쪽, 낮은 가죽)
 *  덕   채편(오른쪽, 높은 가죽을 채로)
 *  기덕 겹채. 채 끝으로 살짝 굴린 뒤 덕
 *  더러러러 굴림채. 채를 가죽 위에서 튀긴다
 *  더   채 끝으로 가볍게 한 번
 *
 * 자리는 0 부터 센다. 굿거리·자진모리는 3소박 4박(12), 세마치는 3소박 3박(9),
 * 엇모리는 3+2+3+2(10), 휘모리는 2소박 4박(8).
 * 장구 기본형([0])은 널리 쓰는 구음을 옮긴 것이다. 변형·북·꽹과리·징은 그 뼈대 위에 얹은 편곡이다.
 */

export type Stroke = 'deong' | 'kung' | 'deok' | 'gideok' | 'deo' | 'roll';

export interface Hit {
  /** 박 자리 (0 부터) */
  p: number;
  s: Stroke;
  /** 세기 0..1 (기본: 덩 1 · 쿵 0.85 · 덕 0.8 · 기덕 0.75 · 더 0.45 · 굴림 0.6) */
  v?: number;
  /** 굴림채가 이어지는 길이(박 자리 수) */
  span?: number;
}

/** 북: dung 가죽 · tak 북통 */
export interface BukHit {
  p: number;
  s: 'dung' | 'tak';
  v?: number;
}

/** 꽹과리: gaeng 열어 친다(갱) · gaet 막아 친다(갯) · gae 가볍게(개) */
export interface KkwaengHit {
  p: number;
  s: 'gaeng' | 'gaet' | 'gae';
  v?: number;
}

export interface Jangdan {
  /** MusicState.jangdan 의 번호 */
  id: number;
  key: 'gutgeori' | 'jajinmori' | 'hwimori' | 'eonmori' | 'semachi';
  name: string;
  /** 한 장단의 박 자리 수 */
  pulses: number;
  /** 큰 박의 묶음 */
  groups: readonly number[];
  /** 빠르기: 분당 박 자리 수 [느릴 때, 빠를 때] */
  ppm: readonly [number, number];
  /** 장구 가락. [0] 이 기본형, 나머지는 변형 */
  janggu: readonly (readonly Hit[])[];
  /** 맺는 가락(네 장단마다 끝에서) */
  fill: readonly Hit[];
  buk: readonly BukHit[];
  kkwaeng: readonly (readonly KkwaengHit[])[];
  /** 징이 울리는 자리 */
  jing: readonly number[];
  /** 징을 몇 장단마다 치나 */
  jingEvery: number;
}

const D = (p: number, v?: number): Hit => ({ p, s: 'deong', v });
const K = (p: number, v?: number): Hit => ({ p, s: 'kung', v });
const T = (p: number, v?: number): Hit => ({ p, s: 'deok', v });
const G = (p: number, v?: number): Hit => ({ p, s: 'gideok', v });
const d = (p: number, v?: number): Hit => ({ p, s: 'deo', v });
const R = (p: number, span: number, v?: number): Hit => ({ p, s: 'roll', span, v });

const B = (p: number, v?: number): BukHit => ({ p, s: 'dung', v });
const b = (p: number, v?: number): BukHit => ({ p, s: 'tak', v });

const Q = (p: number, v?: number): KkwaengHit => ({ p, s: 'gaeng', v });
const q = (p: number, v?: number): KkwaengHit => ({ p, s: 'gae', v });
const x = (p: number, v?: number): KkwaengHit => ({ p, s: 'gaet', v });

/** 굿거리: 덩 – 기덕 | 쿵 더러러러 | 쿵 – 기덕 | 쿵 더러러러 */
const gutgeori: Jangdan = {
  id: 0,
  key: 'gutgeori',
  name: '굿거리',
  pulses: 12,
  groups: [3, 3, 3, 3],
  ppm: [186, 228],
  janggu: [
    [D(0), G(2), K(3), R(4, 2), K(6), G(8), K(9), R(10, 2)],
    [D(0), T(2), K(3), d(4), T(5, 0.6), K(6), G(8), K(9), R(10, 2)],
    [D(0), G(2), K(3), R(4, 2), K(6), d(7), G(8), K(9), T(10, 0.7), T(11, 0.6)],
  ],
  fill: [D(0), T(2), K(3), T(4, 0.7), D(6), G(8), D(9)],
  buk: [B(0), b(3, 0.5), B(6, 0.8), b(9, 0.5)],
  kkwaeng: [
    [Q(0), x(2), Q(3), x(5), Q(6), x(8), Q(9), q(10), Q(11, 0.8)],
    [Q(0), q(1), x(2), Q(3), x(5), Q(6), q(7), x(8), Q(9), x(11)],
  ],
  jing: [0],
  jingEvery: 1,
};

/** 자진모리: 덩 – – | 쿵 – – | 쿵 – 덕 | 쿵 – – */
const jajinmori: Jangdan = {
  id: 1,
  key: 'jajinmori',
  name: '자진모리',
  pulses: 12,
  groups: [3, 3, 3, 3],
  ppm: [300, 378],
  janggu: [
    [D(0), K(3), K(6), T(8), K(9)],
    [D(0), T(2), K(3), T(5), K(6), T(8), K(9)],
    [D(0), K(3), T(4, 0.6), K(6), T(8), K(9), T(11, 0.6)],
    [D(0), d(1), T(2), K(3), d(4), T(5), K(6), T(8), K(9), T(11, 0.7)],
  ],
  fill: [D(0), D(3), K(6), T(7), T(8), D(9)],
  buk: [B(0), B(3, 0.6), B(6, 0.8), b(8, 0.6), B(9, 0.7)],
  kkwaeng: [
    [Q(0), q(2), Q(3), q(5), Q(6), q(7), Q(8), Q(9)],
    [Q(0), x(2), Q(3), x(5), Q(6), q(7), Q(8), x(9), q(11)],
  ],
  jing: [0],
  jingEvery: 1,
};

/** 휘모리: 덩 – | 덕 덕 | 쿵 덕 | 쿵 – */
const hwimori: Jangdan = {
  id: 2,
  key: 'hwimori',
  name: '휘모리',
  pulses: 8,
  groups: [2, 2, 2, 2],
  ppm: [384, 452],
  janggu: [
    [D(0), T(2), T(3), K(4), T(5), K(6)],
    [D(0), T(2), K(4), T(5), K(6), T(7, 0.7)],
    [D(0), d(1), T(2), T(3), K(4), T(5), K(6), d(7)],
  ],
  fill: [D(0), D(2), K(4), T(5), D(6)],
  buk: [B(0), b(2, 0.6), B(4, 0.8), B(6, 0.7)],
  kkwaeng: [
    [Q(0), x(2), q(3), Q(4), q(5), Q(6)],
    [Q(0), q(1), Q(2), Q(4), q(5), Q(6), q(7)],
  ],
  jing: [0],
  jingEvery: 2,
};

/** 엇모리: 덩 – 덕 | 쿵 – | 쿵 – 덕 | 쿵 – */
const eonmori: Jangdan = {
  id: 3,
  key: 'eonmori',
  name: '엇모리',
  pulses: 10,
  groups: [3, 2, 3, 2],
  ppm: [252, 316],
  janggu: [
    [D(0), T(2), K(3), K(5), T(7), K(8)],
    [D(0), T(2), K(3), T(4), K(5), T(7), K(8)],
    [D(0), T(2), K(3), T(4), K(5), d(6), T(7), K(8), d(9)],
  ],
  fill: [D(0), T(2), D(3), K(5), T(6), T(7), D(8)],
  buk: [B(0), b(2, 0.5), B(3, 0.7), B(5, 0.8), b(7, 0.5), B(8, 0.7)],
  kkwaeng: [
    [Q(0), x(2), Q(3), Q(5), x(7), Q(8)],
    [Q(0), q(1), x(2), Q(3), q(4), Q(5), x(7), Q(8), q(9)],
  ],
  jing: [0],
  jingEvery: 1,
};

/** 세마치: 덩 – – | 덩 – 덕 | 쿵 덕 – */
const semachi: Jangdan = {
  id: 4,
  key: 'semachi',
  name: '세마치',
  pulses: 9,
  groups: [3, 3, 3],
  ppm: [252, 312],
  janggu: [
    [D(0), D(3), T(5), K(6), T(7)],
    [D(0), T(2), D(3), T(5), K(6), T(7)],
    [D(0), K(3), T(5), K(6), T(7), d(8)],
  ],
  fill: [D(0), D(3), T(4), T(5), D(6)],
  buk: [B(0), B(3, 0.7), b(5, 0.5), B(6, 0.8)],
  kkwaeng: [
    [Q(0), Q(3), x(5), Q(6), q(7)],
    [Q(0), q(2), Q(3), x(5), Q(6), q(7), x(8)],
  ],
  jing: [0],
  jingEvery: 2,
};

/** MusicState.jangdan 번호 순서 */
export const JANGDAN: readonly Jangdan[] = [gutgeori, jajinmori, hwimori, eonmori, semachi];

export const jangdanOf = (id: number | undefined, fallback = 1): Jangdan =>
  JANGDAN[id !== undefined && id >= 0 && id < JANGDAN.length ? Math.floor(id) : fallback]!;

const STROKE_WEIGHT: Record<Stroke, number> = { deong: 1, kung: 0.8, deok: 0.6, gideok: 0.6, roll: 0.35, deo: 0.25 };

/** 기본형에서 읽은 박 자리마다의 무게 0..1. 가락(줄·피리)이 어디에 음을 놓을지 정할 때 쓴다 */
export function accents(j: Jangdan): number[] {
  const out = new Array<number>(j.pulses).fill(0);
  for (const h of j.janggu[0]!) {
    const i = Math.floor(h.p);
    out[i] = Math.max(out[i]!, STROKE_WEIGHT[h.s]);
  }
  return out;
}

/** 큰 박이 시작하는 박 자리들. 굿거리 → [0,3,6,9], 엇모리 → [0,3,5,8] */
export function beatStarts(j: Jangdan): number[] {
  const out: number[] = [];
  let p = 0;
  for (const g of j.groups) {
    out.push(p);
    p += g;
  }
  return out;
}

/** 큰 박 단위의 자리(소수 가능)를 박 자리로. 2.5 → 셋째 큰 박의 가운데 */
export function beatToPulse(j: Jangdan, beat: number): number {
  const starts = beatStarts(j);
  const n = starts.length;
  const whole = Math.floor(beat / n);
  const b = beat - whole * n;
  const i = Math.min(n - 1, Math.floor(b));
  return whole * j.pulses + starts[i]! + (b - i) * j.groups[i]!;
}

/** 구음으로 읽는다(테스트와 검사 도구용). '덩 – 기덕 쿵 더러러러 – …' */
export function spell(hits: readonly Hit[], pulses: number): string {
  const names: Record<Stroke, string> = { deong: '덩', kung: '쿵', deok: '덕', gideok: '기덕', deo: '더', roll: '더러러러' };
  const cells = new Array<string>(pulses).fill('–');
  for (const h of hits) {
    cells[Math.floor(h.p)] = names[h.s];
    if (h.s === 'roll') for (let k = 1; k < (h.span ?? 1); k++) cells[Math.floor(h.p) + k] = '';
  }
  return cells.filter((c) => c !== '').join(' ');
}
