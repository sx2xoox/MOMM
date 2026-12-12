/**
 * 연장을 쏘는 소리. 이름은 연장 id 그대로다(엔진이 `def.sound ?? def.id` 를 부른다).
 * 빨리 쏘는 연장일수록 작고 짧게 — 초당 여러 번 들어도 귀가 지치지 않아야 한다.
 */
import { defineSound } from '../registry';
import type { SoundOpts } from '../recipe';
import { BELL, BRASS_PLATE, CLAY, COIN, ICE, air, bamboo, hz, skin, struck, thump, tick, wood } from './_kit';

const FAST: SoundOpts = { voices: 3, gap: 40, variants: 3, vary: 0.05, prio: 1 };
const SLOW: SoundOpts = { voices: 2, gap: 70, variants: 2, vary: 0.04, prio: 2 };

// 이름 없는 연장의 기본 소리: 돌팔매.
defineSound(
  'shot',
  { level: 0.42, layers: [thump(300, 120, 0.07), tick(2500, 0.01, { gain: 0.5 }), air(1600, { a: 0.002, d: 0.09 }, { gain: 0.5 })] },
  FAST,
);

// 새총: 고무줄이 튕기고 조약돌이 난다.
defineSound(
  'saechong',
  {
    level: 0.28,
    layers: [
      { kind: 'osc', wave: 'tri', freq: [[0, 540], [0.05, 170]], env: { a: 0.001, d: 0.11 } },
      tick(2800, 0.006, { gain: 0.9 }),
      air([[0, 1800], [0.05, 3600]], { a: 0.004, d: 0.05 }, { gain: 0.5, q: 1.5 }),
    ],
  },
  FAST,
);

// 활: 시위가 운다. 살이 바람을 가른다.
defineSound(
  'hwal',
  {
    level: 0.39,
    layers: [
      { kind: 'pluck', freq: 112, decay: 0.32, bright: 0.55, pos: 0.3, bend: [[0, 1.6], [0.05, 0]] },
      air([[0, 700], [0.14, 2300]], [[0, 0], [0.02, 1], [0.14, 0]], { gain: 0.22, q: 1.6 }),
      ...wood(540, 0.03, { hard: 0.5, gain: 0.3 }),
    ],
  },
  SLOW,
);

// 딱총: 대나무 통에서 마개가 튄다.
defineSound(
  'ttakchong',
  {
    level: 0.63,
    layers: [...bamboo(980, 0.13), thump(420, 160, 0.04, { gain: 0.8 }), air(1800, { a: 0.0005, d: 0.05 }, { gain: 0.5, q: 0.8 })],
  },
  SLOW,
);

// 화승총: 심지가 타들어 가고, 한 발이 터진다.
defineSound(
  'hwaseung',
  {
    level: 0.37,
    layers: [
      { kind: 'noise', gain: 0.12, env: [[0, 0], [0.01, 0.5], [0.05, 1], [0.055, 0]], filters: [{ type: 'hp', f: 4800 }], grain: { rate: 700, len: 0.002 } },
      thump(160, 56, 0.28, { at: 0.05, gain: 0.8 }),
      { kind: 'noise', color: 'pink', gain: 1.5, at: 0.05, env: { a: 0.001, d: 0.42 }, filters: [{ type: 'lp', f: [[0, 5200], [0.15, 1200], [0.4, 300]] }, { type: 'peak', f: 300, q: 0.9, db: 5 }] },
      tick(1900, 0.014, { at: 0.05, gain: 0.8 }),
      // 총열이 우는 소리
      struck([[1, 1, 1], [2.3, 0.4, 0.6], [3.7, 0.2, 0.4]], 410, 0.12, { at: 0.05, gain: 0.2 }),
    ],
    drive: 0.3,
    space: { mix: 0.16, time: 0.9, damp: 0.55 },
  },
  { voices: 2, gap: 110, variants: 2, vary: 0.03, prio: 2, carry: 2 },
);

// 부채: 살이 착 펴지고, 칼바람이 나간다.
defineSound(
  'buchae',
  {
    level: 0.37,
    layers: [
      ...wood(1320, 0.02, { hard: 0.9, gain: 0.5, repeat: { n: 4, every: 0.006, decay: 0.85, pitch: 1.05 } }),
      air([[0, 400], [0.12, 1500], [0.32, 500]], [[0, 0], [0.05, 1], [0.16, 0.6], [0.32, 0]], { q: 0.8, color: 'pink' }),
      air([[0, 2500], [0.3, 1200]], [[0, 0], [0.06, 1], [0.3, 0]], { gain: 0.25, q: 0.7 }),
    ],
  },
  SLOW,
);

