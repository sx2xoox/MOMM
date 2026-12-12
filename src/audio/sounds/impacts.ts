/**
 * 맞는 소리, 터지는 소리, 부서지는 소리.
 */
import { defineSound } from '../registry';
import type { Layer } from '../recipe';
import { CLAY, air, bamboo, feathers, struck, thump, tick, wood } from './_kit';

// 탄이 닭에 맞는다: 깃털 베개를 친 듯 폭신하고 짧다. 아주 자주 난다.
defineSound(
  'hit_soft',
  {
    level: 0.48,
    layers: [
      air([[0, 2100], [0.09, 1000]], { a: 0.0006, d: 0.1 }, { q: 0.7 }),
      thump(260, 140, 0.06, { gain: 0.6 }),
    ],
  },
  { voices: 4, gap: 30, variants: 3, vary: 0.06, prio: 0 },
);

// 세게 맞는다: 살 밑의 뼈까지 닿는다.
defineSound(
  'hit_hard',
  {
    level: 0.44,
    layers: [
      thump(240, 96, 0.11, { gain: 0.8 }),
      air([[0, 2600], [0.09, 1200]], { a: 0.0005, d: 0.1 }, { gain: 1.3, q: 0.8 }),
      ...wood(640, 0.1, { hard: 0.7, gain: 0.6 }),
    ],
    drive: 0.12,
  },
  { voices: 3, gap: 40, variants: 3, vary: 0.05, prio: 1 },
);

// 치명타: 죽비가 갈라지는 소리에 놋쇠가 한 번 운다.
defineSound(
  'crit',
  {
    level: 0.8,
    layers: [
      ...bamboo(1500, 0.07),
      struck([[1, 1, 1], [1.52, 0.6, 0.8], [2.66, 0.7, 0.6], [3.94, 0.4, 0.4]], 2480, 0.26, { gain: 0.4 }),
      thump(230, 100, 0.07, { gain: 0.7 }),
    ],
  },
  { voices: 3, gap: 45, variants: 2, vary: 0.04, prio: 2 },
);

// 탄이 벽에 닿는다: 조약돌이 흙담에.
defineSound(
  'wall_hit',
  {
    level: 0.2,
    layers: [...wood(720, 0.09, { hard: 0.5 }), { kind: 'noise', gain: 0.8, env: { a: 0.0005, d: 0.05 }, filters: [{ type: 'bp', f: 1500, q: 0.6 }] }],
  },
  { voices: 2, gap: 50, variants: 2, vary: 0.08, prio: 0 },
);

// 휘두른다: 날이 바람을 벤다.
defineSound(
  'swish',
  {
    level: 0.1,
    layers: [air([[0, 2400], [0.13, 600]], [[0, 0], [0.02, 1], [0.13, 0]], { q: 2 })],
  },
  { voices: 3, gap: 50, variants: 2, vary: 0.08, prio: 0 },
);

// 터진다. 작게, 보통, 크게.
// 몸통의 힘을 150~500Hz 에 둔다. 더 낮은 데만 실으면 작은 스피커에서는 딸깍 소리만 남는다.
const boom = (size: number): Layer[] => {
  const len = 0.28 + 0.42 * size;
  return [
    thump(200 - 34 * size, 64 - 12 * size, len, { gain: 0.8 }),
    {
      kind: 'noise',
      color: 'pink',
      gain: 1.6,
      env: { a: 0.002, d: len * 1.15 },
      filters: [
        { type: 'lp', f: [[0, 5600], [len * 0.4, 1100], [len, 320]] },
        { type: 'peak', f: 340 - 60 * size, q: 0.9, db: 6 },
      ],
    },
    tick(1700, 0.016, { gain: 0.6 }),
    // 흩어지는 부스러기
    { kind: 'noise', gain: 0.3, at: 0.03, env: [[0, 0], [0.02, 1], [len * 1.2, 0]], filters: [{ type: 'bp', f: 2200, q: 0.6 }], grain: { rate: [[0, 500], [len * 1.2, 40]], len: 0.004 } },
  ];
};
defineSound('explode_small', { level: 0.28, layers: boom(0), drive: 0.2 }, { voices: 3, gap: 50, variants: 2, vary: 0.06, prio: 1 });
defineSound('explode', { level: 0.34, layers: boom(0.5), drive: 0.25, space: { mix: 0.12, time: 0.8, damp: 0.6 } }, { voices: 3, gap: 60, variants: 2, vary: 0.05, prio: 2, carry: 2 });
defineSound('explode_big', { level: 0.44, layers: boom(1.2), drive: 0.3, space: { mix: 0.2, time: 1.4, damp: 0.6 } }, { voices: 2, gap: 90, vary: 0.04, prio: 3, carry: 4 });

