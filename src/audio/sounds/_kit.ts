/**
 * 소리 재료. 가죽·나무·대나무·쇠·사기·얼음·바람·목청 — 여러 소리가 함께 쓰는 겹을 만든다.
 * 새 소리는 여기 재료를 몇 개 겹쳐서 만든다. 재료에 없는 것만 겹을 직접 적는다.
 */
import type { Curve, Env, Formant, Layer, ModalLayer, Mode, NoiseLayer, OscLayer, Pt, VoiceLayer } from '../recipe';

type Common = Pick<ModalLayer, 'gain' | 'at' | 'pan' | 'repeat' | 'filters' | 'drive'>;

// ── 울림통 ────────────────────────────────────────────────────────

/**
 * 가죽(막)의 울림. ring 은 맨 아래 울림이 사그라지는 시간, bright 는 윗울림의 양.
 * 윗울림을 넉넉히 둔다 — 맨 아래 울림만 크면 작은 스피커에서는 북이 들리지 않는다.
 */
export function skinModes(ring: number, bright = 1): Mode[] {
  return [
    [1, 1, ring],
    [1.59, 0.85 * bright, ring * 0.75],
    [2.14, 0.7 * bright, ring * 0.6],
    [2.3, 0.6 * bright, ring * 0.55],
    [2.65, 0.5 * bright, ring * 0.48],
    [2.92, 0.42 * bright, ring * 0.42],
    [3.16, 0.34 * bright, ring * 0.38],
    [3.5, 0.28 * bright, ring * 0.32],
    [4.06, 0.2 * bright, ring * 0.26],
    [4.6, 0.14 * bright, ring * 0.22],
    [5.14, 0.1 * bright, ring * 0.18],
  ];
}

/**
 * 가죽을 친다. 처음에는 가죽이 당겨져 높고(drop 반음), 곧 제 높이로 내려앉는다.
 * slap 은 채나 손바닥이 닿는 소리의 양, slapHz 는 그 소리의 높이.
 */
export function skin(
  f: number,
  ring: number,
  o: Common & { drop?: number; bright?: number; slap?: number; slapHz?: number } = {},
): Layer[] {
  const { drop = 3, bright = 1, slap = 0.5, slapHz = 2200, ...rest } = o;
  const layers: Layer[] = [
    {
      kind: 'modal',
      freq: f,
      modes: skinModes(ring, bright),
      bend: [
        [0, drop],
        [0.025, drop * 0.35],
        [0.09, 0],
      ],
      ...rest,
    },
  ];
  if (slap > 0) {
    layers.push({
      kind: 'noise',
      gain: (rest.gain ?? 1) * slap * 2.2,
      at: rest.at,
      pan: rest.pan,
      repeat: rest.repeat,
      env: { a: 0.0005, d: 0.02 + 26 / slapHz },
      filters: [
        { type: 'bp', f: slapHz, q: 0.8 },
        { type: 'hp', f: Math.min(500, slapHz * 0.3) },
      ],
    });
  }
  return layers;
}

/** 속 빈 나무(목탁). 맨 아래 울림이 거의 전부다 */
export function wood(f: number, ring: number, o: Common & { hard?: number } = {}): Layer[] {
  const { hard = 0.5, ...rest } = o;
  return [
    {
      kind: 'modal',
      freq: f,
      modes: [
        [1, 1, ring],
        [2.76, 0.3 * (0.5 + hard), ring * 0.5],
        [5.4, 0.12 * (0.5 + hard), ring * 0.3],
        [8.93, 0.05 * hard, ring * 0.2],
      ],
      ...rest,
    },
    {
      kind: 'noise',
      gain: (rest.gain ?? 1) * (0.25 + 0.5 * hard),
      at: rest.at,
      pan: rest.pan,
      repeat: rest.repeat,
      env: { a: 0.0003, d: 0.012 },
      filters: [{ type: 'bp', f: Math.min(6000, f * 3.2), q: 0.8 }],
    },
  ];
}

