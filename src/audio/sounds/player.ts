/**
 * 밤손님의 소리: 회피, 맞음, 쓰러짐, 부축, 회복, 낟알이 차서 한 단계 오름.
 */
import { defineSound } from '../registry';
import type { Layer } from '../recipe';
import { BRASS_GONG, air, hz, skin, struck, thump, tick } from './_kit';

// 회피: 옷자락이 바람을 가른다.
defineSound(
  'dash',
  {
    level: 0.17,
    layers: [
      air(
        [
          [0, 480],
          [0.07, 2300],
          [0.22, 800],
        ],
        [
          [0, 0],
          [0.025, 1],
          [0.1, 0.55],
          [0.22, 0],
        ],
        { q: 1.1 },
      ),
      { kind: 'noise', gain: 0.5, env: { a: 0.003, d: 0.06 }, filters: [{ type: 'lp', f: 340 }] },
    ],
  },
  { voices: 2, gap: 80, variants: 2 },
);

// 맞았다: 몸이 받는 둔한 소리와, 귀에 걸리는 어긋난 두 음.
defineSound(
  'hurt',
  {
    level: 0.74,
    layers: [
      thump(200, 80, 0.12, { gain: 0.8 }),
      air(1100, { a: 0.001, d: 0.07 }, { gain: 1.4, q: 0.8 }),
      { kind: 'osc', wave: 'tri', freq: [[0, 330], [0.2, 300]], gain: 0.3, env: { a: 0.004, d: 0.2 } },
      { kind: 'osc', wave: 'tri', freq: [[0, 311], [0.2, 277]], gain: 0.3, env: { a: 0.004, d: 0.2 } },
      // 헉, 하고 새는 숨
      {
        kind: 'voice',
        f0: [[0, 210], [0.16, 130]],
        gain: 0.45,
        env: [[0, 0], [0.015, 1], [0.16, 0]],
        rough: 0.5,
        breath: 0.6,
        formants: [{ f: 700, q: 4 }, { f: 1300, q: 5, gain: 0.6 }],
      },
    ],
    drive: 0.15,
  },
  { voices: 2, gap: 120, prio: 3, carry: 3 },
);

// 회복: 따뜻한 숨 한 모금.
defineSound(
  'heal',
  {
    level: 0.1,
    layers: [
      {
        kind: 'osc',
        freq: [[0, hz(69)], [0.07, hz(72)], [0.2, hz(72)]],
        partials: [1, 0.3, 0.1],
        env: [[0, 0], [0.03, 1], [0.12, 0.6], [0.2, 0]],
      },
      air(hz(84), [[0, 0], [0.02, 1], [0.2, 0]], { gain: 0.25, q: 2 }),
    ],
  },
  { voices: 2, gap: 140 },
);

// 쓰러졌다: 북이 한 번 무겁게 울고, 피리가 흘러내린다.
defineSound(
  'downed',
  {
    level: 0.83,
    layers: [
      ...skin(76, 0.7, { drop: 4, slap: 0.5, slapHz: 900 }),
      {
        kind: 'osc',
        partials: [1, 0.4, 0.15, 0.06],
        freq: [[0, hz(70)], [0.12, hz(69)], [0.75, hz(57)]],
        gain: 0.42,
        env: [[0, 0], [0.04, 1], [0.3, 0.7], [0.75, 0]],
        vib: { rate: 5, depth: 0.5, delay: 0.25, grow: 0.3 },
      },
      air([[0, 2200], [0.75, 500]], [[0, 0], [0.04, 1], [0.75, 0]], { gain: 0.14, q: 1.4 }),
      // 막아 친 징
      struck(BRASS_GONG, 150, 0.6, { gain: 0.35, at: 0.02 }),
    ],
    space: { mix: 0.25, time: 1.4, damp: 0.5 },
  },
  { voices: 1, gap: 400, prio: 3, carry: 4 },
);

// 부축: 숨을 들이쉬고, 줄 두 음이 올라선다.
defineSound(
  'revive',
  {
    level: 0.5,
    layers: [
      air([[0, 400], [0.32, 2200]], [[0, 0], [0.26, 1], [0.34, 0]], { gain: 0.3, q: 1.3 }),
      { kind: 'pluck', freq: hz(62), decay: 1.1, bright: 0.5, pos: 0.18, at: 0.3 },
      { kind: 'pluck', freq: hz(69), decay: 1.3, bright: 0.5, pos: 0.18, at: 0.42, vib: { rate: 5.6, depth: 0.35, delay: 0.15, grow: 0.2 } },
      struck([[1, 1, 1], [2.76, 0.3, 0.5]], hz(93), 0.5, { gain: 0.12, at: 0.42 }),
    ],
    space: { mix: 0.18, time: 1.1 },
  },
  { voices: 1, gap: 300, prio: 3, carry: 4 },
);

// 한 단계 오른다: 가야금 줄을 아래에서 위로 훑는다(평조: 솔 라 도 레 미 솔).
const run = [55, 57, 60, 62, 64, 67];
const sweep: Layer[] = run.map((m, i) => ({
  kind: 'pluck',
  freq: hz(m),
  decay: i === run.length - 1 ? 1.6 : 0.9,
  bright: 0.5 + i * 0.03,
  pos: 0.17,
  at: i * 0.058,
  gain: 0.7 + i * 0.06,
  pan: -0.3 + i * 0.12,
  vib: i === run.length - 1 ? { rate: 5.8, depth: 0.4, delay: 0.12, grow: 0.2 } : undefined,
}));
defineSound(
  'levelup',
  {
    level: 0.48,
    layers: [
      ...sweep,
      tick(1200, 0.01, { gain: 0.15, repeat: { n: 6, every: 0.058 } }),
      struck([[1, 1, 1], [2.4, 0.4, 0.6], [4.1, 0.2, 0.4]], hz(91), 0.9, { gain: 0.14, at: 0.29 }),
    ],
    filters: [{ type: 'peak', f: 260, q: 1, db: 3 }, { type: 'lp', f: 6500 }],
    space: { mix: 0.16, time: 1.2 },
  },
  { voices: 1, gap: 250, prio: 3, vary: 0, carry: 0 },
);

// 방패가 깨진다: 부적이 찢기고 사기가 갈라진다.
defineSound(
  'shield_break',
  {
    level: 0.5,
    layers: [
      { kind: 'noise', env: [[0, 0], [0.005, 1], [0.2, 0]], filters: [{ type: 'bp', f: 2800, q: 0.6 }, { type: 'lp', f: 7500 }], grain: { rate: [[0, 900], [0.2, 150]], len: 0.003 } },
      struck([[1, 1, 1], [1.62, 0.6, 0.7], [2.45, 0.5, 0.5], [3.3, 0.3, 0.4]], 1750, 0.2, { gain: 0.5 }),
      thump(240, 120, 0.06, { gain: 0.5 }),
    ],
  },
  { voices: 1, gap: 150, prio: 2, carry: 3 },
);
