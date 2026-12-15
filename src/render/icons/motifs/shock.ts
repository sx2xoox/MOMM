/** 벼락의 기운. 흰 보라. */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { glints } from '../parts';
import { motifGroup } from '../registry';

const def = motifGroup('shock');
const PI = Math.PI;
const TAU = PI * 2;

const BOLT = [3, -27, -16, 4, -4, 4, -12, 27, 17, -9, 5, -9, 16, -27];

/** 벼락 한 줄기를 부품으로 */
function boltPart(k: MotifKit, c: string, x = 0, y = 0, rot = 0, s = 1, depth = 0.9): Part {
  return k.part(k.poly(k.place(k.jitter(BOLT, 0.6, 3), x, y, rot, s)), c, depth);
}

def('bolt', '꺾여 내리꽂는 벼락 줄기', ['한 줄기', '두 줄기', '갈라진다'], (g, v, tint, k) => {
  const c = tint ?? k.P.violet;
  const hot = k.lighten(c, 0.75);
  if (v === 0) {
    k.put(g, [boltPart(k, c)]);
    k.hair(g, [6, -21, -8, 0.5, 1.5, 0.5, -4, 15], 3, 0.8, { color: hot, smooth: false });
  } else if (v === 1) {
    k.put(g, [boltPart(k, c, 12, 6, 0.22, 0.62, 0.6)]);
    k.put(g, [boltPart(k, c, -7, -1, -0.1, 0.94)]);
    k.hair(g, [-2, -19, -13, -1.5, -5, -1.5, -9, 11], 2.4, 0.8, { color: hot, smooth: false });
  } else {
    k.put(g, [boltPart(k, c, -3, 0, -0.08, 1), boltPart(k, c, 12, 10, -0.62, 0.56, 0)]);
    k.hair(g, [2.5, -21, -10, -0.5, -1.5, -0.5, -6, 13], 2.6, 0.8, { color: hot, smooth: false });
  }
});

/** 먹구름. 원점 = 구름 가운데. 배 쪽에만 그늘이 진다 */
function cloud(g: IconG, k: MotifKit, fill: string): void {
  k.put(g, [
    k.part(k.disc(-13, 1, 9, 1), fill, 0),
    k.part(k.disc(-3, -6, 12, 2), fill, 0),
    k.part(k.disc(11, -1, 10.5, 3), fill, 0),
    k.part(k.box(0, 6, 42, 10, 0, 5), fill, 0.9, k.P.indigoLit),
  ]);
  // 칼로 파낸 구름 무늬
  const line = k.P.paperLit;
  k.hair(g, [2, -5, -3, -10, -9, -6, -6, 0, 0, -0.5], 2, 0.9, { color: line });
  k.hair(g, [16, 0, 12, -4.5, 7.5, -1], 1.8, 0.8, { color: line });
  k.hair(g, [-17, 4, -13, 0.5, -9.5, 3.5], 1.6, 0.7, { color: line });
}

def('stormcloud', '벼락을 품은 먹구름', ['벼락을 품고', '비가 온다', '구름 둘'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.violet;
  // 밤 바탕에서도 덩어리가 보일 만큼만 어둡다
  const dark = k.mix(P.indigoLit, P.violet, 0.3);
  if (v === 0) {
    k.put(g, [boltPart(k, c, 1, 9, 0.05, 0.66)]);
    k.at(g, 0, -11, 0, 1.12, (q) => cloud(g, q, dark));
  } else if (v === 1) {
    k.put(g, [k.part(k.bar(-13, 7, -17, 17, 1.8), c, 0), k.part(k.bar(-4, 13, -8, 24, 1.8), c, 0), k.part(k.bar(15, 7, 11, 18, 1.8), c, 0)], k.w * 0.8);
    k.put(g, [boltPart(k, c, 5, 10, 0.05, 0.56)]);
    k.at(g, 0, -11, 0, 1.12, (q) => cloud(g, q, dark));
  } else {
    k.put(g, [k.part(k.poly([-8, -9, 8, -1, 2, 1, 12, 12, -6, 3, 0, 1]), c, 0.5)]);
    k.at(g, -8, -14, 0, 0.78, (q) => cloud(g, q, dark));
    k.at(g, 9, 15, 0, 0.74, (q) => cloud(g, q, dark));
  }
});