/** 쪼갠 대나무(죽비). 대쪽끼리 맞부딪는 짧은 소리가 몇 번 겹친다 */
export function bamboo(f: number, ring: number, o: Common = {}): Layer[] {
  const g = o.gain ?? 1;
  return [
    {
      kind: 'modal',
      freq: f,
      modes: [
        [1, 1, ring],
        [2.05, 0.55, ring * 0.6],
        [3.3, 0.4, ring * 0.5],
        [4.9, 0.22, ring * 0.3],
        [6.8, 0.12, ring * 0.2],
      ],
      ...o,
    },
    {
      kind: 'noise',
      gain: g * 0.36,
      at: o.at,
      pan: o.pan,
      env: { a: 0.0002, d: 0.03 },
      filters: [
        { type: 'bp', f: 2400, q: 0.7 },
        { type: 'lp', f: 7000 },
      ],
      repeat: { n: 3, every: 0.0065, decay: 0.6, jitter: 0.3 },
    },
  ];
}

/** 놋쇠 판(꽹과리). 울림이 서로 어긋나 쨍하다 */
export const BRASS_PLATE: readonly Mode[] = [
  [1, 0.55, 1],
  [1.52, 0.5, 0.8],
  [2.09, 0.95, 0.9],
  [2.66, 0.7, 0.7],
  [3.31, 0.85, 0.6],
  [3.94, 0.55, 0.5],
  [4.73, 0.6, 0.45],
  [5.52, 0.42, 0.36],
  [6.6, 0.36, 0.3],
  [7.9, 0.26, 0.24],
  [9.4, 0.2, 0.18],
  [11.3, 0.13, 0.13],
];

/** 큰 놋쇠 판(징). 천으로 싼 채로 쳐서 윗울림이 뒤늦게 피어난다 */
export const BRASS_GONG: readonly Mode[] = [
  [1, 1, 1],
  [1.98, 0.8, 0.78, 0.03],
  [2.42, 0.62, 0.64, 0.06],
  [2.97, 0.56, 0.55, 0.09],
  [3.6, 0.46, 0.46, 0.12],
  [4.4, 0.38, 0.38, 0.15],
  [5.3, 0.3, 0.3, 0.18],
  [6.5, 0.22, 0.24, 0.2],
  [7.7, 0.15, 0.19, 0.22],
  [9.1, 0.1, 0.15, 0.24],
  [10.8, 0.06, 0.12, 0.26],
];

/** 작은 종(방울) */
export const BELL: readonly Mode[] = [
  [1, 1, 1],
  [1.51, 0.5, 0.7],
  [2.37, 0.65, 0.6],
  [3.11, 0.3, 0.4],
  [4.2, 0.24, 0.3],
  [5.43, 0.12, 0.22],
];

/** 얇은 놋쇠 닢(엽전) */
export const COIN: readonly Mode[] = [
  [1, 1, 1],
  [1.73, 0.6, 0.75],
  [2.34, 0.45, 0.6],
  [3.18, 0.4, 0.5],
  [4.3, 0.22, 0.35],
];

/** 사기(장독) */
export const CLAY: readonly Mode[] = [
  [1, 1, 1],
  [1.71, 0.6, 0.7],
  [2.52, 0.5, 0.5],
  [3.43, 0.3, 0.35],
  [4.61, 0.18, 0.25],
];

/** 얼음·유리 */
export const ICE: readonly Mode[] = [
  [1, 1, 1],
  [1.62, 0.6, 0.72],
  [2.45, 0.5, 0.58],
  [3.3, 0.4, 0.42],
  [4.6, 0.22, 0.3],
  [6.1, 0.12, 0.2],
];

/** 울림 표의 사그라지는 시간에 ring 을 곱해 겹으로 만든다 */
export function struck(table: readonly Mode[], f: number, ring: number, o: Common & Pick<ModalLayer, 'bend' | 'beat'> = {}): ModalLayer {
  return {
    kind: 'modal',
    freq: f,
    modes: table.map((m): Mode => (m[3] === undefined ? [m[0], m[1], m[2] * ring] : [m[0], m[1], m[2] * ring, m[3]])),
    ...o,
  };
}

