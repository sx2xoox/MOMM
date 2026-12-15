/**
 * 화면 소리. 목탁, 죽비, 도장, 종이. 전자음은 없다.
 */
import { defineSound } from '../registry';
import { air, bamboo, thump, tick, wood } from './_kit';

const UI = { carry: 0, vary: 0.015, prio: 2 } as const;

// 초점이 옮겨 간다: 목탁을 채 끝으로 톡.
defineSound('ui_move', { level: 0.2, layers: wood(940, 0.15, { hard: 0.35 }) }, { ...UI, voices: 2, gap: 30 });

// 고른다: 죽비 한 번.
defineSound(
  'ui_ok',
  { level: 0.54, layers: [...bamboo(1180, 0.15), thump(300, 190, 0.04, { gain: 0.4 })] },
  { ...UI, voices: 2, gap: 40 },
);

// 물린다: 낮은 목탁. 채를 눕혀 무디게.
defineSound(
  'ui_back',
  { level: 0.21, layers: wood(520, 0.18, { hard: 0.15 }), filters: [{ type: 'lp', f: 2600 }] },
  { ...UI, voices: 2, gap: 40 },
);

// 도장을 찍는다: 나무 도장이 종이 깔린 상을 누른다.
defineSound(
  'ui_stamp',
  {
    level: 0.55,
    layers: [
      thump(190, 84, 0.12),
      { kind: 'noise', gain: 0.6, env: { a: 0.001, d: 0.05 }, filters: [{ type: 'lp', f: 900 }] },
      ...wood(318, 0.14, { hard: 0.4, gain: 0.8 }),
      // 떼는 순간 종이가 살짝 들린다
      air(3400, { a: 0.004, d: 0.07 }, { at: 0.06, gain: 0.07, grain: { rate: 300, len: 0.003 }, q: 0.8 }),
    ],
  },
  { ...UI, voices: 2, gap: 80, prio: 3 },
);

// 장을 넘긴다: 한지 한 장.
defineSound(
  'ui_page',
  {
    level: 0.16,
    layers: [
      air(
        [
          [0, 900],
          [0.1, 3000],
          [0.24, 1800],
        ],
        [
          [0, 0],
          [0.03, 0.5],
          [0.09, 1],
          [0.17, 0.3],
          [0.24, 0],
        ],
        { q: 0.7 },
      ),
      {
        kind: 'noise',
        gain: 0.5,
        env: [
          [0, 0],
          [0.05, 1],
          [0.2, 0.4],
          [0.24, 0],
        ],
        filters: [{ type: 'bp', f: 3600, q: 0.6 }],
        grain: { rate: 160, len: 0.003 },
      },
      // 장이 내려앉는다
      { kind: 'noise', gain: 0.5, at: 0.17, env: { a: 0.004, d: 0.05 }, filters: [{ type: 'lp', f: 480 }] },
    ],
  },
  { ...UI, voices: 2, gap: 60 },
);

// 안 된다: 막은 목탁을 두 번.
defineSound(
  'ui_deny',
  {
    level: 0.24,
    layers: wood(322, 0.1, { hard: 0.2, repeat: { n: 2, every: 0.11, decay: 0.8 } }),
    filters: [{ type: 'lp', f: 1500 }],
  },
  { ...UI, voices: 1, gap: 120 },
);

// 켜고 끈다: 나무 걸쇠.
defineSound(
  'ui_toggle',
  { level: 0.19, layers: [...wood(1480, 0.07, { hard: 0.8 }), ...wood(1040, 0.1, { hard: 0.5, at: 0.045, gain: 0.8 })] },
  { ...UI, voices: 2, gap: 40 },
);
