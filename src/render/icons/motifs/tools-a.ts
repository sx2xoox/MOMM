/**
 * 연장 (앞 열둘). 도안 이름 = 연장 id (docs/plan/roster.md).
 * tint 는 그 연장의 기운이 드러나는 자리(줄, 불, 날, 바람)를 물들인다.
 */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { brass, coinAt, fire, glints } from '../parts';
import { motifGroup } from '../registry';

const def = motifGroup('tools');
const PI = Math.PI;
const TAU = PI * 2;

def('saechong', '가지 벌어진 나무 새총', ['조약돌을 메겼다', '쐈다'], (g, v, tint, k0) => {
  const c = tint ?? k0.P.celadon;
  k0.at(g, 0, 2, 0, 1, (k) => {
    const P = k.P;
    if (v === 0) k.cord(g, [-15, -19, -8, -11, 0, -8, 8, -11, 15, -19], 2.6, c);
    else k.cord(g, [-15, -19, 0, -16.5, 15, -19], 2.6, c, false);
    k.put(g, [k.part(k.bar(0, 6, -15, -18, 3.4), P.ochre, 0.5), k.part(k.bar(0, 6, 15, -18, 3.4), P.ochre, 0.5), k.part(k.bar(0, 5, 0, 23, 3.8), P.ochre, 0.6)]);
    k.put(g, [k.part(k.box(0, 16, 9.4, 10, 0, 2.5), P.henBrown, 0)], k.w * 0.85);
    if (v === 0) {
      k.put(g, [k.part(k.box(0, -8, 10, 5.5, 0, 2), P.henBrown, 0), k.part(k.disc(0, -14.5, 6, 2), P.ash, 0.6)]);
    } else {
      k.put(g, [k.part(k.disc(0, -24, 5.4, 2), P.ash, 0.5)]);
      k.put(g, [k.part(k.ribbon([-5, -8, -6, -13], 2.6, 1), c, 0), k.part(k.ribbon([5, -8, 6, -13], 2.6, 1), c, 0)], k.w * 0.7);
    }
  });
});

def('hwal', '살을 메긴 뿔활', ['살을 메겼다', '당겼다'], (g, v, tint, k0) => {
  const c = tint ?? k0.P.celadon;
  const pull = v === 1 ? 19 : 7;
  k0.at(g, v === 1 ? -3 : 1, 0, -0.5, 0.94, (k) => {
    const P = k.P;
    k.cord(g, [7, -25, pull, 0, 7, 25], 1.3, P.paperLit, false);
    k.put(g, [k.part(k.ribbon([9, -27, 3, -23, -9, -14, -11.5, 0, -9, 14, 3, 23, 9, 27], 5, 5, { profile: 'swell', wobble: 0.1 }), P.henBrown, 0)]);
    k.put(g, [k.part(k.box(-11, 0, 6.4, 10, 0, 2.5), P.indigoLit, 0)], k.w * 0.85);
    // 화살
    k.put(g, [
      k.part(k.feather(pull, 0, 9, 6, -0.45, 0), c, 0),
      k.part(k.feather(pull, 0, 9, 6, 0.45, 0), c, 0),
      k.part(k.bar(pull, 0, -24, 0, 1.3), P.ochre, 0),
      k.part(k.poly([-30, 0, -22, -4, -22, 4]), P.ash, 0),
    ]);
  });
});