/** 북의 낯: 삼태극 */
function drumFace(g: IconG, k: MotifKit, c: string, r: number): void {
  const P = k.P;
  k.put(g, [k.part(k.disc(0, 0, r, 2, 0.015), P.henRust, 0.9)]);
  k.put(g, [k.part(k.disc(0, 0, r * 0.8, 3, 0.015), P.paperLit, 0)], k.w * 0.75);
  const R = r * 0.56;
  const cols = [c, P.indigoLit, P.cinnabar];
  const commas: Part[] = [];
  for (let i = 0; i < 3; i++) {
    const a = -PI / 2 + (i * TAU) / 3;
    const b = a + TAU / 3;
    const p = new Path2D();
    p.moveTo(0, 0);
    p.arc((Math.cos(a) * R) / 2, (Math.sin(a) * R) / 2, R / 2, a + PI, a);
    p.arc(0, 0, R, a, b);
    p.arc((Math.cos(b) * R) / 2, (Math.sin(b) * R) / 2, R / 2, b, b + PI, true);
    p.closePath();
    commas.push(k.part(p, cols[i]!, 0));
  }
  k.put(g, commas, k.w * 0.6);
  if (k.fine) for (let i = 0; i < 10; i++) k.dot(g, Math.cos((i / 10) * TAU) * r * 0.9, Math.sin((i / 10) * TAU) * r * 0.9, r * 0.05, P.gardenia);
}

def('thunderdrum', '삼태극을 그린 천둥 북', ['북 하나', '북채를 메고', '북 셋'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.violet;
  if (v === 0) {
    drumFace(g, k, c, 23);
    glints(g, k, [-22, -21, 4, 23, 21, 3.2], k.lighten(c, 0.3));
  } else if (v === 1) {
    const stick = (s: number): Part[] => [k.part(k.bar(-18 * s, 22, 19 * s, -19, 2), P.ochre, 0), k.part(k.disc(21 * s, -21, 4.2), P.paperLit, 0)];
    k.put(g, [...stick(1), ...stick(-1)]);
    drumFace(g, k, c, 18.5);
  } else {
    k.put(g, [k.part(k.annulus(0, 2, 17.5, 13.5), P.ash, 0)], k.w * 0.8);
    k.at(g, 0, -13, 0, 1, (q) => drumFace(g, q, c, 11));
    k.at(g, -14, 12, 0, 1, (q) => drumFace(g, q, c, 11));
    k.at(g, 14, 12, 0, 1, (q) => drumFace(g, q, c, 11));
  }
});

def('forkedbranch', '벼락 맞아 쪼개진 나무', ['쪼개진 줄기', '벼락 맞는 가지', '그루터기'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.violet;
  const hot = k.lighten(c, 0.6);
  const wood = P.henBrown;
  if (v === 0) {
    k.put(g, [k.part(k.poly([-3, 26, -4, -6, 0, -12, 4, -6, 3, 26]), hot, 0)]);
    k.put(g, [
      k.part(k.poly([-10, 26, -7, 9, -9, -1, -21, -21, -14, -27, -3, -9, -1.5, 4, -1.5, 26]), wood, 0.9),
      k.part(k.poly([1.5, 26, 1.5, 3, 4.5, -8, 13, -25, 20, -20, 10, -3, 8, 10, 10, 26]), wood, 0.9),
      k.part(k.bar(-13, -8, -22, -6, 1.6), wood, 0),
      k.part(k.bar(13, -9, 23, -9, 1.6), wood, 0),
    ]);
    // 그을린 끝
    k.put(g, [k.part(k.poly([-21, -21, -14, -27, -11, -22, -17, -15]), P.inkSoft, 0), k.part(k.poly([13, -25, 20, -20, 16, -14, 10.5, -19.5]), P.inkSoft, 0)], k.w * 0.6);
    k.put(g, [boltPart(k, c, 0, -17, 0, 0.36, 0)], k.w * 0.8);
  } else if (v === 1) {
    k.put(g, [
      k.part(k.poly([-26, 21, -24, 13, -6, 7, 9, 5, 26, -3, 26, 4, 11, 12, -5, 14]), wood, 0.8),
      k.part(k.bar(-10, 9, -16, -2, 1.8), wood, 0),
      k.part(k.bar(14, 6, 21, 15, 1.8), wood, 0),
      k.part(k.bar(-16, -2, -22, -4, 1.3), wood, 0),
    ]);
    k.put(g, [k.part(k.spark(4, 6, 9, 0.3), hot, 0)], k.w * 0.8);
    k.put(g, [boltPart(k, c, 6, -12, 0.12, 0.66)]);
  } else {
    k.put(g, [k.part(k.ribbon([2, -8, -5, -15, 3, -20, -2, -28], 6, 1.4, { wobble: 0.3, profile: 'swell' }), P.ash, 0)], k.w * 0.7);
    k.put(g, [k.part(k.poly([-17, 24, -13, 2, -9, -7, -5, 1, -1, -5, 3, 2, 8, -9, 13, 2, 17, 24, 8, 21, 0, 25, -9, 21]), wood, 1)]);
    k.put(g, [k.part(k.poly([-2.5, 1, 0, -4, 2.5, 2, 1.2, 15, -1.2, 15]), hot, 0)], k.w * 0.6);
    k.hair(g, [-10, 9, -9, 19], 1.6, 0.7);
    k.hair(g, [9, 8, 10, 18], 1.6, 0.7);
    k.put(g, [k.part(k.spark(16, -14, 6, 0.2, 0.26), c, 0), k.part(k.spark(-17, -8, 4, 0, 0.26), c, 0)], k.w * 0.75);
  }
});