// 방울: 무당 방울 한 줌.
defineSound(
  'bangul',
  {
    level: 0.15,
    layers: [
      struck(BELL, 2700, 0.5, { beat: 6, pan: -0.3 }),
      struck(BELL, 3380, 0.42, { at: 0.018, gain: 0.8, beat: 7, pan: 0.3 }),
      struck(BELL, 4050, 0.36, { at: 0.04, gain: 0.6, pan: 0 }),
      tick(7000, 0.003, { gain: 0.25, repeat: { n: 3, every: 0.02, jitter: 0.3 } }),
    ],
  },
  SLOW,
);

// 엽전: 한 닢을 튕긴다. 돌면서 난다.
defineSound(
  'yeopjeon',
  {
    level: 0.2,
    layers: [
      struck(COIN, 2520, 0.17),
      tick(6500, 0.003, { gain: 0.4 }),
      air(3600, [[0, 0], [0.02, 1], [0.12, 0]], { gain: 0.2, q: 2, tremolo: { rate: 64, depth: 0.9 } }),
    ],
  },
  FAST,
);

// 솔잎: 바늘 한 줌이 칙, 하고 나간다. 아주 자주 난다.
defineSound(
  'solip',
  {
    level: 0.2,
    layers: [
      { kind: 'noise', env: { a: 0.002, d: 0.07 }, filters: [{ type: 'bp', f: [[0, 4200], [0.06, 2200]], q: 1 }] },
      tick(2400, 0.003, { gain: 0.4 }),
    ],
  },
  { voices: 3, gap: 45, variants: 3, vary: 0.08, prio: 0 },
);

// 도깨비불: 속이 빈 불이 훅 살아난다.
defineSound(
  'dokkaebibul',
  {
    level: 0.17,
    layers: [
      air([[0, 300], [0.1, 900], [0.34, 480]], [[0, 0], [0.06, 1], [0.34, 0]], { q: 1.2, color: 'pink' }),
      { kind: 'osc', freq: [[0, 235], [0.3, 350]], gain: 0.3, env: [[0, 0], [0.08, 1], [0.32, 0]], vib: { rate: 7.5, depth: 0.7 } },
      { kind: 'noise', gain: 0.5, env: [[0, 0], [0.05, 1], [0.3, 0]], formants: [{ f: 520, q: 5 }, { f: 1100, q: 6, gain: 0.6 }] },
    ],
  },
  SLOW,
);

// 북: 앞을 크게 친다.
defineSound(
  'buk',
  {
    level: 0.46,
    layers: [
      ...skin(88, 0.5, { drop: 4, bright: 1.25, slap: 0.6, slapHz: 1000 }),
      thump(175, 82, 0.1, { gain: 0.5 }),
      { kind: 'modal', freq: 215, modes: [[1, 0.6, 0.2]] },
      air([[0, 700], [0.18, 250]], [[0, 0], [0.02, 1], [0.18, 0]], { gain: 0.25, q: 0.7 }),
    ],
    drive: 0.16,
    filters: [{ type: 'lp', f: 4200 }, { type: 'ls', f: 110, db: -3 }, { type: 'peak', f: 205, q: 0.9, db: 4 }],
  },
  { voices: 2, gap: 90, variants: 2, vary: 0.03, prio: 2, carry: 2 },
);

// 먹물통: 먹물이 철썩 튄다.
defineSound(
  'meokmul',
  {
    level: 0.3,
    layers: [
      air([[0, 500], [0.06, 1800], [0.2, 700]], [[0, 0], [0.012, 1], [0.2, 0]], { q: 0.8, grain: { rate: 320, len: 0.006 } }),
      thump(230, 110, 0.05, { gain: 0.7 }),
      { kind: 'osc', freq: [[0, 900], [0.02, 1500]], gain: 0.25, at: 0.05, env: [[0, 0], [0.004, 1], [0.022, 0]], repeat: { n: 4, every: 0.035, jitter: 0.5, decay: 0.7, pitch: 1.15, spread: 0.5 } },
    ],
  },
  SLOW,
);

// 고드름: 얼음이 딱 갈라지며 나간다.
defineSound(
  'godeureum',
  {
    level: 0.24,
    layers: [tick(3200, 0.005), struck(ICE, 2300, 0.2, { gain: 0.8 }), air([[0, 4600], [0.09, 2200]], { a: 0.003, d: 0.1 }, { gain: 0.4, q: 1.2 })],
  },
  FAST,
);

