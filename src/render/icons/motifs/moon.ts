/** 달의 기운. 푸른 기 도는 흰빛. */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { glints } from '../parts';
import { motifGroup } from '../registry';

const def = motifGroup('moon');
const PI = Math.PI;

/** 구름 한 줄기(달 앞을 지난다) */
function cloudBand(k: MotifKit, x: number, y: number, s: number, fill: string): Part[] {
  return [k.part(k.box(x, y, 34 * s, 7 * s, 0, 3.5 * s), fill, 0), k.part(k.disc(x - 7 * s, y - 3 * s, 5.5 * s, 1), fill, 0), k.part(k.disc(x + 4 * s, y - 4 * s, 7 * s, 2), fill, 0)];
}

def('crescent', '구름에 걸린 초승달', ['구름 한 줄', '별 하나', '그믐달'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  if (v === 2) {
    k.put(g, [k.part(k.crescent(-2, -2, 24, 0.22, 0.45), c, 0.8)]);
    k.put(g, [...cloudBand(k, -4, 17, 0.9, P.paperLit), ...cloudBand(k, 9, -15, 0.6, P.paperLit)], k.w * 0.85);
    return;
  }
  k.put(g, [k.part(k.crescent(1, -1, 24.5, 0.5, PI + 0.5), c, 1)]);
  if (v === 0) k.put(g, cloudBand(k, -6, 16, 0.92, P.paperLit), k.w * 0.85);
  else k.put(g, [k.part(k.spark(-9, -8, 9.5, 0.2, 0.26), P.gardeniaLit, 0)], k.w * 0.85);
});

def('fullmoon', '무언가 비치는 둥근 보름달', ['방아 찧는 토끼', '구름 낀 달', '산 위의 달'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  const sil = k.mix(c, P.indigoLit, 0.55);
  if (v === 2) {
    const moon = k.disc(1, -5, 20, 2, 0.01);
    k.put(g, [k.part(moon, c, 1)]);
    k.put(g, [k.part(k.blob([-27, 25, -24, 13, -12, 3, 0, 9, 10, 4, 24, 14, 27, 25], 0.4), k.mix(P.indigo, P.indigoLit, 0.45), -1.1, k.mix(P.indigoLit, P.ice, 0.3))]);
    return;
  }
  const moon = k.disc(0, 0, 24, 2, 0.01);
  k.put(g, [k.part(moon, c, 1)]);
  if (v === 0) {
    k.clipped(g, moon, () => {
      // 절구와 공이, 귀 긴 토끼
      k.flat(g, k.trap(8, 12, 13, 8.5, 9), sil);
      k.flat(g, k.bar(4.5, -9, 8, 6, 1.7), sil);
      k.flat(g, k.oval(-7, 8, 6.4, 8.4, 0.15), sil);
      k.flat(g, k.disc(-5.5, -4, 4.9), sil);
      k.flat(g, k.oval(-9, -13, 2, 6, -0.25), sil);
      k.flat(g, k.oval(-4, -13.5, 2, 6, 0.15), sil);
      k.flat(g, k.bar(-3, 1, 5, -3, 1.6), sil);
    });
  } else {
    k.clipped(g, moon, () => {
      k.flat(g, k.disc(-9, -9, 4, 1), sil);
      k.flat(g, k.disc(7, -13, 2.6, 2), sil);
      k.flat(g, k.disc(-13, 4, 2.4, 3), sil);
    });
    k.put(g, [...cloudBand(k, -7, 9, 1, P.paperLit), ...cloudBand(k, 13, 17, 0.6, P.paperLit)], k.w * 0.85);
  }
});

/** 물결 한 겹: 왼쪽에서 오른쪽으로 n 마루. 아래는 둥글게 닫는다 */
function sea(y: number, amp: number, n: number, shift = 0): Path2D {
  const p = new Path2D();
  const L = 52 / n;
  p.moveTo(-25, 13);
  p.lineTo(-25, y);
  for (let i = 0; i < n; i++) {
    const x0 = -26 + i * L + shift;
    p.quadraticCurveTo(x0 + L * 0.3, y - amp * 1.7, x0 + L * 0.68, y - amp * 0.3);
    p.quadraticCurveTo(x0 + L * 0.9, y + amp * 0.6, Math.min(25, x0 + L), y);
  }
  p.lineTo(25, 13);
  p.quadraticCurveTo(24, 25, 9, 26);
  p.lineTo(-9, 26);
  p.quadraticCurveTo(-24, 25, -25, 13);
  p.closePath();
  return p;
}

