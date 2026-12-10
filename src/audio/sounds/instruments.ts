/**
 * 악기. 장구(궁편·채편), 북, 꽹과리, 징, 박 — 그리고 뜯는 줄과 피리.
 * 장단(src/audio/music)이 이 이름들로 친다. play() 로 따로 울려도 된다.
 */
import { defineInstrument, defineSound } from '../registry';
import type { Layer, Pt, Vibrato } from '../recipe';
import { BRASS_GONG, BRASS_PLATE, skin, struck, thump, tick, wood } from './_kit';

// ── 장구 ──────────────────────────────────────────────────────────
// 궁편(왼쪽, 두꺼운 가죽): 쿵. 낮고 둥글다.
defineSound(
  'jg_kung',
  {
    level: 0.62,
    layers: [...skin(108, 0.42, { drop: 2.6, bright: 1.25, slap: 0.3, slapHz: 650 }), thump(190, 108, 0.07, { gain: 0.3 })],
    // 맨 아래 울림을 덜고 통 울림(200Hz 언저리)을 세운다 — 작은 스피커에서도 '쿵'이 들리게
    filters: [{ type: 'lp', f: 3200 }, { type: 'ls', f: 120, db: -2 }, { type: 'peak', f: 215, q: 1, db: 4 }],
  },
  { voices: 3, gap: 20, vary: 0.012, carry: 0 },
);

// 채편(오른쪽, 얇은 가죽을 대쪽 채로): 덕. 높고 짧고 날이 서 있다.
const chae = (gain: number, ring: number): Layer[] => [
  ...skin(520, ring, { drop: 1.2, bright: 1.5, slap: 0.9, slapHz: 3000, gain }),
  tick(4600, 0.004, { gain: gain * 0.6 }),
  // 통(오동나무)이 받아 우는 소리
  { kind: 'modal', freq: 262, modes: [[1, 0.25, ring * 0.9]], gain },
];
defineSound(
  'jg_deok',
  { level: 0.72, layers: chae(1, 0.17), filters: [{ type: 'hp', f: 180 }] },
  { voices: 4, gap: 15, vary: 0.012, carry: 0 },
);
// 더: 채 끝으로 가볍게. 굴림채(더러러러)와 겹채(기덕의 '기')에 쓴다.
defineSound(
  'jg_deo',
  { level: 0.66, layers: chae(1, 0.09), filters: [{ type: 'hp', f: 420 }, { type: 'lp', f: 7000 }] },
  { voices: 6, gap: 10, vary: 0.02, carry: 0 },
);

// ── 북 ────────────────────────────────────────────────────────────
defineSound(
  'buk_dung',
  {
    level: 0.49,
    layers: [
      ...skin(86, 0.6, { drop: 3.6, bright: 1.3, slap: 0.5, slapHz: 900 }),
      thump(170, 80, 0.11, { gain: 0.4 }),
      { kind: 'modal', freq: 212, modes: [[1, 0.8, 0.24], [1.9, 0.35, 0.12]] },
    ],
    filters: [{ type: 'lp', f: 4200 }, { type: 'ls', f: 110, db: -3 }, { type: 'peak', f: 200, q: 0.9, db: 4 }],
    drive: 0.12,
  },
  { voices: 3, gap: 20, vary: 0.012, carry: 0 },
);
// 북통(각)을 채로 친다: 딱.
defineSound(
  'buk_tak',
  { level: 0.36, layers: [...wood(760, 0.12, { hard: 0.9 }), { kind: 'modal', freq: 248, modes: [[1, 0.5, 0.14]] }] },
  { voices: 3, gap: 15, vary: 0.012, carry: 0 },
);

// ── 꽹과리 ────────────────────────────────────────────────────────
const kkwaeng = (ring: number): Layer[] => [
  struck(BRASS_PLATE, 548, ring, { beat: 5 }),
  tick(6000, 0.003, { gain: 0.5 }),
];
// 갱: 열어 친다.
defineSound(
  'kk_gaeng',
  { level: 0.17, layers: kkwaeng(0.7), drive: 0.22, filters: [{ type: 'hp', f: 320 }] },
  { voices: 3, gap: 15, vary: 0.006, carry: 0 },
);
// 갯: 손으로 막아 친다.
defineSound(
  'kk_gaet',
  { level: 0.33, layers: kkwaeng(0.11), drive: 0.22, filters: [{ type: 'hp', f: 320 }] },
  { voices: 3, gap: 15, vary: 0.006, carry: 0 },
);

// ── 징 ────────────────────────────────────────────────────────────
const jingBend: Pt[] = [
  [0, 0.42],
  [0.3, 0.06],
  [1.2, 0],
  [5, -0.1],
];
defineSound(
  'jing',
  {
    level: 0.43,
    layers: [
      struck(BRASS_GONG, 168, 5.2, { beat: 1.5, bend: jingBend }),
      // 치는 순간 가장자리가 쨍하고 잠깐 운다
      struck(BRASS_PLATE, 1560, 0.6, { gain: 0.12, beat: 4 }),
      thump(150, 96, 0.14, { gain: 0.35 }),
      { kind: 'noise', gain: 0.12, env: { a: 0.002, d: 0.06 }, filters: [{ type: 'lp', f: 900 }] },
    ],
    filters: [{ type: 'lp', f: 5200 }],
  },
  { voices: 2, gap: 120, vary: 0.004, prio: 3, carry: 0 },
);
defineSound(
  'jing_soft',
  {
    level: 0.25,
    layers: [struck(BRASS_GONG, 168, 3.6, { beat: 1.3, bend: jingBend }), thump(140, 96, 0.12, { gain: 0.25 })],
    filters: [{ type: 'lp', f: 2200 }],
  },
  { voices: 2, gap: 120, vary: 0.004, prio: 2, carry: 0 },
);

