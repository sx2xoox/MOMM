/**
 * 조(調)와 가락의 씨앗.
 * 음계는 다섯 음이고, 음마다 내는 법(시김새)이 정해져 있다 — 떠는 음, 꺾는 음, 흘리는 음.
 * 이게 빠지면 그냥 5음계 장난감 소리가 된다.
 */
import type { Ornament } from '../recipe';

export interface Degree {
  /** 본청에서 몇 반음 위인가 */
  semi: number;
  orn: Ornament;
}

export interface Mode {
  key: 'gyemyeon' | 'pyeong' | 'menari';
  name: string;
  /** 본청부터 한 옥타브, 올라가는 순서 */
  degrees: readonly Degree[];
}

/** 계면조: 라-시(도에서 꺾어 내린다)-레-미(떤다)-솔. 슬프고 무겁다 */
export const GYEMYEON: Mode = {
  key: 'gyemyeon',
  name: '계면조',
  degrees: [
    { semi: 0, orn: 'plain' },
    { semi: 2, orn: 'break' },
    { semi: 5, orn: 'plain' },
    { semi: 7, orn: 'vib' },
    { semi: 10, orn: 'plain' },
  ],
};

/** 평조: 솔-라-도-레-미. 밝고 편안하다 */
export const PYEONG: Mode = {
  key: 'pyeong',
  name: '평조',
  degrees: [
    { semi: 0, orn: 'plain' },
    { semi: 2, orn: 'plain' },
    { semi: 5, orn: 'vib' },
    { semi: 7, orn: 'plain' },
    { semi: 9, orn: 'plain' },
  ],
};

/** 메나리: 미-솔(흘려 내린다)-라(떤다)-도-레. 산골 소리. 메마르고 처량하다 */
export const MENARI: Mode = {
  key: 'menari',
  name: '메나리',
  degrees: [
    { semi: 0, orn: 'plain' },
    { semi: 3, orn: 'fall' },
    { semi: 5, orn: 'vib' },
    { semi: 8, orn: 'plain' },
    { semi: 10, orn: 'plain' },
  ],
};

/** 음계의 index 번째 음. 음수와 5 이상은 옥타브를 넘는다 */
export function pitchOf(mode: Mode, tonic: number, index: number): { midi: number; orn: Ornament } {
  const n = mode.degrees.length;
  const oct = Math.floor(index / n);
  const d = mode.degrees[index - oct * n]!;
  return { midi: tonic + oct * 12 + d.semi, orn: d.orn };
}

export const midiToHz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** 가락 한 토막: [큰 박 자리, 음계의 몇째 음, 길이(큰 박)] 의 목록 */
export type Motif = readonly (readonly [number, number, number])[];

export interface MotifTable {
  /** 한 토막이 차지하는 큰 박 수 */
  beats: number;
  /** 여는 토막들 */
  open: readonly Motif[];
  /** 맺는 토막들 (본청으로 돌아온다) */
  close: readonly Motif[];
}

/** 제목 화면의 피리: 길게 뽑고, 쉬고, 다시 뽑는다 */
export const FLUTE_LONE: MotifTable = {
  beats: 4,
  open: [
    [[0, 3, 2.5], [3, 2, 1]],
    [[0, 0, 3]],
    [[0.5, 2, 1], [1.5, 3, 1.5], [3, 1, 1]],
    [[0, 5, 2], [2, 3, 2]],
    [[0, 1, 1], [1, 0, 2.5]],
    [[0, -2, 2], [2, 0, 2]],
  ],
  close: [
    [[0, 1, 1.5], [1.5, 0, 2.5]],
    [[0, -2, 1], [1, 0, 3]],
  ],
};

/** 굴의 줄 소리: 느긋하게 오르내린다 */
export const ZITHER_DEN: MotifTable = {
  beats: 4,
  open: [
    [[0, 0, 1], [1, 2, 1], [2, 3, 1], [3, 2, 1]],
    [[0, 4, 1.5], [1.5, 3, 0.5], [2, 2, 2]],
    [[0, 2, 1], [1, 1, 1], [2, 0, 2]],
    [[0, 3, 1], [1, 4, 1], [2, 5, 2]],
    [[0, 0, 2], [2, -1, 1], [3, 0, 1]],
    [[0.67, 2, 0.33], [1, 3, 1], [2, 4, 1], [3, 3, 1]],
  ],
  close: [
    [[0, 1, 1], [1, 2, 1], [2, 0, 2]],
    [[0, 3, 1], [1, 1, 1], [2, 0, 2]],
  ],
};

/** 우두머리의 피리: 두 장단에 걸쳐 길게 내지르고 짧게 꺾는다 */
export const FLUTE_BOSS: MotifTable = {
  beats: 8,
  open: [
    [[0, 3, 3], [3, 4, 1], [4, 3, 2], [6, 2, 2]],
    [[0, 5, 2], [2, 4, 1], [3, 3, 1], [4, 2, 3]],
    [[0, 0, 1], [1, 2, 1], [2, 3, 2], [4, 5, 3]],
    [[0, 3, 1.5], [1.5, 2, 0.5], [2, 3, 2], [4, 1, 1], [5, 0, 3]],
    [[0, 6, 4], [4, 5, 2], [6, 3, 2]],
    [[1, 2, 1], [2, 3, 1], [3, 5, 1], [4, 3, 4]],
  ],
  close: [
    [[0, 2, 2], [2, 1, 2], [4, 0, 4]],
    [[0, 3, 2], [2, 1, 1], [3, 0, 5]],
  ],
};

/** 밤을 지킨 뒤의 줄 소리: 세 박으로 가볍게 */
export const ZITHER_FEAST: MotifTable = {
  beats: 3,
  open: [
    [[0, 0, 1], [1, 2, 1], [2, 3, 1]],
    [[0, 4, 1], [1, 3, 1], [2, 2, 1]],
    [[0, 3, 2], [2, 4, 1]],
    [[0, 5, 1], [1, 4, 1], [2, 3, 1]],
  ],
  close: [
    [[0, 2, 1], [1, 1, 1], [2, 0, 1]],
    [[0, 0, 3]],
  ],
};

/** 싸움의 줄 소리: 낮은 박에는 아래 음, 덕에는 위 음. 두 장단을 돌며 되풀이한다 */
export const OSTINATO_LOW: readonly (readonly number[])[] = [
  [0, 0, -2, 0],
  [0, -1, 0, -2],
  [0, 0, 1, 0],
  [-2, 0, -2, -1],
];
export const OSTINATO_HIGH: readonly (readonly number[])[] = [
  [2, 3, 2, 4],
  [3, 2, 3, 5],
  [2, 2, 3, 2],
  [4, 3, 2, 3],
];