// 소품이 부서진다: 장독이 깨지고 조각이 구른다.
defineSound(
  'prop_break',
  {
    level: 0.36,
    layers: [
      thump(230, 110, 0.07, { gain: 0.7 }),
      struck(CLAY, 980, 0.12, { repeat: { n: 5, every: 0.028, decay: 0.75, pitch: 1.13, jitter: 0.5, spread: 0.5 } }),
      { kind: 'noise', gain: 0.5, env: [[0, 0], [0.004, 1], [0.22, 0]], filters: [{ type: 'bp', f: 3000, q: 0.5 }], grain: { rate: [[0, 700], [0.22, 60]], len: 0.004 } },
    ],
  },
  { voices: 2, gap: 70, variants: 2, vary: 0.07, prio: 1 },
);

// 벼락이 닭 사이를 건너뛴다: 마른 불꽃이 딱 튀고, 줄 하나가 따라 운다.
defineSound(
  'chain',
  {
    level: 0.26,
    layers: [
      tick(2600, 0.005, { repeat: { n: 3, every: 0.011, decay: 0.7, jitter: 0.5 } }),
      { kind: 'noise', gain: 0.5, env: [[0, 0], [0.003, 1], [0.09, 0]], filters: [{ type: 'bp', f: 2300, q: 0.8 }, { type: 'lp', f: 6000 }], grain: { rate: [[0, 1400], [0.09, 200]], len: 0.002 } },
      { kind: 'pluck', freq: 587, decay: 0.2, bright: 0.9, gain: 0.7 },
    ],
  },
  { voices: 3, gap: 55, variants: 3, vary: 0.1, prio: 0 },
);

// 닭이 쓰러진다: 깃털이 터지고, 끊긴 외마디.
defineSound(
  'kill',
  {
    level: 0.37,
    layers: [
      feathers(0.17),
      thump(220, 110, 0.05, { gain: 0.5 }),
      {
        kind: 'voice',
        f0: [[0, 820], [0.03, 900], [0.085, 380]],
        gain: 0.5,
        env: [[0, 0], [0.006, 1], [0.05, 0.6], [0.085, 0]],
        rough: 0.6,
        jitter: 0.04,
        breath: 0.25,
        formants: [{ f: 1250, q: 4 }, { f: 2500, q: 6, gain: 0.7 }, { f: 3800, q: 7, gain: 0.25 }],
      },
    ],
  },
  { voices: 4, gap: 38, variants: 3, vary: 0.09, prio: 1 },
);

// 큰 닭이 쓰러진다.
defineSound(
  'kill_big',
  {
    level: 0.36,
    layers: [
      feathers(0.3, { gain: 0.9 }),
      thump(170, 70, 0.14, { gain: 0.6 }),
      {
        kind: 'voice',
        f0: [[0, 520], [0.05, 610], [0.3, 190]],
        gain: 1,
        env: [[0, 0], [0.01, 1], [0.15, 0.7], [0.3, 0]],
        rough: 0.75,
        jitter: 0.05,
        breath: 0.2,
        formants: [{ f: [[0, 1150], [0.3, 800]], q: 4 }, { f: [[0, 2300], [0.3, 1500]], q: 6, gain: 0.7 }, { f: 3500, q: 7, gain: 0.25 }],
      },
    ],
    space: { mix: 0.1, time: 0.6 },
  },
  { voices: 2, gap: 80, variants: 2, vary: 0.06, prio: 2, carry: 2 },
);
