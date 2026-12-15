/**
 * 닭 소리. 꼬꼬, 삐약, 꽥, 꼬꼬댁 — 그리고 꼬끼오.
 * 목청(voice)을 닭 목구멍의 모음 자리로 걸러 낸다. 낱말처럼 들리도록 마디마다 모음이 바뀐다.
 */
import { defineSound } from '../registry';
import { CROW_LEN, crow, crowFull } from './_crow';
import { BRASS_PLATE, air, cry, feathers, skin, struck, thump, tick, vowel, vowels } from './_kit';

// 꼬꼬: 모이를 쪼다 말고 내는 낮은 소리 두 번.
defineSound(
  'cluck',
  {
    level: 0.095,
    layers: [
      cry([[0, 400], [0.025, 540], [0.07, 320]], [[0, 0], [0.006, 1], [0.045, 0.6], [0.07, 0]], vowel('o'), {
        repeat: { n: 2, every: 0.125, decay: 0.8, pitch: 0.95, jitter: 0.15 },
      }),
      tick(2600, 0.005, { gain: 0.25, repeat: { n: 2, every: 0.125, decay: 0.8 } }),
    ],
  },
  { voices: 3, gap: 90, variants: 3, vary: 0.1, prio: 0 },
);

// 삐약: 병아리. 올라갔다 꺾여 내려온다.
defineSound(
  'cheep',
  {
    level: 0.051,
    layers: [
      {
        kind: 'osc',
        partials: [1, 0.35, 0.12],
        freq: [[0, 2900], [0.05, 3700], [0.062, 3500], [0.075, 3550], [0.15, 2350]],
        env: [[0, 0], [0.008, 1], [0.05, 0.8], [0.062, 0.15], [0.078, 0.9], [0.15, 0]],
        jitter: 0.01,
      },
      air(5200, [[0, 0], [0.01, 1], [0.15, 0]], { gain: 0.08, q: 1.5 }),
    ],
  },
  { voices: 3, gap: 70, variants: 2, vary: 0.12, prio: 0 },
);

// 꽥: 놀라거나 성났을 때.
defineSound(
  'squawk',
  {
    level: 0.19,
    layers: [
      cry(
        [[0, 600], [0.04, 930], [0.12, 880], [0.26, 470]],
        [[0, 0], [0.008, 1], [0.14, 0.85], [0.26, 0]],
        vowels([[0, 'a'], [0.12, 'e'], [0.26, 'a']]),
        { rough: 0.8, jitter: 0.05, breath: 0.22 },
      ),
      tick(3200, 0.008, { gain: 0.3 }),
    ],
    drive: 0.15,
  },
  { voices: 3, gap: 90, variants: 3, vary: 0.1, prio: 1 },
);

// 꼬꼬댁: 큰 닭. 낮게 두 번 고르고, 길게 치켜 지른다.
defineSound(
  'bawk_big',
  {
    level: 0.21,
    layers: [
      cry([[0, 250], [0.03, 335], [0.085, 225]], [[0, 0], [0.008, 1], [0.055, 0.6], [0.085, 0]], vowel('o', 0.85), {
        rough: 0.5,
        repeat: { n: 2, every: 0.13, pitch: 1.05 },
      }),
      cry(
        [[0, 320], [0.06, 640], [0.2, 600], [0.36, 290]],
        [[0, 0], [0.012, 1], [0.2, 0.8], [0.36, 0]],
        vowels([[0, 'e'], [0.2, 'a'], [0.36, 'a']], 0.85),
        { at: 0.27, rough: 0.75, jitter: 0.05, breath: 0.2, gain: 1.2 },
      ),
      tick(2200, 0.006, { gain: 0.25, repeat: { n: 2, every: 0.13 } }),
      tick(2800, 0.008, { gain: 0.3, at: 0.27 }),
    ],
    drive: 0.12,
  },
  { voices: 2, gap: 150, variants: 2, vary: 0.07, prio: 1, carry: 2 },
);

// 닭이 나타난다: 흙먼지와 날개 한 번.
defineSound(
  'spawn',
  {
    level: 0.13,
    layers: [
      { kind: 'noise', color: 'pink', env: [[0, 0], [0.015, 1], [0.13, 0]], filters: [{ type: 'bp', f: [[0, 1800], [0.13, 700]], q: 0.6 }], grain: { rate: 160, len: 0.006 } },
      thump(210, 130, 0.035, { gain: 0.3 }),
    ],
  },
  { voices: 2, gap: 110, variants: 2, vary: 0.12, prio: 0 },
);