// 반딧불: 풀벌레처럼 찌르르.
defineSound(
  'banditbul',
  {
    level: 0.15,
    layers: [
      // 좁은 띠로 거른 잡음은 벌레 울음처럼 저절로 흔들린다(매끈한 사인은 기계 소리가 난다)
      { kind: 'noise', gain: 3, env: [[0, 0], [0.012, 1], [0.1, 0.8], [0.12, 0]], filters: [{ type: 'bp', f: 3900, q: 40 }], tremolo: { rate: 58, depth: 1 } },
      { kind: 'noise', gain: 1.5, env: [[0, 0], [0.02, 1], [0.12, 0]], filters: [{ type: 'bp', f: 4500, q: 40 }], tremolo: { rate: 61, depth: 1 } },
      struck(ICE, 2900, 0.05, { gain: 0.15 }),
    ],
  },
  FAST,
);

// 호리병: 병 주둥이가 뽕, 하고 숨을 들이켠다.
defineSound(
  'horibyeong',
  {
    level: 0.36,
    layers: [
      { kind: 'osc', freq: [[0, 190], [0.07, 345]], env: { a: 0.003, d: 0.1 } },
      { kind: 'noise', gain: 0.6, env: [[0, 0], [0.01, 1], [0.13, 0]], filters: [{ type: 'bp', f: [[0, 240], [0.13, 330]], q: 7 }] },
      air([[0, 600], [0.16, 1600]], [[0, 0], [0.1, 1], [0.16, 0]], { gain: 0.2, at: 0.04 }),
    ],
  },
  SLOW,
);

// 담뱃대: 푸우, 연기 한 모금.
defineSound(
  'dambaetdae',
  {
    level: 0.26,
    layers: [
      { kind: 'noise', color: 'pink', env: [[0, 0], [0.04, 1], [0.26, 0]], filters: [{ type: 'lp', f: [[0, 1300], [0.26, 420]] }, { type: 'hp', f: 180 }] },
      thump(210, 120, 0.025, { gain: 0.4 }),
      { kind: 'noise', gain: 0.12, env: [[0, 0], [0.03, 1], [0.2, 0]], filters: [{ type: 'hp', f: 3000 }], grain: { rate: 70, len: 0.003 } },
    ],
  },
  SLOW,
);

// 부싯돌: 착, 하고 불똥이 튄다.
defineSound(
  'busitdol',
  {
    level: 0.43,
    layers: [
      tick(3000, 0.004),
      struck([[1, 1, 1], [1.9, 0.6, 0.6], [3.2, 0.4, 0.4]], 2800, 0.03, { gain: 0.5 }),
      air(950, [[0, 0], [0.015, 1], [0.09, 0]], { gain: 0.6, q: 0.6, color: 'pink' }),
      { kind: 'noise', gain: 0.25, env: [[0, 0], [0.01, 1], [0.08, 0]], filters: [{ type: 'hp', f: 3200 }], grain: { rate: 260, len: 0.002 } },
    ],
  },
  { voices: 3, gap: 60, variants: 3, vary: 0.07, prio: 0 },
);

// 떡메: 무거운 나무 메가 떡판을 친다.
defineSound(
  'tteokme',
  {
    level: 0.57,
    layers: [
      ...wood(162, 0.12, { hard: 0.3 }),
      thump(170, 70, 0.12, { gain: 0.8 }),
      { kind: 'noise', gain: 0.8, env: { a: 0.002, d: 0.05 }, filters: [{ type: 'lp', f: 1200 }] },
      air([[0, 900], [0.1, 300]], [[0, 0], [0.07, 1], [0.1, 0]], { gain: 0.15 }),
    ],
    drive: 0.1,
  },
  SLOW,
);

// 낫: 던진 낫이 돌면서 난다.
defineSound(
  'nat',
  {
    level: 0.19,
    layers: [
      air(1500, [[0, 0], [0.03, 1], [0.3, 0.5], [0.42, 0]], { q: 3, tremolo: { rate: [[0, 15], [0.42, 27]], depth: 0.88 } }),
      air(3800, [[0, 0], [0.03, 1], [0.42, 0]], { gain: 0.25, q: 2, tremolo: { rate: [[0, 15], [0.42, 27]], depth: 0.9 } }),
      struck([[1, 1, 1], [2.1, 0.5, 0.7], [3.6, 0.3, 0.5]], 2900, 0.25, { gain: 0.14 }),
    ],
  },
  SLOW,
);