// ── 잡음 ──────────────────────────────────────────────────────────

/** 바람·숨: 띠로 거른 잡음이 f0 에서 f1 로 움직인다 */
export function air(
  f: Curve,
  env: Env,
  o: Pick<NoiseLayer, 'gain' | 'at' | 'pan' | 'grain' | 'color' | 'tremolo' | 'repeat'> & { q?: number } = {},
): NoiseLayer {
  const { q = 1, ...rest } = o;
  return { kind: 'noise', env, filters: [{ type: 'bp', f, q }], ...rest };
}

/** 닿는 순간의 짧은 소리 */
export function tick(hz: number, len = 0.008, o: Pick<NoiseLayer, 'gain' | 'at' | 'pan' | 'repeat'> = {}): NoiseLayer {
  return {
    kind: 'noise',
    env: { a: 0.0002, d: len },
    filters: [
      { type: 'hp', f: hz * 0.5 },
      { type: 'lp', f: Math.min(16000, hz * 2.5) },
    ],
    ...o,
  };
}

/** 묵직하게 떨어지는 낮은 소리 */
export function thump(
  f0: number,
  f1: number,
  len: number,
  o: Pick<OscLayer, 'gain' | 'at' | 'pan' | 'repeat' | 'drive'> = {},
): OscLayer {
  return {
    kind: 'osc',
    wave: 'sine',
    freq: [
      [0, f0],
      [len * 0.35, f0 * 0.4 + f1 * 0.6],
      [len, f1],
    ],
    env: { a: 0.001, d: len },
    ...o,
  };
}

/** 깃털 뭉치가 터지는 소리 */
export function feathers(len = 0.16, o: Pick<NoiseLayer, 'gain' | 'at' | 'pan'> = {}): NoiseLayer {
  return {
    kind: 'noise',
    color: 'pink',
    env: [
      [0, 0],
      [0.008, 1],
      [len * 0.4, 0.45],
      [len, 0],
    ],
    filters: [
      {
        type: 'bp',
        f: [
          [0, 1500],
          [len, 500],
        ],
        q: 0.7,
      },
    ],
    grain: { rate: 220, len: 0.006 },
    ...o,
  };
}

// ── 목청 ──────────────────────────────────────────────────────────

/** 닭 목구멍의 모음 자리 [F1, F2, F3]. 사람보다 목이 짧아 전부 높다 */
export const VOWEL = {
  o: [820, 1450, 3300],
  u: [620, 1150, 3100],
  a: [1250, 2150, 3600],
  e: [980, 2700, 3900],
  i: [540, 3100, 4200],
} as const;
export type VowelName = keyof typeof VOWEL;

const FORMANT_GAIN = [1, 0.75, 0.32];
const FORMANT_Q = [5, 7, 8];

/** 모음 하나 */
export function vowel(name: VowelName, scale = 1): Formant[] {
  return VOWEL[name].map((f, k) => ({ f: f * scale, q: FORMANT_Q[k], gain: FORMANT_GAIN[k] }));
}

/** 시간에 따라 모음이 바뀐다: [[0,'o'],[0.2,'i'],…] */
export function vowels(path: readonly (readonly [number, VowelName])[], scale = 1): Formant[] {
  return [0, 1, 2].map((k) => ({
    f: path.map(([t, v]): Pt => [t, VOWEL[v][k]! * scale]),
    q: FORMANT_Q[k],
    gain: FORMANT_GAIN[k],
  }));
}

/** 닭 소리 한 마디 */
export function cry(
  f0: Curve,
  env: Env,
  formants: readonly Formant[],
  o: Omit<VoiceLayer, 'kind' | 'f0' | 'env' | 'formants'> = {},
): VoiceLayer {
  return { kind: 'voice', f0, env, formants, rough: 0.35, jitter: 0.02, breath: 0.15, tilt: 3600, dry: 0.06, ...o };
}

/** 음이름 → Hz. midi 69 = 440 */
export const hz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);
