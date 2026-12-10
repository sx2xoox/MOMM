/**
 * 줍는 소리: 낟알, 엽전, 홍시, 엿, 폭죽, 보따리, 궤짝.
 */
import { defineSound } from '../registry';
import { COIN, air, hz, struck, thump, tick, wood } from './_kit';

// 낟알 한 톨: 마른 씨가 나무 그릇에 떨어진다. 연달아 주우면 재생 쪽이 음을 올린다(fx.ts).
defineSound(
  'pickup_grain',
  {
    level: 0.12,
    layers: [
      { kind: 'modal', freq: 1320, modes: [[1, 1, 0.12], [2.42, 0.35, 0.07], [4.1, 0.12, 0.04]] },
      tick(4200, 0.004, { gain: 0.35 }),
    ],
  },
  { voices: 4, gap: 32, vary: 0.008, prio: 0, carry: 0 },
);

// 엽전: 놋쇠 닢 둘이 부딪는다.
defineSound(
  'pickup_coin',
  {
    level: 0.18,
    layers: [
      struck(COIN, 2350, 0.24),
      struck(COIN, 2960, 0.2, { at: 0.042, gain: 0.8 }),
      tick(7000, 0.003, { gain: 0.3, repeat: { n: 2, every: 0.042 } }),
    ],
  },
  { voices: 3, gap: 45, vary: 0.04, prio: 1, carry: 0 },
);

// 홍시: 무른 감을 한 입. 물컹, 하고 따뜻한 음이 뜬다.
defineSound(
  'pickup_persimmon',
  {
    level: 0.17,
    layers: [
      { kind: 'osc', freq: [[0, 260], [0.05, 520], [0.08, 380]], env: [[0, 0], [0.008, 1], [0.08, 0]], gain: 0.8 },
      air(700, { a: 0.002, d: 0.05 }, { gain: 0.3, q: 0.8 }),
      { kind: 'pluck', freq: hz(67), decay: 0.8, bright: 0.4, pos: 0.2, at: 0.07 },
      { kind: 'pluck', freq: hz(74), decay: 1, bright: 0.4, pos: 0.2, at: 0.16 },
    ],
    space: { mix: 0.12, time: 0.8 },
  },
  { voices: 2, gap: 120, prio: 2, carry: 0 },
);

// 엿: 엿장수 가위가 두 번 철컥인다. 낟알이 끌려온다.
defineSound(
  'pickup_yeot',
  {
    level: 0.4,
    layers: [
      struck([[1, 1, 1], [1.47, 0.7, 0.8], [2.3, 0.6, 0.6], [3.4, 0.4, 0.4], [5.1, 0.25, 0.3]], 1380, 0.12, {
        repeat: { n: 3, every: 0.095, decay: 0.85, pitch: 1.03 },
      }),
      tick(6000, 0.004, { gain: 0.5, repeat: { n: 3, every: 0.095, decay: 0.85 } }),
      // 낟알이 쓸려 오는 소리
      air([[0, 1200], [0.4, 3600]], [[0, 0], [0.3, 1], [0.42, 0]], { gain: 0.18, at: 0.1, grain: { rate: 180, len: 0.004 } }),
    ],
  },
  { voices: 1, gap: 200, prio: 2, carry: 0 },
);

// 폭죽: 심지가 탄다. 터지는 소리는 뒤따르는 explode 가 낸다.
defineSound(
  'pickup_firecracker',
  {
    level: 0.24,
    layers: [
      { kind: 'noise', env: [[0, 0], [0.01, 0.6], [0.16, 1], [0.18, 0]], filters: [{ type: 'bp', f: [[0, 2600], [0.18, 4200]], q: 1 }], grain: { rate: [[0, 200], [0.18, 900]], len: 0.002 } },
      tick(2400, 0.006, { gain: 0.5 }),
    ],
  },
  { voices: 1, gap: 200, prio: 2, carry: 0 },
);

// 보따리: 무명 보자기가 풀리고, 속의 것이 달그락한다.
defineSound(
  'pickup_item',
  {
    level: 0.29,
    layers: [
      { kind: 'noise', color: 'pink', env: [[0, 0], [0.02, 1], [0.13, 0]], filters: [{ type: 'bp', f: [[0, 700], [0.13, 1500]], q: 0.7 }], grain: { rate: 240, len: 0.005 } },
      ...wood(470, 0.07, { hard: 0.3, at: 0.07, gain: 0.7 }),
      struck(COIN, 2600, 0.12, { at: 0.11, gain: 0.25 }),
    ],
  },
  { voices: 2, gap: 120, prio: 2, carry: 0 },
);

// 궤짝: 뚜껑이 열리고 엽전이 쏟아진다.
defineSound(
  'chest',
  {
    level: 0.55,
    layers: [
      ...wood(182, 0.16, { hard: 0.6 }),
      thump(140, 70, 0.1, { gain: 0.6 }),
      tick(3000, 0.006, { gain: 0.4, at: 0.08 }),
      struck(COIN, 2300, 0.22, { at: 0.16, gain: 0.5, repeat: { n: 7, every: 0.05, accel: 0.93, decay: 0.9, pitch: 1.05, jitter: 0.35, spread: 0.6 } }),
      { kind: 'pluck', freq: hz(62), decay: 1.4, bright: 0.5, pos: 0.17, at: 0.2, gain: 0.6 },
      { kind: 'pluck', freq: hz(69), decay: 1.4, bright: 0.5, pos: 0.17, at: 0.27, gain: 0.6 },
      { kind: 'pluck', freq: hz(74), decay: 1.8, bright: 0.55, pos: 0.17, at: 0.34, gain: 0.7, vib: { rate: 5.6, depth: 0.35, delay: 0.15, grow: 0.2 } },
    ],
    space: { mix: 0.15, time: 1.1 },
  },
  { voices: 1, gap: 300, prio: 3, carry: 0 },
);
