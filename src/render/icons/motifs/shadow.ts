/**
 * 그림자의 기운.
 * 어두운 덩어리는 밤 바탕에서 사라지므로, 왼쪽 위에 보랏빛 "빛 면"을 얹어 꼴을 잡는다.
 */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { perchBird } from '../parts';
import { motifGroup } from '../registry';

const def = motifGroup('shadow');
const PI = Math.PI;
const TAU = PI * 2;

/** 그림자 덩어리의 색 */
// 그림자의 어둠은 기운 색을 먹으로 누른 것. 밤 바탕(쪽빛 검정)보다는 밝아야 덩어리가 보인다
const darkOf = (k: MotifKit, c: string): string => k.mix(c, k.P.ink, 0.62);
/** 어두운 부품: 왼쪽 위에 빛 면 */
const dusk = (k: MotifKit, path: Path2D, rim: string, depth = 0.9): Part => k.part(path, darkOf(k, rim), -depth * 1.25, rim);

def('inkblot', '종이에 번진 먹 얼룩', ['한 방울', '흘러내린다', '세 방울'], (g, v, tint, k) => {
  const c = tint ?? k.P.shade;
  const blot = (x: number, y: number, r: number, seed: number): Part => dusk(k, k.blob(k.jitter(k.ring(x, y, r, r * 0.92, 11, seed), r * 0.16, seed), 0.62), c, r / 20);
  if (v === 2) {
    k.put(g, [blot(-9, -9, 13, 3), blot(12, 3, 10, 5), blot(-7, 15, 7.5, 8)]);
    return;
  }
  const parts: Part[] = [];
  if (v === 1) parts.push(dusk(k, k.bar(-9, 4, -9, 23, 3.2), c, 0), dusk(k, k.bar(2, 8, 2, 17, 2.8), c, 0), dusk(k, k.bar(11, 4, 11, 26, 3), c, 0));
  parts.push(blot(0, v === 1 ? -5 : 0, v === 1 ? 19 : 21, 4));
  k.put(g, parts);
  if (v === 0) k.put(g, [dusk(k, k.disc(21, -19, 3.4, 2), c, 0.3), dusk(k, k.disc(-22, 19, 2.6, 3), c, 0.3)], k.w * 0.8);
});

def('eclipse', '검은 달이 가린 해', ['다 가렸다', '반쯤 가렸다', '빛 한 점'], (g, v, tint, k) => {
  const c = tint ?? k.P.shade;
  const hot = k.lighten(c, 0.7);
  if (v === 0) {
    k.put(g, [k.part(k.star(0, 0, 26, 12, 0.72, 0.1), c, 0), k.part(k.disc(0, 0, 19, 2, 0.01), hot, 0)]);
    k.put(g, [dusk(k, k.disc(0, 0, 15.5, 3, 0.01), c, 0.5)], k.w * 0.8);
  } else if (v === 1) {
    k.put(g, [k.part(k.star(-3, -3, 24, 12, 0.76, 0.1), c, 0), k.part(k.disc(-3, -3, 18.5, 2, 0.01), hot, 0.7)]);
    k.put(g, [dusk(k, k.disc(7, 6, 17, 3, 0.01), c, 0.6)]);
  } else {
    k.put(g, [k.part(k.annulus(0, 1, 21, 17.2), hot, 0)]);
    k.flat(g, k.disc(0, 1, 17.2, 3, 0.01), darkOf(k, c));
    k.put(g, [k.part(k.spark(14.5, -13.5, 11.5, 0.2, 0.24), hot, 0)]);
  }
});

/** 탈. 웃는 눈, 따로 노는 턱. 원점 = 얼굴 가운데 */
function mask(g: IconG, k: MotifKit, c: string, kind: number): void {
  const P = k.P;
  k.cord(g, [-17, -6, -23, 4, -21, 16], 1.5, P.cinnabar);
  k.cord(g, [17, -6, 23, 4, 21, 16], 1.5, P.cinnabar);
  const face = k.blob([-17, -8, -13, -21, 0, -25, 13, -21, 17, -8, 14, 6, 0, 10, -14, 6], 0.55);
  const chin = k.blob([-12, 10, 0, 13, 12, 10, 9, 21, 0, 25, -9, 21], 0.55);
  k.put(g, [k.part(chin, c, 0.8), k.part(face, c, 1)]);
  // 웃는 눈과 눈썹
  for (const s of [-1, 1]) {
    k.flat(g, k.crescent(8 * s, -6, 5.4, 0.42, PI / 2), P.ink);
    k.stroke(g, [3 * s, -15, 9 * s, -17.5, 15 * s, -13], 2.6, 1.2);
  }
  k.put(g, [k.part(k.trap(0, -1.5, 3.4, 8, 10), k.darken(c, 0.14), 0)], k.w * 0.6);
  k.flat(g, k.crescent(0, 3.5, 7.5, 0.3, -PI / 2), P.ink);
  if (kind === 1) {
    k.dot(g, -11, 1, 2.6, P.cinnabar);
    k.dot(g, 11, 1, 2.6, P.cinnabar);
    k.dot(g, 0, -19, 2.2, P.cinnabar);
  } else if (k.fine) {
    k.stroke(g, [-7, -20.5, 0, -21.5, 7, -20.5], 1.4, 1.1, { profile: 'swell' });
    k.stroke(g, [-13, 1, -11, 5], 1.4, 0.8);
    k.stroke(g, [13, 1, 11, 5], 1.4, 0.8);
  }
}