def('ttakchong', '대나무 통으로 만든 딱총', ['알이 퍼진다', '터진다'], (g, v, tint, k0) => {
  const c = tint ?? k0.P.celadon;
  k0.at(g, -7, 8, -0.55, 1, (k) => {
    const P = k.P;
    const bamboo = k.mix(P.venom, P.ochre, 0.5);
    k.put(g, [k.part(k.bar(-20, 0, -4, 0, 2), P.ochre, 0), k.part(k.box(-21, 0, 6.5, 13, 0, 3), P.henBrown, 0.4)]);
    k.put(g, [k.part(k.box(7, 0, 30, 12.5, 0, 3.5), bamboo, 0.9)]);
    k.hair(g, [1, -6, 0.4, 6], 1.5, 1.3, { profile: 'even', smooth: false });
    k.hair(g, [13, -6, 12.4, 6], 1.5, 1.3, { profile: 'even', smooth: false });
    if (v === 0) {
      k.put(g, [k.part(k.disc(28, -9, 3.2, 1), c, 0), k.part(k.disc(31, 0, 3.6, 2), c, 0), k.part(k.disc(28, 9, 3.2, 3), c, 0), k.part(k.disc(37, -5, 2.6, 4), c, 0), k.part(k.disc(37, 6, 2.6, 5), c, 0)], k.w * 0.85);
    } else {
      k.put(g, [k.part(k.star(31, 0, 11, 7, 0.5, 0.2), c, 0), k.part(k.star(31, 0, 5.5, 7, 0.55, 0.5), k.lighten(c, 0.7), 0)]);
    }
  });
});

def('hwaseung', '심지가 타는 화승총', ['심지에 불', '쏜다'], (g, v, tint, k0) => {
  const c = tint ?? k0.P.wisp;
  k0.at(g, v === 1 ? -4 : -1, v === 1 ? 5 : 2, -0.45, v === 1 ? 0.92 : 1, (k) => {
    const P = k.P;
    k.put(g, [k.part(k.bar(-6, -3.5, 27, -3.5, 2.6), P.ash, 0.4)]);
    k.put(g, [k.part(k.blob([-27, -1, -24, -7.5, -10, -7, 10, -1.5, 10, 3, -8, 4.5, -16, 9, -25, 10, -29, 5], 0.4), P.henBrown, 0.8)]);
    k.put(g, [k.part(k.box(12, -3.5, 3.4, 7.6, 0, 1), brass(k), 0), k.part(k.box(22, -3.5, 3.4, 7.6, 0, 1), brass(k), 0)], k.w * 0.8);
    // 화승: 타들어 가는 심지
    k.cord(g, [-13, -5, -12, -13, -6, -14, -3, -9], 1.5, P.paperAged);
    k.put(g, [k.part(k.disc(-3, -8.5, 2.6), c, 0)], k.w * 0.7);
    if (v === 1) k.put(g, [k.part(k.star(35, -3.5, 10.5, 7, 0.5, 0.1), c, 0), k.part(k.star(35, -3.5, 5, 7, 0.55, 0.4), k.lighten(c, 0.75), 0)]);
  });
  if (v === 0) glints(g, k0, [-9, -17, 3.4], k0.lighten(c, 0.3));
});

def('buchae', '살을 편 쥘부채', ['폈다', '칼바람', '접었다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.jade;
  if (v === 2) {
    k.at(g, 0, 0, 0.6, 1, (q) => {
      q.put(g, [q.part(q.box(0, -2, 8.5, 44, 0, 2), P.ochre, 0.8), q.part(q.box(0, -17, 8.5, 9, 0, 1), c, 0), q.part(q.disc(0, 17, 2.6), brass(q, 0.2), 0)]);
      q.cord(g, [0, 20, -3, 26], 1.5, P.indigoLit, false);
    });
    return;
  }
  const a0 = -PI / 2 - (v === 0 ? 0.92 : 0.6);
  const a1 = -PI / 2 + (v === 0 ? 0.92 : 0.6);
  const py = v === 0 ? 21 : 23;
  const R = v === 0 ? 34 : 38;
  const guard = (a: number): Part => k.part(k.bar(0, py, Math.cos(a) * (R + 1), py + Math.sin(a) * (R + 1), 1.9), P.ochre, 0);
  k.put(g, [guard(a0), guard(a1)]);
  const leaf = k.sector(0, py, 10, R, a0, a1);
  k.put(g, [k.part(leaf, P.paperLit, 0.9)]);
  k.clipped(g, leaf, () => {
    k.flat(g, k.sector(0, py, R - 9, R + 2, a0 - 0.1, a1 + 0.1), c);
    const n = v === 0 ? 8 : 5;
    for (let i = 1; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      k.hair(g, [0, py, Math.cos(a) * R, py + Math.sin(a) * R], 1.1, 0.9, { profile: 'even', smooth: false });
    }
  });
  k.put(g, [k.part(k.disc(0, py, 3.2), brass(k, 0.2), 0)], k.w * 0.85);
  if (v === 1) {
    k.put(g, [k.part(k.crescent(-21, 3, 9, 0.5, PI * 0.1), c, 0), k.part(k.crescent(21, 3, 9, 0.5, PI * 0.9), c, 0)], k.w * 0.85);
  }
});

