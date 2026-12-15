/**
 * 우두머리와 판의 큰 매듭: 등장, 단계 전환, 쓰러짐, 길목 목표, 날이 밝음, 밤을 지킴.
 * 자리와 무관하게 방 전체에 울린다(carry 0).
 */
import { defineSound } from '../registry';
import type { Pt, SoundOpts } from '../recipe';
import { crow } from './_crow';
import { BRASS_GONG, BRASS_PLATE, air, cry, feathers, hz, skin, struck, thump, vowels, wood } from './_kit';

const EVENT: SoundOpts = { voices: 1, gap: 600, vary: 0, prio: 3, carry: 0 };

const gongFall = (semis: number, over: number): Pt[] => [
  [0, 0.4],
  [0.3, 0.05],
  [over, semis],
];

// 우두머리가 나온다: 징이 열고, 북이 낮게 굴러 차오르다, 한 번 크게 맺는다.
defineSound(
  'boss_intro',
  {
    level: 0.86,
    layers: [
      struck(BRASS_GONG, 150, 4.6, { beat: 1.5, bend: gongFall(-0.1, 4.5) }),
      struck(BRASS_PLATE, 1560, 0.5, { gain: 0.06, beat: 4 }),
      ...skin(72, 0.8, { drop: 4, slap: 0.7, slapHz: 1000, gain: 0.9 }),
      ...skin(80, 0.3, { drop: 3, slap: 0.7, slapHz: 1100, gain: 0.22, at: 0.4, repeat: { n: 16, every: 0.2, accel: 0.9, decay: 1.075 } }),
      ...skin(74, 0.9, { drop: 4.5, slap: 0.8, slapHz: 1000, gain: 1.15, at: 2.06 }),
      struck(BRASS_PLATE, 548, 0.6, { beat: 5, gain: 0.55, at: 2.06, drive: 0.2 }),
      struck(BRASS_GONG, 150, 3.2, { beat: 1.5, gain: 0.6, at: 2.06 }),
      // 바닥에서 올라오는 낮은 떨림
      {
        kind: 'osc',
        wave: 'saw',
        freq: 55,
        gain: 0.22,
        env: [[0, 0], [1.9, 0.6], [2.1, 1], [3.9, 0]],
        filters: [{ type: 'lp', f: [[0, 160], [2.1, 420], [3.9, 160]] }],
        jitter: 0.01,
      },
    ],
    drive: 0.12,
    filters: [{ type: 'lp', f: 6000 }],
    space: { mix: 0.2, time: 2, damp: 0.45 },
  },
  EVENT,
);

// 우두머리의 단계가 넘어간다: 꽹과리가 몰아치고, 징과 북이 받는다.
defineSound(
  'boss_phase',
  {
    level: 0.76,
    layers: [
      air([[0, 300], [0.5, 2400]], [[0, 0], [0.44, 1], [0.5, 0]], { gain: 0.25, q: 1.2 }),
      struck(BRASS_PLATE, 548, 0.2, { beat: 5, gain: 0.5, drive: 0.22, repeat: { n: 5, every: 0.13, accel: 0.84, decay: 1.1 } }),
      ...skin(64, 0.8, { drop: 4, slap: 0.5, slapHz: 1200, at: 0.5 }),
      struck(BRASS_PLATE, 548, 0.7, { beat: 5, gain: 0.55, at: 0.5, drive: 0.22 }),
      struck(BRASS_GONG, 158, 2.6, { beat: 1.6, gain: 0.7, at: 0.5, bend: gongFall(-0.1, 2.6) }),
    ],
    filters: [{ type: 'lp', f: 7000 }],
    space: { mix: 0.18, time: 1.4, damp: 0.45 },
  },
  EVENT,
);

// 우두머리가 쓰러진다: 북 한 번, 내려앉는 징, 꺼져 가는 울음.
defineSound(
  'boss_down',
  {
    level: 0.86,
    layers: [
      ...skin(68, 1, { drop: 5, slap: 0.8, slapHz: 900 }),
      thump(150, 52, 0.26, { gain: 0.6 }),
      struck(BRASS_PLATE, 548, 1.1, { beat: 5, gain: 0.3, drive: 0.2 }),
      struck(BRASS_GONG, 142, 5, { beat: 1.2, bend: gongFall(-1.3, 4.6) }),
      cry(
        [[0, 700], [0.2, 770], [1.3, 150]],
        [[0, 0], [0.02, 1], [0.6, 0.6], [1.3, 0]],
        vowels([[0, 'o'], [1.3, 'u']], 0.9),
        { rough: 0.95, jitter: 0.07, breath: 0.25, gain: 0.5, at: 0.05 },
      ),
      feathers(0.7, { gain: 0.35, at: 0.1 }),
    ],
    drive: 0.1,
    space: { mix: 0.26, time: 2.4, damp: 0.4 },
  },
  EVENT,
);