// 알껍데기가 깨진다.
defineSound(
  'egg_crack',
  {
    level: 0.17,
    layers: [
      { kind: 'noise', env: [[0, 0], [0.002, 1], [0.06, 0]], filters: [{ type: 'bp', f: 2600, q: 0.7 }, { type: 'lp', f: 7000 }], grain: { rate: [[0, 900], [0.06, 150]], len: 0.002 } },
      struck([[1, 1, 1], [1.7, 0.6, 0.7], [2.9, 0.4, 0.5]], 2150, 0.1, { gain: 0.6 }),
      thump(260, 160, 0.025, { gain: 0.3 }),
    ],
  },
  { voices: 3, gap: 60, variants: 3, vary: 0.1, prio: 0 },
);

// 대장닭이 쓰러진다: 길게 꺼지는 비명, 북 한 번. 무리가 숨을 죽인다.
defineSound(
  'leader_down',
  {
    level: 0.57,
    layers: [
      cry(
        [[0, 760], [0.06, 880], [0.5, 210]],
        [[0, 0], [0.01, 1], [0.25, 0.75], [0.5, 0]],
        vowels([[0, 'e'], [0.5, 'u']]),
        { rough: 0.85, jitter: 0.06, breath: 0.25 },
      ),
      ...skin(80, 0.5, { drop: 3.5, slap: 0.5, slapHz: 1000, gain: 0.5 }),
      feathers(0.3, { gain: 0.6 }),
      struck(BRASS_PLATE, 548, 0.07, { gain: 0.3, drive: 0.2 }),
    ],
    space: { mix: 0.16, time: 0.9 },
  },
  { voices: 2, gap: 200, prio: 3, carry: 3 },
);

// 다음 서열이 대장이 된다: 치켜 올리는 꼬꼬댁, 꽹과리 한 번.
defineSound(
  'promote',
  {
    level: 0.31,
    layers: [
      cry([[0, 330], [0.03, 430], [0.08, 300]], [[0, 0], [0.008, 1], [0.08, 0]], vowel('o'), { repeat: { n: 2, every: 0.11, pitch: 1.12 } }),
      cry(
        [[0, 420], [0.1, 780], [0.3, 860]],
        [[0, 0], [0.015, 1], [0.24, 0.9], [0.32, 0]],
        vowels([[0, 'e'], [0.3, 'a']]),
        { at: 0.23, rough: 0.6, gain: 1.1 },
      ),
      struck(BRASS_PLATE, 548, 0.4, { gain: 0.3, at: 0.23, beat: 5, drive: 0.2 }),
    ],
  },
  { voices: 2, gap: 250, prio: 2, carry: 3 },
);

// ── 꼬끼오 ────────────────────────────────────────────────────────
// 짓는 법은 _crow.ts 에 있다.

// 다 울었다. 거짓 새벽이 퍼진다.
defineSound('crow_full', crowFull(1, CROW_LEN, 0.8, 2.4), { voices: 1, gap: 500, vary: 0.02, prio: 3, carry: 6 });

// 울음을 끊었다: 끼, 까지 하고 목이 졸린다.
defineSound(
  'crow_cut',
  {
    level: 0.37,
    layers: crow(1, CROW_LEN, 0.63),
    drive: 0.28,
    filters: [{ type: 'peak', f: 2900, q: 1.2, db: 4 }, { type: 'hp', f: 140 }],
    space: { mix: 0.1, time: 0.6, damp: 0.5 },
  },
  { voices: 2, gap: 200, vary: 0.03, prio: 3, carry: 4 },
);

// 울음을 모은다: 목 깊은 데서 끓는 소리가 차츰 조여 올라온다.
defineSound(
  'crow_charge',
  {
    level: 0.31,
    layers: [
      cry(
        [[0, 36], [0.7, 62], [1.25, 150], [1.7, 430]],
        [[0, 0], [0.08, 0.35], [1.0, 0.6], [1.6, 1], [1.7, 0]],
        [
          { f: [[0, 900], [1.7, 1500]], q: 9 },
          { f: [[0, 1900], [1.7, 2900]], q: 10, gain: 0.7 },
        ],
        { rough: 0.9, jitter: 0.09, breath: 0.3, tilt: 5000 },
      ),
      cry(
        [[0, 37.5], [0.7, 66], [1.25, 161], [1.7, 455]],
        [[0, 0], [0.4, 0.2], [1.6, 0.8], [1.7, 0]],
        [{ f: [[0, 1300], [1.7, 2200]], q: 9 }],
        { rough: 0.9, jitter: 0.1, gain: 0.5, pan: 0.4 },
      ),
      // 들이쉬는 숨
      air([[0, 500], [1.7, 2600]], [[0, 0], [0.5, 0.25], [1.62, 1], [1.7, 0]], { gain: 0.2, q: 1.6, tremolo: { rate: [[0, 9], [1.7, 22]], depth: 0.6 } }),
    ],
    drive: 0.2,
    space: { mix: 0.12, time: 0.7 },
  },
  { voices: 2, gap: 250, vary: 0.04, prio: 2, carry: 4 },
);