def('bangul', '자루에 달린 방울 다발', ['방울 다발', '울린다', '한 알'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  const bell = (x: number, y: number, r: number): void => {
    k.put(g, [k.part(k.disc(x, y, r, x + y), brass(k), r > 8 ? 1 : 0.5)]);
    // 방울의 터진 자리: 구멍 하나와 아래로 난 틈
    k.dot(g, x, y + r * 0.1, r * 0.22);
    k.stroke(g, [x, y + r * 0.1, x, y + r * 0.86], Math.max(1.2, r * 0.17), Math.max(1.2, r * 0.17), { profile: 'even', smooth: false });
  };
  if (v === 2) {
    k.put(g, [k.part(k.ribbon([3, -20, 14, -22, 22, -15], 4.4, 2.2, { wobble: 0.3, profile: 'even' }), c, 0), k.part(k.ribbon([-3, -20, -13, -24, -20, -19], 4.4, 2.2, { wobble: 0.3, profile: 'even' }), c, 0)], k.w * 0.85);
    k.put(g, [k.part(k.annulus(0, -19, 5.5, 2.6), P.indigoLit, 0)], k.w * 0.85);
    bell(0, 3, 18.5);
    return;
  }
  k.put(g, [k.part(k.ribbon([1, 12, 12, 13, 18, 22, 24, 21], 5, 3, { wobble: 0.3, profile: 'even' }), c, 0), k.part(k.ribbon([-1, 12, -12, 14, -17, 24], 5, 3, { wobble: 0.3, profile: 'even' }), c, 0)]);
  k.put(g, [k.part(k.bar(0, 8, 0, 25, 2.8), P.ochre, 0.5)]);
  for (const [x, y] of [[-13, -8], [13, -8], [0, -19], [-7.5, 3], [7.5, 3], [0, -6.5]]) bell(x!, y!, 7);
  if (v === 1) k.put(g, [k.part(k.sector(0, -7, 23.5, 26.5, PI * 1.08, PI * 1.38), c, 0), k.part(k.sector(0, -7, 23.5, 26.5, -PI * 0.38, -PI * 0.08), c, 0)], k.w * 0.75);
});

def('yeopjeon', '끈에 꿴 엽전 꾸러미', ['한 줄', '흩어진다', '한 꾸러미'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? brass(k);
  if (v === 2) {
    k.cord(g, [0, -15, 0, -27], 2, P.indigoLit, false);
    for (let i = 6; i >= 0; i--) {
      const a = -PI / 2 + ((i + 0.5) / 7) * TAU;
      coinAt(g, k, Math.cos(a) * 13.5, 4 + Math.sin(a) * 13.5, 9, c, a);
    }
    return;
  }
  const n = v === 0 ? 5 : 3;
  const x0 = v === 0 ? -17 : -19;
  const y0 = v === 0 ? 13 : 16;
  k.cord(g, [x0 - 7, y0 + 7, x0 + n * 8.5 + 2, y0 - n * 6.6 - 2], 2, P.indigoLit, false);
  k.put(g, [k.part(k.disc(x0 - 7, y0 + 7, 2.8), P.indigoLit, 0)], k.w * 0.8);
  for (let i = 0; i < n; i++) coinAt(g, k, x0 + i * 8.5, y0 - i * 6.6, 10.5, c, 0.3);
  if (v === 1) {
    coinAt(g, k, 14, -15, 8.5, c, -0.4);
    coinAt(g, k, 18, 6, 7, c, 0.8);
  }
});