def('mask', '턱이 따로 노는 탈', ['웃는 탈', '연지 찍은 탈', '깨진 탈'], (g, v, tint, k) => {
  const c = tint ?? k.P.henCream;
  if (v === 2) {
    g.save();
    g.beginPath();
    g.moveTo(-32, -32);
    g.lineTo(13, -32);
    g.lineTo(6, -12);
    g.lineTo(13, -4);
    g.lineTo(3, 8);
    g.lineTo(9, 32);
    g.lineTo(-32, 32);
    g.closePath();
    g.clip();
    mask(g, k, c, 0);
    g.restore();
    k.stroke(g, [13, -27, 6, -12, 13, -4, 3, 8, 8, 26], 2.6, 2, { smooth: false, profile: 'even' });
    k.put(g, [k.part(k.poly([17, 6, 24, 12, 18, 21, 13, 13]), c, 0.5)], k.w * 0.9);
    return;
  }
  mask(g, k, c, v);
});

/** 오려 낸 사람 꼴. 원점 = 발 사이 */
function figure(k: MotifKit, x: number, y: number, s: number): Path2D[] {
  const at = (pts: number[]): number[] => k.place(pts, x, y, 0, s);
  return [
    k.blob(at([-7, -27, 7, -27, 13, -2, 11, 0, -11, 0, -13, -2]), 0.3),
    k.poly(at([-7, -26, -18, -13, -13, -10, -5, -19])),
    k.poly(at([7, -26, 18, -13, 13, -10, 5, -19])),
    k.disc(x, y - 34 * s, 6.6 * s, 2),
  ];
}

def('silhouette', '사람 꼴로 선 그림자 분신', ['제 그림자와', '둘로', '셋으로'], (g, v, tint, k) => {
  const c = tint ?? k.P.shade;
  if (v === 0) {
    k.put(g, [k.part(k.blob([-4, 17, 6, 12, 25, 16, 26, 22, 8, 25, -6, 22], 0.5), c, 0)], k.w * 0.8);
    k.put(g, figure(k, -5, 20, 1.08).map((p, i) => dusk(k, p, c, i === 0 ? 0.9 : 0.5)));
  } else if (v === 1) {
    k.put(g, figure(k, 9, 18, 0.98).map((p) => k.part(p, c, 0)));
    k.put(g, figure(k, -7, 22, 1.02).map((p, i) => dusk(k, p, c, i === 0 ? 0.9 : 0.5)));
  } else {
    k.put(g, figure(k, 15, 15, 0.8).map((p) => k.part(p, k.lighten(c, 0.5), 0)));
    k.put(g, figure(k, 2, 19, 0.9).map((p) => k.part(p, c, 0)));
    k.put(g, figure(k, -12, 23, 1).map((p, i) => dusk(k, p, c, i === 0 ? 0.9 : 0.5)));
  }
});

/** 깃 하나. 원점 = 깃촉 */
function quill(g: IconG, k: MotifKit, c: string, len: number): void {
  const P = k.P;
  k.put(g, [k.part(k.bar(0, 0, -6, 2, 1.2), P.bone, 0), dusk(k, k.feather(0, 0, len, len * 0.46, 0, 0.14), c, 0.8)]);
  k.hair(g, [0, 0, len * 0.5, len * 0.03, len * 0.94, len * 0.1], 1.6, 0.6, { color: P.ash });
  k.hair(g, [len * 0.5, len * 0.16, len * 0.62, len * 0.07], 1.5, 0.6, { color: P.paperLit });
  k.hair(g, [len * 0.3, -len * 0.14, len * 0.4, -len * 0.04], 1.5, 0.6, { color: P.paperLit });
}