// 길목의 목표를 채웠다: 꽹과리와 북이 한 번 맺는다.
defineSound(
  'objective',
  {
    level: 0.6,
    layers: [
      struck(BRASS_PLATE, 548, 0.2, { beat: 5, gain: 0.55, drive: 0.22 }),
      struck(BRASS_PLATE, 548, 0.5, { beat: 5, gain: 0.7, drive: 0.22, at: 0.16 }),
      ...skin(72, 0.55, { drop: 3.5, slap: 0.5, slapHz: 1200, at: 0.16 }),
    ],
    space: { mix: 0.12, time: 0.9 },
  },
  { ...EVENT, gap: 300 },
);

// 날이 밝았다: 꼬끼오가 온 하늘에 퍼지고, 밝은 것이 차오른다. 밝아서 나쁜 소리다.
const washEnv: Pt[] = [
  [0, 0],
  [0.9, 0.5],
  [1.9, 1],
  [5.2, 0],
];
defineSound(
  'dawn',
  {
    level: 0.86,
    dur: 6.2,
    layers: [
      ...crow(0.93, 2.9),
      struck(BRASS_GONG, 150, 4.5, { beat: 1.4, gain: 0.7, bend: gongFall(-0.4, 4.5) }),
      thump(90, 40, 0.4, { gain: 0.6 }),
      // 차오르는 빛: 높은 음 넷이 열린 5도로 쌓인다
      ...[81, 86, 88, 93].map((m, i) => ({
        kind: 'osc' as const,
        freq: hz(m),
        partials: [1, 0.2, 0.08],
        gain: 0.085,
        pan: [-0.6, 0.6, -0.25, 0.25][i],
        env: washEnv,
        vib: { rate: 4.2 + i * 0.4, depth: 0.12 },
        tremolo: { rate: 2.2 + i * 0.7, depth: 0.5 },
      })),
      air([[0, 900], [2.4, 6500], [5.2, 4000]], washEnv, { gain: 0.14, q: 0.7 }),
    ],
    drive: 0.2,
    filters: [{ type: 'peak', f: 2900, q: 1.2, db: 3 }, { type: 'hp', f: 120 }],
    space: { mix: 0.34, time: 3, damp: 0.25, pre: 0.04, size: 1.3 },
  },
  EVENT,
);

// 밤을 지켰다: 박이 열고, 줄이 올라서고, 징이 받는다.
defineSound(
  'win',
  {
    level: 0.7,
    layers: [
      ...wood(880, 0.12, { hard: 1, repeat: { n: 4, every: 0.0045, decay: 0.8, jitter: 0.4, pitch: 1.04 } }),
      { kind: 'pluck', freq: hz(62), decay: 1.4, bright: 0.52, pos: 0.17, at: 0.14, pan: -0.3 },
      { kind: 'pluck', freq: hz(67), decay: 1.4, bright: 0.52, pos: 0.17, at: 0.3, pan: -0.1 },
      { kind: 'pluck', freq: hz(69), decay: 1.4, bright: 0.52, pos: 0.17, at: 0.46, pan: 0.1 },
      { kind: 'pluck', freq: hz(74), decay: 2.6, bright: 0.56, pos: 0.17, at: 0.68, gain: 1.15, pan: 0.3, vib: { rate: 5.5, depth: 0.4, delay: 0.2, grow: 0.3 } },
      { kind: 'pluck', freq: hz(50), decay: 2.6, bright: 0.5, pos: 0.17, at: 0.68, gain: 0.8 },
      struck(BRASS_GONG, 168, 3.4, { beat: 1.3, gain: 0.55, at: 0.68 }),
      ...skin(74, 0.5, { drop: 3, slap: 0.4, slapHz: 1100, gain: 0.5, at: 0.68 }),
    ],
    filters: [{ type: 'peak', f: 250, q: 1, db: 3 }, { type: 'lp', f: 6200 }],
    space: { mix: 0.2, time: 1.8, damp: 0.4 },
  },
  EVENT,
);