def('solip', '끈으로 묶은 솔잎 다발', ['한 다발', '쏟아진다'], (g, v, tint, k0) => {
  const c = tint ?? k0.P.venom;
  k0.at(g, -15, 19, 0, 1, (k) => {
    const P = k.P;
    const needles: Part[] = [];
    for (let i = 0; i < 9; i++) {
      const a = -1.32 + (i / 8) * 1.1;
      const len = 43 - Math.abs(i - 4) * 1.6;
      const nx = Math.cos(a + PI / 2) * 1.9;
      const ny = Math.sin(a + PI / 2) * 1.9;
      needles.push(k.part(k.poly([nx, ny, Math.cos(a) * len, Math.sin(a) * len, -nx, -ny]), i % 2 ? c : k.darken(c, 0.22), 0));
    }
    needles.push(k.part(k.poly([-4, -3, 3, 4, -6, 9, -10, 5]), k.darken(c, 0.22), 0));
    k.put(g, needles, k.w * 0.9);
    k.put(g, [k.part(k.box(4, -4.5, 5, 13, -0.72, 1.5), P.indigoLit, 0)], k.w * 0.85);
  });
  if (v === 1) k0.put(g, [k0.part(k0.bar(13, 17, 24, 12, 1.2), c, 0), k0.part(k0.bar(-22, -9, -13, -19, 1.2), c, 0), k0.part(k0.bar(4, 24, 15, 23, 1.2), c, 0)], k0.w * 0.8);
});

def('dokkaebibul', '도깨비불을 가둔 네모 등', ['불을 가뒀다', '불이 샌다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.wisp;
  const x = v === 0 ? 1 : -4;
  k.put(g, [k.part(k.bar(x - 21, -19, x + 3, -24.5, 1.9), P.ochre, 0)]);
  k.cord(g, [x, -24, x, -17], 1.3, P.paperAged, false);
  const glass = k.box(x, 3, 21, 31, 0, 4);
  k.put(g, [k.part(glass, k.lighten(c, 0.78), 0.8)]);
  k.at(g, x, 15, 0, 1, (q) => fire(g, q, 0, 0, 13, 21, c, 0.35));
  k.put(g, [k.part(k.bar(x - 7, -11, x - 7, 17, 0.9), P.henBrown, 0), k.part(k.bar(x + 7, -11, x + 7, 17, 0.9), P.henBrown, 0)], k.w * 0.6);
  k.put(g, [k.part(k.trap(x, -15, 12, 22, 5.5), P.henBrown, 0.4), k.part(k.trap(x, 20.5, 22, 14, 5.5), P.henBrown, 0.4)]);
  if (v === 1) {
    k.put(g, [k.part(k.ribbon([14, 2, 19, -5, 15, -11, 20, -19], 8, 0.6, { wobble: 0.2 }), c, 0), k.part(k.disc(15, 7, 6.5, 3), c, 0.5), k.part(k.disc(14.5, 7.5, 3.4, 4), k.lighten(c, 0.75), 0)], k.w * 0.9);
  }
});