def('crowfeather', '끝이 갈라진 까마귀 깃', ['한 대', '엇갈린 두 대', '흩날린다'], (g, v, tint, k) => {
  const c = tint ?? k.P.shade;
  if (v === 0) k.at(g, -17, 21, -0.92, 1, (q) => quill(g, q, c, 52));
  else if (v === 1) {
    k.at(g, -17, 21, -0.82, 1, (q) => quill(g, q, c, 50));
    k.at(g, 17, 21, -2.32, 1, (q) => quill(g, q, c, 50));
  } else {
    k.at(g, -22, -1, -0.95, 1, (q) => quill(g, q, c, 31));
    k.at(g, -4, 25, -1.25, 1, (q) => quill(g, q, c, 33));
    k.at(g, 0, -7, -0.25, 1, (q) => quill(g, q, c, 28));
  }
});

def('well', '돌로 쌓은 깊은 우물', ['두레박 틀', '달이 빠졌다', '두레박'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.shade;
  const stone = P.ash;
  if (v !== 1) {
    k.put(g, [k.part(k.bar(-17, 2, -17, -23, 2), P.ochre, 0), k.part(k.bar(17, 2, 17, -23, 2), P.ochre, 0), k.part(k.bar(-21, -23, 21, -23, 2.4), P.henBrown, 0)]);
    k.cord(g, [0, -22, 0, v === 2 ? -8 : 4], 1.4, P.paperAged, false);
  }
  const body = k.blob([-21, 3, -21, 17, -12, 24, 12, 24, 21, 17, 21, 3], 0.45);
  k.put(g, [k.part(body, stone, 1)]);
  if (k.fine) {
    k.stroke(g, [-21, 13.5, 0, 16.5, 21, 13.5], 1.4, 1.2, { profile: 'even' });
    for (const x of [-11, 2, 13]) k.stroke(g, [x, 9, x + 0.5, 15], 1.3, 1);
    for (const x of [-5, 8]) k.stroke(g, [x, 17, x + 0.5, 23], 1.3, 1);
  }
  k.put(g, [k.part(k.oval(0, 3, 21.5, 7.2), k.lighten(stone, 0.25), 0)]);
  k.put(g, [k.part(k.oval(0, 3.4, 15.5, 4.6), k.mix(c, P.ink, 0.6), 0)], k.w * 0.7);
  if (v === 1) {
    k.flat(g, k.crescent(-1, 3.4, 3.8, 0.5, PI + 0.5), P.moon);
    k.put(g, [k.part(k.crescent(1, -14, 10.5, 0.5, PI + 0.5), P.moon, 0.6)]);
  } else {
    k.flat(g, k.crescent(-4, 3.6, 3.4, 0.4, PI), c);
  }
  if (v === 2) k.put(g, [k.part(k.trap(0, -5, 13, 9.5, 9), P.ochre, 0.7), k.part(k.box(0, -6.5, 13, 2.2), P.henBrown, 0)], k.w * 0.9);
});

def('crow', '가지에 앉은 까마귀', ['앉았다', '운다', '날아간다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.shade;
  if (v === 2) {
    k.put(g, [
      dusk(k, k.blob([-2, -2, -11, -19, -26, -14, -16, -6, -22, 1, -8, 6], 0.4), c, 0.8),
      dusk(k, k.blob([2, -2, 10, -21, 25, -19, 17, -9, 24, -3, 9, 5], 0.4), c, 0.8),
      dusk(k, k.feather(1, 4, 21, 11, 1.2, 0), c, 0.4),
      dusk(k, k.oval(0, 2, 8, 6, 0.3), c, 0.6),
      k.part(k.poly([-8, 6, -16, 13, -5, 10]), P.ashDark, 0),
      dusk(k, k.disc(-5, 6, 5, 3), c, 0.4),
    ]);
    k.dot(g, -6.4, 5.4, 1.7, P.paperLit);
    return;
  }
  k.put(g, [k.part(k.bar(-25, 19, 25, 17, 2.4), P.henBrown, 0), k.part(k.bar(10, 18, 19, 11, 1.4), P.henBrown, 0)]);
  k.at(g, 1, 0, v === 1 ? -0.22 : 0, 1.12, (q) => perchBird(g, q, { body: darkOf(q, c), rim: c, tail: 21, open: v === 1 }));
  if (v === 1) k.put(g, [k.part(k.ribbon([-22, -24, -25, -19], 2.6, 1.2), c, 0), k.part(k.ribbon([-16, -27, -17, -22], 2.6, 1.2), c, 0)], k.w * 0.7);
});
