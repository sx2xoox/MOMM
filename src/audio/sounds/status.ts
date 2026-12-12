/**
 * 상태이상이 붙는 소리. 작고 짧다. 한꺼번에 많이 붙어도 시끄럽지 않게 간격을 넓게 둔다.
 */
import { defineSound } from '../registry';
import { ICE, air, struck, thump, tick, wood } from './_kit';

const QUIET = { voices: 2, gap: 160, variants: 2, vary: 0.1, prio: 0 } as const;

// 화상: 불이 옮겨 붙는다.
defineSound(
  'status_burn',
  {
    level: 0.11,
    layers: [
      air([[0, 600], [0.08, 1700], [0.22, 900]], [[0, 0], [0.03, 1], [0.22, 0]], { q: 0.7, color: 'pink' }),
      { kind: 'noise', gain: 0.25, env: [[0, 0], [0.02, 1], [0.2, 0]], filters: [{ type: 'bp', f: 2800, q: 0.7 }], grain: { rate: 120, len: 0.003 } },
    ],
  },
  QUIET,
);

// 서리: 살얼음이 낀다.
defineSound(
  'status_frost',
  {
    level: 0.12,
    layers: [
      struck(ICE, 3100, 0.1, { repeat: { n: 3, every: 0.03, decay: 0.7, pitch: 1.12, jitter: 0.4 } }),
      { kind: 'noise', gain: 0.25, env: { a: 0.01, d: 0.1 }, filters: [{ type: 'hp', f: 6000 }] },
    ],
  },
  QUIET,
);

// 빙결: 얼음이 쩍 갈라진다.
defineSound(
  'status_freeze',
  {
    level: 0.32,
    layers: [
      tick(3400, 0.005),
      struck(ICE, 1480, 0.26, { gain: 0.7 }),
      { kind: 'noise', gain: 0.5, env: [[0, 0], [0.003, 1], [0.12, 0]], filters: [{ type: 'bp', f: 2400, q: 0.6 }], grain: { rate: [[0, 800], [0.12, 100]], len: 0.003 } },
      thump(200, 110, 0.05, { gain: 0.5 }),
    ],
  },
  { ...QUIET, prio: 1 },
);

// 감전: 마른 불꽃.
defineSound(
  'status_shock',
  {
    level: 0.26,
    layers: [
      tick(3000, 0.004, { repeat: { n: 4, every: 0.014, decay: 0.75, jitter: 0.6 } }),
      { kind: 'noise', gain: 0.4, env: { a: 0.002, d: 0.06 }, filters: [{ type: 'bp', f: 2600, q: 0.8 }, { type: 'lp', f: 6000 }], grain: { rate: 900, len: 0.002 } },
    ],
  },
  QUIET,
);

// 중독: 걸쭉한 것이 끓는다.
defineSound(
  'status_poison',
  {
    level: 0.099,
    layers: [
      {
        kind: 'osc',
        freq: [[0, 280], [0.04, 560]],
        env: [[0, 0], [0.006, 1], [0.04, 0]],
        repeat: { n: 3, every: 0.058, pitch: 1.22, decay: 0.85, jitter: 0.3 },
      },
      { kind: 'noise', gain: 0.15, env: { a: 0.01, d: 0.16 }, filters: [{ type: 'bp', f: 600, q: 1.5 }] },
    ],
  },
  QUIET,
);

// 저주: 낮게 깔리는 숨.
defineSound(
  'status_curse',
  {
    level: 0.15,
    layers: [
      {
        kind: 'voice',
        f0: [[0, 112], [0.4, 94]],
        env: [[0, 0], [0.12, 1], [0.4, 0]],
        rough: 0.6,
        breath: 0.7,
        jitter: 0.03,
        formants: [{ f: 420, q: 5 }, { f: 860, q: 6, gain: 0.6 }],
      },
      air([[0, 300], [0.4, 180]], [[0, 0], [0.2, 1], [0.4, 0]], { gain: 0.5, q: 2 }),
    ],
    space: { mix: 0.15, time: 0.7, damp: 0.6 },
  },
  { ...QUIET, gap: 220 },
);

// 버텼다(우두머리·정예가 기절·빙결을 받지 않았다): 굳은 가죽에 튕기는 짧고 둔한 소리. 걸리는 소리보다 낮다.
defineSound(
  'status_resist',
  {
    level: 0.14,
    layers: [thump(180, 120, 0.05, { gain: 0.7 }), ...wood(420, 0.06, { hard: 0.3, gain: 0.5 })],
  },
  { ...QUIET, gap: 260 },
);