def('buk', '옆으로 누인 북과 북채', ['북과 북채', '친다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  // 옆으로 누운 북: 왼쪽 가죽이 보인다
  // 몸통은 쪽빛 칠 (더운 색은 닭의 것)
  k.put(g, [k.part(k.box(4, 4, 34, 33, 0, 9), P.indigoLit, 1.1)]);
  k.put(g, [k.part(k.oval(21, 4, 3.2, 14.5), P.paperLit, 0)], k.w * 0.7);
  k.put(g, [k.part(k.oval(-10, 4, 10.5, 17.5), P.paperLit, 0.8)]);
  if (k.fine) {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.3;
      k.dot(g, -10 + Math.cos(a) * 8.4, 4 + Math.sin(a) * 15, 1.1, P.ashDark);
    }
    k.hair(g, [6, -11, 8, 4, 6, 19], 1.5, 1.2, { profile: 'swell' });
    k.hair(g, [14, -10, 15.5, 4, 14, 18], 1.5, 1.2, { profile: 'swell' });
  }
  // 북채
  k.put(g, [k.part(k.bar(22, -26, -1, -8, 2), P.ochre, 0), k.part(k.disc(-3, -6.5, 5.2, 2), c, 0.5)]);
  if (v === 1) k.put(g, [k.part(k.spark(-19, -17, 8, 0.3, 0.26), c, 0), k.part(k.ribbon([-23, -2, -28, -6], 3, 1.2), c, 0), k.part(k.ribbon([-8, -19, -8, -26], 3, 1.2), c, 0)], k.w * 0.8);
});

def('meokmul', '붓을 꽂은 먹물통', ['붓을 담갔다', '뿌렸다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.shade;
  const dark = k.mix(P.indigo, P.ink, 0.4);
  const x = v === 0 ? -4 : 7;
  if (v === 1) {
    k.put(g, [k.part(k.blob(k.jitter(k.ring(-14, 14, 10.5, 8, 9), 2.2, 4), 0.6), dark, -0.5, c), k.part(k.disc(-23, 2, 2.6, 2), dark, -0.3, c), k.part(k.disc(-4, 24, 2.2, 3), dark, -0.3, c)]);
  }
  const pot = k.blob([x - 13, 1, x - 17.5, 12, x - 11, 23, x + 11, 23, x + 17.5, 12, x + 13, 1], 0.55);
  k.put(g, [k.part(pot, P.paperLit, 1.1)]);
  k.clipped(g, pot, () => k.flat(g, k.box(x, 14, 40, 5), P.indigoLit));
  k.put(g, [k.part(k.oval(x, 1.5, 13.5, 4.4), P.paperLit, 0)]);
  k.put(g, [k.part(k.oval(x, 1.8, 10, 2.8), dark, 0)], k.w * 0.6);
  k.flat(g, k.crescent(x - 3, 1.8, 2.4, 0.4, PI), c);
  // 붓
  k.put(g, [k.part(k.bar(x + 22, -26, x + 9, -8, 2.2), P.ochre, 0), k.part(k.drop(x + 8, -6.5, 3.8, 10, 2.25), dark, -0.5, c)]);
  if (v === 0) k.put(g, [k.part(k.drop(x - 16, -9, 2.6, 6, -PI / 2), dark, -0.3, c)], k.w * 0.8);
});

def('godeureum', '자루를 감은 고드름 창', ['서리 창', '두 자루'], (g, v, tint, k0) => {
  const c = tint ?? k0.P.ice;
  const spear = (k: MotifKit): void => {
    const P = k.P;
    k.put(g, [k.part(k.poly([-27, -7, -22, 8, 30, 1.5, -10, -6.5]), c, 0.8)]);
    k.hair(g, [-22, -3.5, 8, -1.5], 2, 0.7, { color: P.white, smooth: false });
    k.put(g, [k.part(k.box(-21, 0.5, 4.4, 16.5, -0.06, 1.5), P.indigoLit, 0), k.part(k.box(-14.5, 0.5, 4.4, 14, -0.06, 1.5), P.indigoLit, 0)], k.w * 0.85);
  };
  if (v === 0) {
    k0.at(g, -1, 1, -0.78, 1, spear);
    glints(g, k0, [-15, -15, 4, 17, 15, 3.2], k0.P.white);
  } else {
    k0.at(g, 0, 2, -0.95, 0.94, spear);
    k0.at(g, 0, 2, -2.2, 0.94, spear);
  }
});