// ── 박 ────────────────────────────────────────────────────────────
// 나무쪽 여섯 장을 한꺼번에 접는다. 음악의 처음과 끝을 알린다.
defineSound(
  'bak',
  {
    level: 0.45,
    layers: [
      ...wood(880, 0.12, { hard: 1, repeat: { n: 4, every: 0.0045, decay: 0.8, jitter: 0.4, pitch: 1.04 } }),
      ...wood(310, 0.14, { hard: 0.4, gain: 0.6 }),
    ],
  },
  { voices: 2, gap: 60, carry: 0 },
);

// ── 뜯는 줄 ───────────────────────────────────────────────────────
// 명주실을 손끝으로 뜯는다. 낮은 줄일수록 오래 운다.
defineInstrument('zither', ({ freq, dur, orn }) => {
  const sustain = Math.min(3.2, Math.max(0.5, 2.4 * Math.pow(220 / freq, 0.4)));
  const decay = Math.min(sustain, dur * 1.5 + 0.7);
  let vib: Vibrato | undefined;
  let bend: Pt[] | undefined;
  if (orn === 'vib') vib = { rate: 5.6, depth: 0.42, delay: 0.1, grow: 0.22 };
  else if (orn === 'break')
    bend = [
      [0, 1.1],
      [0.1, 1],
      [0.17, 0],
    ];
  else if (orn === 'rise')
    bend = [
      [0, 0],
      [0.12, 0],
      [0.4, 1.7],
      [decay, 2],
    ];
  else if (orn === 'fall')
    bend = [
      [0, 0],
      [0.1, 0],
      [0.45, -1.8],
      [decay, -2],
    ];
  return {
    level: 0.5,
    layers: [
      { kind: 'pluck', freq, decay, bright: 0.4, pos: 0.17, vib, bend },
      // 손끝이 줄을 놓는 소리
      { kind: 'noise', gain: 0.1, env: { a: 0.0005, d: 0.012 }, filters: [{ type: 'bp', f: 1100, q: 0.8 }] },
    ],
    // 오동나무 울림통
    filters: [
      { type: 'peak', f: 230, q: 1.1, db: 4 },
      { type: 'lp', f: 6000 },
    ],
  };
});

// ── 피리 ──────────────────────────────────────────────────────────
// 대금: 숨이 섞이고, 음을 조금 아래에서 떠올려 잡고, 길게 불면 느리고 넓게 떤다. 세게 불면 청이 운다.
defineInstrument('flute', ({ freq, dur, orn }) => {
  const d = Math.max(0.12, dur);
  const a = Math.min(0.09, d * 0.3);
  const rel = Math.min(0.16, d * 0.35);
  const pitch: Pt[] = [
    [0, freq * (orn === 'rise' ? 0.89 : orn === 'break' ? 1.06 : 0.972)],
    [orn === 'rise' ? d * 0.28 : orn === 'break' ? 0.1 : a, freq * (orn === 'break' ? 1.055 : 1)],
    [orn === 'break' ? 0.17 : a + 0.001, freq],
  ];
  if (orn === 'fall') pitch.push([d * 0.62, freq], [d, freq * 0.885]);
  else pitch.push([d, freq * 0.994]);
  const env: Pt[] = [
    [0, 0],
    [a * 0.5, 0.75],
    [a, 1],
    [Math.max(a + 0.001, d - rel), orn === 'fall' ? 0.6 : 0.86],
    [d, 0],
  ];
  const long = d > 0.45;
  const vib: Vibrato | undefined = long
    ? { rate: orn === 'vib' ? 5.1 : 4.7, depth: orn === 'vib' ? 0.62 : 0.3, delay: Math.min(0.28, d * 0.3), grow: 0.5 }
    : undefined;
  const layers: Layer[] = [
    { kind: 'osc', freq: pitch, partials: [1, 0.46, 0.2, 0.1, 0.05, 0.03], env, vib, jitter: 0.0035 },
    // 숨: 관이 울리는 높이 둘레로 샌다
    {
      kind: 'noise',
      gain: 0.42,
      env: [
        [0, 0],
        [a * 0.4, 1],
        [a * 1.6, 0.42],
        [Math.max(a * 1.6 + 0.001, d - rel), 0.34],
        [d, 0],
      ],
      filters: [
        { type: 'bp', f: Math.min(9000, freq * 2), q: 1.6 },
        { type: 'hp', f: 700 },
      ],
    },
    { kind: 'noise', gain: 0.05, env, filters: [{ type: 'hp', f: 5200 }] },
  ];
  if (long) {
    // 청: 갈대 속청이 떨어 코맹맹이 소리가 얹힌다
    layers.push({
      kind: 'osc',
      freq: pitch,
      vib,
      partials: [0, 0, 0.1, 0.22, 0.34, 0.4, 0.34, 0.26, 0.18, 0.1],
      gain: 0.22,
      env: [
        [0, 0],
        [d * 0.25, 0.3],
        [d * 0.55, 1],
        [Math.max(d * 0.55 + 0.001, d - rel), 0.5],
        [d, 0],
      ],
      tremolo: { rate: 38, depth: 0.35 },
    });
  }
  return { level: 0.32, layers, filters: [{ type: 'lp', f: 7200 }] };
});