// 거문고: 술대로 굵은 줄을 내리친다. 벼락이 따라 나간다.
defineSound(
  'geomungo',
  {
    level: 0.4,
    layers: [
      { kind: 'pluck', freq: hz(38), decay: 0.9, bright: 0.62, pos: 0.1, bend: [[0, 0.7], [0.08, 0]] },
      { kind: 'pluck', freq: hz(50), decay: 0.5, bright: 0.7, pos: 0.12, gain: 0.35 },
      ...wood(900, 0.03, { hard: 0.9, gain: 0.3 }),
      { kind: 'noise', gain: 0.1, env: [[0, 0], [0.004, 1], [0.1, 0]], filters: [{ type: 'bp', f: 3000, q: 0.7 }], grain: { rate: [[0, 1200], [0.1, 150]], len: 0.002 } },
    ],
    drive: 0.18,
    filters: [{ type: 'peak', f: 180, q: 1, db: 3 }],
  },
  SLOW,
);

// 다듬이 방망이: 돌 위에서 똑, 딱.
defineSound(
  'dadeumi',
  {
    level: 0.44,
    layers: [...wood(1240, 0.14, { hard: 1 }), ...wood(410, 0.1, { hard: 0.4, gain: 0.5 }), air([[0, 2000], [0.08, 900]], { a: 0.004, d: 0.08 }, { gain: 0.15 })],
  },
  { voices: 3, gap: 50, variants: 2, vary: 0.09, prio: 1 },
);

// 말뚝: 굵은 나무가 퉁, 하고 나간다.
defineSound(
  'malttuk',
  {
    level: 0.53,
    layers: [
      ...wood(170, 0.14, { hard: 0.6 }),
      thump(180, 80, 0.11, { gain: 0.7 }),
      air([[0, 500], [0.14, 1400]], [[0, 0], [0.03, 1], [0.14, 0]], { gain: 0.3 }),
      tick(1500, 0.01, { gain: 0.3 }),
    ],
    drive: 0.1,
  },
  SLOW,
);

// 꽹과리: 깽. 벼락이 튄다.
defineSound(
  'kkwaenggwari',
  {
    level: 0.23,
    layers: [
      struck(BRASS_PLATE, 548, 0.5, { beat: 5 }),
      tick(6000, 0.003, { gain: 0.5 }),
      { kind: 'noise', gain: 0.2, env: [[0, 0], [0.003, 1], [0.07, 0]], filters: [{ type: 'hp', f: 4000 }], grain: { rate: 900, len: 0.0015 } },
    ],
    drive: 0.24,
    filters: [{ type: 'hp', f: 320 }],
  },
  { voices: 2, gap: 80, variants: 1, vary: 0.02, prio: 2 },
);

// 여우구슬: 구슬이 우웅, 하고 운다.
defineSound(
  'yeouguseul',
  {
    level: 0.13,
    layers: [
      { kind: 'fm', freq: hz(72), ratio: 2.01, index: [[0, 1.3], [0.3, 0.1]], env: [[0, 0], [0.03, 1], [0.36, 0]], vib: { rate: 6, depth: 0.25 } },
      { kind: 'osc', freq: hz(79), gain: 0.45, env: [[0, 0], [0.05, 1], [0.36, 0]], vib: { rate: 5, depth: 0.3 } },
      struck(ICE, 3200, 0.08, { gain: 0.18 }),
      air(1800, [[0, 0], [0.04, 1], [0.3, 0]], { gain: 0.08, q: 2 }),
    ],
  },
  SLOW,
);

// 등잔: 기름이 쏟아지고 불이 붙는다.
defineSound(
  'deungjan',
  {
    level: 0.35,
    layers: [
      struck(CLAY, 1300, 0.1, { gain: 0.3 }),
      air([[0, 500], [0.08, 1300], [0.2, 600]], [[0, 0], [0.015, 1], [0.2, 0]], { q: 0.8, grain: { rate: 220, len: 0.006 } }),
      air([[0, 700], [0.16, 1600]], [[0, 0], [0.06, 1], [0.2, 0]], { at: 0.12, gain: 0.7, q: 0.7, color: 'pink' }),
      { kind: 'noise', gain: 0.2, at: 0.12, env: [[0, 0], [0.03, 1], [0.2, 0]], filters: [{ type: 'hp', f: 2800 }], grain: { rate: 150, len: 0.003 } },
    ],
  },
  SLOW,
);