def('tide', '달이 끌어 올리는 물때', ['밀물', '썰물', '큰 물결'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  const deep = P.indigoLit;
  const foam = P.paperLit;
  if (v === 1) {
    // 잔잔한 물에 달이 부서져 비친다
    k.put(g, [k.part(k.disc(0, -13, 11.5, 2, 0.01), c, 0.8)]);
    k.put(g, [k.part(sea(4, 1.6, 4), deep, 0.8)]);
    k.put(g, [k.part(k.box(0, 9, 17, 3, 0, 1.5), c, 0), k.part(k.box(-1, 14.5, 11, 2.8, 0, 1.4), c, 0), k.part(k.box(1, 20, 6, 2.6, 0, 1.3), c, 0)], k.w * 0.6);
    return;
  }
  k.put(g, [k.part(k.disc(13, -15, v === 0 ? 9.5 : 8, 2, 0.01), c, 0.7)]);
  if (v === 0) {
    k.put(g, [k.part(sea(1, 5, 3, 3), deep, 0)]);
    k.put(g, [k.part(sea(11, 4.4, 4, -3), k.lighten(deep, 0.22), 0.8)]);
    k.hair(g, [-22, 3, -15, -2.5, -9, 2], 1.8, 0.8, { color: foam });
    k.hair(g, [-4, 3, 3, -2.5, 9, 2], 1.8, 0.8, { color: foam });
    k.hair(g, [-18, 14, -12, 9.5, -7, 13], 1.6, 0.7, { color: foam });
    k.hair(g, [7, 14, 13, 9.5, 18, 13], 1.6, 0.7, { color: foam });
  } else {
    // 갈퀴 같은 물마루가 넘어온다
    const wave = k.blob([-25, 22, -24, 4, -16, -13, -2, -20, 10, -13, 12, -3, 5, -5, 3, -10, -4, -11, -8, -2, -2, 9, 12, 14, 25, 12, 25, 22, 0, 26], 0.5);
    k.put(g, [k.part(wave, deep, 0.9)]);
    k.put(g, [k.part(k.disc(13, -2, 3.2, 1), foam, 0), k.part(k.disc(8, 1.5, 2.4, 2), foam, 0), k.part(k.disc(15, 4, 2, 3), foam, 0)], k.w * 0.7);
    k.hair(g, [-19, 3, -12, -10, -2, -15], 2.2, 0.9, { color: foam });
    k.hair(g, [-17, 15, -4, 17, 10, 19], 1.8, 0.8, { color: foam });
  }
});

def('mirror', '달을 비추는 둥근 거울', ['손거울', '구리거울', '금 간 거울'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  if (v === 1) {
    k.cord(g, [0, 0, -6, 13, -4, 25], 1.7, P.cinnabar);
    k.cord(g, [0, 0, 6, 13, 5, 24], 1.7, P.cinnabar);
    k.put(g, [k.part(k.disc(0, -3, 22.5, 2, 0.01), P.ochre, 1)]);
    k.put(g, [k.part(k.annulus(0, -3, 16.5, 12.5), c, 0), k.part(k.disc(0, -3, 5.2, 3), P.gardenia, 0.4)], k.w * 0.7);
    if (k.fine) for (let i = 0; i < 8; i++) k.dot(g, Math.cos((i / 8) * PI * 2) * 19.3, -3 + Math.sin((i / 8) * PI * 2) * 19.3, 1.3, P.henBrown);
    return;
  }
  k.put(g, [k.part(k.bar(0, 9, 0, 24, 3), P.ochre, 0.5), k.part(k.disc(0, -7, 19.5, 2, 0.01), P.ochre, 0.8)]);
  const glass = k.disc(0, -7, 15.2, 3, 0.01);
  k.put(g, [k.part(glass, c, 0.9)], k.w * 0.75);
  k.put(g, [k.part(k.box(0, 14, 8.4, 3.4, 0, 1.2), P.cinnabar, 0)], k.w * 0.8);
  if (v === 0) {
    k.clipped(g, glass, () => k.flat(g, k.crescent(3, -5, 7.5, 0.5, PI + 0.5), k.mix(c, P.indigoLit, 0.5)));
    k.hair(g, [-10, -10, -6, -16], 2.4, 1, { color: P.white });
  } else {
    k.stroke(g, [-4, -22, 0, -11, -6, -6, 1, 1, -2, 8], 1.9, 1.3, { smooth: false, profile: 'even' });
    k.stroke(g, [0, -11, 9, -13, 14, -9], 1.6, 0.8, { smooth: false });
    k.stroke(g, [-6, -6, -13, -4], 1.5, 0.7, { smooth: false });
    k.put(g, [k.part(k.poly([14, 14, 22, 11, 20, 20]), c, 0)], k.w * 0.8);
  }
});

/** 송편 하나. 원점 = 가운데 */
function songpyeon(k: MotifKit, x: number, y: number, s: number, rot: number, fill: string): Part {
  return k.part(k.blob(k.place([-15, 5, -10, -6, 0, -10, 10, -6, 15, 5, 0, 9], x, y, rot, s), 0.55), fill, 0.8);
}