def('sparkring', '둥글게 도는 불똥의 고리', ['여섯 불똥', '가운데 큰 불똥', '끊긴 고리'], (g, v, tint, k) => {
  const c = tint ?? k.P.violet;
  const hot = k.lighten(c, 0.6);
  if (v === 0) {
    k.put(g, [k.part(k.annulus(0, 0, 18.5, 12.5), hot, 0.8)]);
    const parts: Part[] = [];
    for (let i = 0; i < 6; i++) {
      const a = -PI / 2 + (i / 6) * TAU;
      parts.push(k.part(k.spark(Math.cos(a) * 17.5, Math.sin(a) * 17.5, i % 2 ? 6 : 9.5, a), c, 0));
    }
    k.put(g, parts, k.w * 0.85);
  } else if (v === 1) {
    k.put(g, [k.part(k.annulus(0, 0, 24, 19.5), c, 0.6)]);
    k.put(g, [k.part(k.spark(0, 0, 17, 0, 0.26), hot, 0), k.part(k.spark(0, 0, 9, PI / 4, 0.3), c, 0)]);
  } else {
    const parts: Part[] = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU - 0.4;
      parts.push(k.part(k.sector(0, 0, 18, 24, a, a + 1.5), c, 0));
      parts.push(k.part(k.sector(0, 0, 8.5, 13, a + 1, a + 2.6), hot, 0));
    }
    k.put(g, parts);
    k.put(g, [k.part(k.spark(0, 0, 6.5), c, 0)], k.w * 0.8);
  }
});

def('static', '정전기 오른 나무 얼레빗', ['불똥이 튄다', '머리칼이 선다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.violet;
  const hot = k.lighten(c, 0.55);
  k.at(g, 0, v === 0 ? -3 : 3, v === 0 ? -0.12 : 0.1, 1, (q) => {
    const teeth: Part[] = [];
    for (let i = -5; i <= 5; i++) teeth.push(q.part(q.bar(i * 4.4, 0, i * 4.4, 14 - Math.abs(i) * 0.5, Math.abs(i) === 5 ? 1.9 : 1.15), P.ochre, 0));
    q.put(g, teeth, q.w * 0.75);
    q.put(g, [q.part(q.blob([-24.5, 1.5, -21, -8, -11, -14.5, 0, -16.5, 11, -14.5, 21, -8, 24.5, 1.5], 0.45), P.henBrown, 1)]);
    q.hair(g, [-14, -5, -7, -9.5, 0, -11, 7, -9.5, 14, -5], 1.8, 1.4, { color: P.ochre, profile: 'swell' });
  });
  if (v === 0) {
    k.put(g, [boltPart(k, c, -15, 18, 0.5, 0.3, 0), boltPart(k, c, 14, 19, -0.4, 0.34, 0)], k.w * 0.8);
    glints(g, k, [0, 21, 4.5, -22, -19, 3, 21, -20, 3.6], hot);
  } else {
    const hairs: Part[] = [];
    for (let i = -2; i <= 2; i++) hairs.push(k.part(k.ribbon([i * 8, -11, i * 9.5 + 1.5, -19, i * 10.5 - 1, -27], 3.4, 0.8, { wobble: 0.5, seed: i + 9 }), c, 0));
    k.put(g, hairs, k.w * 0.8);
    glints(g, k, [-22, 21, 3.4, 22, 20, 4], hot);
  }
});
