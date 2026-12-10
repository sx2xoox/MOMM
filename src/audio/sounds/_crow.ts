/**
 * 꼬끼오를 짓는 재료. 울음(crow_full), 끊긴 울음(crow_cut), 날이 밝는 소리(dawn)가 함께 쓴다.
 */
import type { Layer, Pt, Recipe } from '../recipe';
import { air, cry, feathers, thump, tick, vowels } from './_kit';

/** f0 꺾은선 전체를 배수로 옮긴다 */
const scaleF = (pts: readonly Pt[], k: number): Pt[] => pts.map(([t, f]): Pt => [t, f * k]);

// ── 꼬끼오 ────────────────────────────────────────────────────────
// 세 마디다. 꼬(짧고 낮다) · 끼(짧고 높고 밝다) · 오(길게 버티다 흘러내린다).
// 무섭게 들리도록: 한 옥타브 아래에서 갈라지는 목, 살짝 어긋난 둘째 목, 반음 아래에서 비비는 셋째 목.
const KKO = 0.2;
const KKI_AT = 0.25;
const KKI_END = 0.5;
const O_AT = 0.54;

interface CrowShape {
  f0: Pt[];
  env: Pt[];
  end: number;
}

/** cut 이 있으면 그 시각에 목이 졸린다 */
function crowShape(len: number, cut?: number): CrowShape {
  const f0: Pt[] = [
    [0, 430],
    [0.07, 560],
    [KKO, 520],
    [KKI_AT, 650],
    [KKI_AT + 0.08, 880],
    [KKI_END, 850],
    [O_AT, 800],
    [O_AT + 0.09, 950],
    [O_AT + 0.5, 925],
    [len * 0.72, 880],
    [len * 0.9, 640],
    [len, 400],
  ];
  const env: Pt[] = [
    [0, 0],
    [0.012, 0.8],
    [KKO - 0.04, 0.7],
    [KKO, 0.06],
    [KKI_AT, 0.06],
    [KKI_AT + 0.012, 0.95],
    [KKI_END - 0.03, 0.85],
    [KKI_END + 0.01, 0.3],
    [O_AT + 0.03, 0.9],
    [O_AT + 0.2, 1],
    [len * 0.72, 0.9],
    [len * 0.9, 0.5],
    [len, 0],
  ];
  if (cut === undefined) return { f0, env, end: len };
  // 졸린다: 높이가 한순간에 꺼지고 소리가 끊긴다
  const keepF = f0.filter((p) => p[0] < cut);
  const keepE = env.filter((p) => p[0] < cut);
  const lastF = keepF[keepF.length - 1]![1];
  keepF.push([cut, lastF], [cut + 0.05, lastF * 1.12], [cut + 0.13, 260]);
  keepE.push([cut, 1], [cut + 0.06, 0.9], [cut + 0.13, 0]);
  return { f0: keepF, env: keepE, end: cut + 0.13 };
}

/** p 는 목청 높이의 배수, len 은 울음 길이(초). cut 을 주면 그 시각에 졸린다 */
export function crow(p: number, len: number, cut?: number): Layer[] {
  const { f0, env, end } = crowShape(len, cut);
  const mouth = vowels([
    [0, 'o'],
    [KKO, 'o'],
    [KKI_AT + 0.02, 'i'],
    [KKI_END, 'i'],
    [O_AT + 0.06, 'o'],
    [len * 0.75, 'o'],
    [len, 'u'],
  ]);
  const tremor = { rate: 6.4, depth: 0.45, delay: O_AT + 0.3, grow: 0.9 };
  const layers: Layer[] = [
    // 제 목
    cry(scaleF(f0, p), env, mouth, { rough: 0.45, jitter: 0.03, breath: 0.2, tilt: 4200, vib: tremor }),
    // 어긋난 둘째 목
    cry(scaleF(f0, p * 1.013), env, mouth, { rough: 0.5, jitter: 0.04, breath: 0.1, at: 0.014, gain: 0.6, pan: 0.5, vib: tremor }),
    // 반음 아래에서 비비는 셋째 목
    cry(scaleF(f0, p * 0.945), env, mouth, { rough: 0.7, jitter: 0.05, breath: 0.1, at: 0.022, gain: 0.34, pan: -0.5 }),
    // 한 옥타브 아래의 갈라진 목
    cry(scaleF(f0, p * 0.5), env, vowels([[0, 'o'], [len, 'u']], 0.8), { rough: 0.95, jitter: 0.06, breath: 0.05, tilt: 2400, gain: 0.55 }),
    // 마디 머리의 된소리(ㄲ)
    tick(3000, 0.009, { gain: 0.3 }),
    tick(3800, 0.009, { gain: 0.34, at: KKI_AT }),
    // 새는 숨
    {
      kind: 'noise',
      gain: 0.16,
      env,
      formants: [{ f: 1500 * p, q: 2 }, { f: 3200, q: 3, gain: 0.7 }],
    },
  ];
  if (cut !== undefined) {
    // 캑, 하고 막히는 소리와 푸드덕
    layers.push(
      air([[0, 2600], [0.09, 900]], { a: 0.002, d: 0.09 }, { at: end - 0.08, gain: 0.7, q: 1.2 }),
      thump(200, 90, 0.07, { at: end - 0.04, gain: 0.7 }),
      feathers(0.22, { at: end - 0.02, gain: 0.5 }),
    );
  }
  return layers;
}

export const CROW_LEN = 2.35;

/** 다 운 울음 한 번 */
export const crowFull = (p: number, len: number, level: number, tail: number): Recipe => ({
  level,
  layers: crow(p, len),
  drive: 0.28,
  filters: [
    { type: 'peak', f: 2900, q: 1.2, db: 4 },
    { type: 'hp', f: 140 },
  ],
  space: { mix: 0.3, time: tail, damp: 0.32, pre: 0.03, size: 1.2 },
});