def('ricecake', '솔잎 위에 놓은 송편', ['솔잎 위 하나', '세 빛깔', '한 접시'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  const needles = (): void => {
    const parts: Part[] = [];
    for (let i = 0; i < 7; i++) parts.push(k.part(k.ribbon([-22 + i * 7, 20, -18 + i * 7.5, 11 + (i % 2) * 3], 2.6, 0.8), P.jade, 0));
    k.put(g, parts, k.w * 0.7);
  };
  if (v === 0) {
    needles();
    k.put(g, [songpyeon(k, 0, 1, 1.5, -0.08, c)]);
    k.hair(g, [-9, -9, -8, -4], 1.5, 0.7);
    k.hair(g, [-1, -12, -1, -7], 1.5, 0.7);
    k.hair(g, [8, -9.5, 7, -5], 1.5, 0.7);
  } else if (v === 1) {
    needles();
    k.put(g, [songpyeon(k, -11, 7, 0.9, -0.2, k.mix(c, P.venom, 0.45)), songpyeon(k, 11, 7, 0.9, 0.2, k.mix(c, P.gardenia, 0.4)), songpyeon(k, 0, -8, 0.95, 0, c)]);
  } else {
    k.put(g, [k.part(k.trap(0, 21, 14, 20, 5), P.ash, 0), k.part(k.oval(0, 15, 25, 5.5), P.paperLit, 0.6)]);
    k.put(g, [songpyeon(k, -12, 8, 0.72, -0.15, c), songpyeon(k, 12, 8, 0.72, 0.15, c), songpyeon(k, 0, 6, 0.78, 0, k.mix(c, P.venom, 0.45)), songpyeon(k, -6, -4, 0.72, -0.1, c), songpyeon(k, 7, -4, 0.72, 0.12, k.mix(c, P.gardenia, 0.4)), songpyeon(k, 0, -14, 0.72, 0, c)]);
  }
});

/** 토끼. 왼쪽을 보고 앉았다. 원점 = 몸 가운데 */
function rabbit(g: IconG, k: MotifKit, c: string): void {
  const inner = k.mix(c, k.P.glaze, 0.35);
  k.put(g, [
    k.part(k.disc(15, 11, 4.6, 1), c, 0),
    k.part(k.feather(-6, -9, 19, 7.5, -1.25, 0.1), c, 0),
    k.part(k.feather(-9, -10, 20, 7.5, -1.6, -0.05), c, 0.4),
    k.part(k.egg(3, 8, 27, 21, 0.5, -1.2), c, 1),
    k.part(k.disc(-9, -4, 9, 3), c, 0.7),
    k.part(k.oval(-6, 17, 6.5, 3.2), c, 0),
  ]);
  k.hair(g, [-9.5, -13, -10, -22], 2, 0.8, { color: inner });
  k.dot(g, -11.5, -5, 1.7);
  k.dot(g, -17.6, -2.4, 1.1, inner);
}

def('rabbit', '귀 세운 흰 달토끼', ['앉았다', '방아 찧는다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  if (v === 0) {
    k.at(g, 1, 3, 0, 1.08, (q) => rabbit(g, q, c));
  } else {
    k.put(g, [k.part(k.trap(-17, 15, 15, 10, 13), P.ochre, 0.7)]);
    k.at(g, 7, 5, 0, 0.9, (q) => rabbit(g, q, c));
    k.put(g, [k.part(k.bar(-19, 3, -11, -21, 1.9), P.henBrown, 0), k.part(k.box(-19.5, 4.5, 7, 6, -0.35, 1.5), P.henBrown, 0)]);
  }
});

def('moonjar', '희고 둥근 달항아리', ['빈 항아리', '매화 한 가지', '금으로 때운'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  if (v === 1) {
    k.put(g, [k.part(k.ribbon([1, -10, 5, -19, 0, -27], 2.6, 1.4, { profile: 'even' }), P.henBrown, 0), k.part(k.ribbon([4, -17, 13, -22, 17, -27], 2.2, 1.2, { profile: 'even' }), P.henBrown, 0)], k.w * 0.8);
    k.put(g, [k.part(k.disc(0, -27, 3.4, 1), P.paperLit, 0), k.part(k.disc(17, -27, 3, 2), P.paperLit, 0), k.part(k.disc(10, -19, 2.6, 3), P.paperLit, 0)], k.w * 0.7);
  }
  const y = v === 1 ? 6 : 1;
  const s = v === 1 ? 0.86 : 1;
  const jar = k.blob(k.place([-9, -22, 9, -22, 20, -12, 23.5, 1, 19, 14, 9, 23, -9, 23, -19, 14, -23.5, 1, -20, -12], 0, y, 0, s), 0.6);
  k.put(g, [k.part(k.box(0, y - 22.5 * s, 20 * s, 4.4 * s, 0, 1.5), c, 0), k.part(jar, c, 1.2)]);
  k.hair(g, [-14 * s, y - 8 * s, -17 * s, y + 2 * s, -14 * s, y + 11 * s], 2.6, 0.9, { color: P.white });
  if (v === 2) {
    k.stroke(g, [-3, -21, 2, -8, -5, 1, 3, 10, 0, 23], 2.4, 1.8, { color: P.gardenia, smooth: false, profile: 'even' });
    k.stroke(g, [2, -8, 13, -4, 21, -6], 2, 1.2, { color: P.gardenia, smooth: false });
    k.stroke(g, [-5, 1, -16, 5], 2, 1.2, { color: P.gardenia, smooth: false });
    glints(g, k, [18, -19, 3.6], P.gardeniaLit);
  }
});
