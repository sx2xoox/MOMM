/** 바람의 기운. 옥색. */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { swirl } from '../parts';
import { motifGroup } from '../registry';

const def = motifGroup('wind');
const PI = Math.PI;
const TAU = PI * 2;

def('fan', '자루 달린 둥글부채', ['둥근 부채', '파초 부채', '깃 부채'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.jade;
  if (v === 0) {
    k.put(g, [k.part(k.bar(0, 6, 0, 25, 2.6), P.ochre, 0.5)]);
    const face = k.disc(0, -6, 20, 2, 0.015);
    k.put(g, [k.part(face, c, 1)]);
    k.clipped(g, face, () => {
      for (let i = -3; i <= 3; i++) k.hair(g, [0, 13, i * 7.5, -27], 1.2, 0.9, { profile: 'even', smooth: false });
    });
    k.put(g, [k.part(k.blob([-6, 14, 0, 3, 6, 14, 0, 16], 0.5), P.henBrown, 0)], k.w * 0.8);
  } else if (v === 1) {
    k.put(g, [k.part(k.bar(0, 12, 0, 26, 2.4), P.ochre, 0.5)]);
    const leaf = k.blob([0, 16, -15, 10, -21, -6, -12, -22, 0, -27, 12, -22, 21, -6, 15, 10], 0.55);
    k.put(g, [k.part(leaf, c, 1.1)]);
    k.hair(g, [0, 15, 0, -24], 2, 1.2);
    for (const s of [-1, 1]) {
      k.hair(g, [0, 8, 14 * s, 2], 1.5, 0.6);
      k.hair(g, [0, -1, 17 * s, -10], 1.5, 0.6);
      k.hair(g, [0, -10, 12 * s, -19], 1.5, 0.6);
    }
  } else {
    const parts: Part[] = [];
    for (let i = -2; i <= 2; i++) parts.push(k.part(k.feather(0, 12, 38 - Math.abs(i) * 3, 12, -PI / 2 + i * 0.42, 0), i % 2 ? c : P.paperLit, 0.4));
    k.put(g, parts);
    k.put(g, [k.part(k.bar(0, 12, 0, 25, 2.6), P.ochre, 0.5), k.part(k.disc(0, 11, 5, 2), P.henBrown, 0)]);
  }
});

/** 방패연. 가운데 구멍은 정말 뚫려 있다. 원점 = 연 가운데 */
function shieldKite(g: IconG, k: MotifKit, c: string): void {
  const P = k.P;
  k.cord(g, [-10, 18, 0, 27, 10, 18], 1.2, P.paperAged, false);
  const p = new Path2D();
  p.moveTo(-15, -19);
  p.quadraticCurveTo(0, -21.5, 15, -19);
  p.lineTo(14, 19);
  p.quadraticCurveTo(0, 17, -14, 19);
  p.closePath();
  p.moveTo(6, 1);
  p.arc(0, 1, 6, 0, TAU, true);
  p.closePath();
  k.put(g, [k.part(p, P.paperLit, 0.9)]);
  k.clipped(g, p, () => {
    k.flat(g, k.box(0, -15, 34, 9), c);
    k.flat(g, k.box(-10.5, 14, 7, 12), P.indigoLit);
    k.flat(g, k.box(10.5, 14, 7, 12), P.indigoLit);
  });
  if (k.fine) {
    g.strokeStyle = P.ink;
    g.lineWidth = k.w * 0.5;
    g.stroke(p);
  }
}

/** 가오리연. 원점 = 연 가운데 */
function rayKite(g: IconG, k: MotifKit, c: string): void {
  const P = k.P;
  k.put(g, [k.part(k.ribbon([0, 14, -5, 22, 3, 30, -3, 38], 4, 1.4, { wobble: 0.3, profile: 'even' }), P.paperLit, 0)], k.w * 0.8);
  k.put(g, [k.part(k.poly([0, -19, 15, -2, 0, 17, -15, -2]), c, 1)]);
  k.hair(g, [0, -18, 0, 16], 1.3, 1, { profile: 'even', smooth: false });
  k.hair(g, [-14, -2, 0, -6, 14, -2], 1.3, 1, { profile: 'swell' });
}

def('kite', '실에 매어 띄운 종이 연', ['방패연', '가오리연', '두 장'], (g, v, tint, k) => {
  const c = tint ?? k.P.jade;
  if (v === 0) k.at(g, 0, -2, -0.14, 1.18, (q) => shieldKite(g, q, c));
  else if (v === 1) k.at(g, 2, -7, 0.3, 1.2, (q) => rayKite(g, q, c));
  else {
    k.at(g, -9, 4, -0.2, 0.8, (q) => shieldKite(g, q, c));
    k.at(g, 13, -11, 0.35, 0.68, (q) => rayKite(g, q, c));
  }
});

/** 바람개비. 원점 = 축 */
function pinwheel(g: IconG, k: MotifKit, c: string, r: number, rot: number): void {
  const P = k.P;
  const pale = k.lighten(c, 0.6);
  const vanes: Part[] = [];
  for (let i = 0; i < 4; i++) {
    const a = rot + (i / 4) * TAU;
    vanes.push(k.part(k.poly([0, 0, Math.cos(a) * r, Math.sin(a) * r, Math.cos(a + 1.05) * r * 0.74, Math.sin(a + 1.05) * r * 0.74]), c, 0.5));
    vanes.push(k.part(k.poly([0, 0, Math.cos(a + 1.05) * r * 0.74, Math.sin(a + 1.05) * r * 0.74, Math.cos(a + PI / 2) * r * 0.4, Math.sin(a + PI / 2) * r * 0.4]), pale, 0));
  }
  k.put(g, vanes);
  k.put(g, [k.part(k.disc(0, 0, r * 0.14), P.gardenia, 0)], k.w * 0.8);
}

def('pinwheel', '막대 끝에서 도는 바람개비', ['하나', '돈다', '둘'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.jade;
  if (v === 2) {
    k.put(g, [k.part(k.bar(-8, -4, -3, 26, 1.8), P.ochre, 0), k.part(k.bar(13, 8, 11, 26, 1.6), P.ochre, 0)]);
    k.at(g, -9, -7, 0, 1, (q) => pinwheel(g, q, c, 16, 0.3));
    k.at(g, 13, 7, 0, 1, (q) => pinwheel(g, q, c, 11, 0.9));
    return;
  }
  k.put(g, [k.part(k.bar(1, -4, 7, 26, 2.2), P.ochre, 0.4)]);
  if (v === 1) {
    const arc = k.lighten(c, 0.5);
    k.put(g, [k.part(k.sector(0, -5, 23.5, 26, -2.3, -1.2), arc, 0), k.part(k.sector(0, -5, 23.5, 26, 0.9, 2), arc, 0)], k.w * 0.7);
  }
  k.at(g, 0, -5, 0, 1, (q) => pinwheel(g, q, c, v === 1 ? 20 : 22, v === 1 ? 0.55 : 0.2));
});

/** 갈대 한 줄기. 원점 = 뿌리. bend = 오른쪽으로 눕는 정도 */
function reed(k: MotifKit, x: number, h: number, bend: number, c: string): Part[] {
  const P = k.P;
  const tx = x + bend;
  const ty = 24 - h;
  const dir = Math.atan2(-h * 0.25, bend * 0.9 + 4);
  return [
    k.part(k.ribbon([x, 25, x + bend * 0.2, 24 - h * 0.5, tx, ty], 4.4, 2.8, { profile: 'even', wobble: 0.2 }), c, 0),
    k.part(k.feather(tx - 1, ty + 1, h * 0.5, h * 0.24, dir, 0.25), P.henCream, 0.5),
  ];
}

def('reed', '바람에 눕는 갈대 줄기', ['세 줄기', '큰 이삭', '씨가 날린다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.jade;
  if (v === 1) {
    k.put(g, [k.part(k.feather(-6, 22, 30, 10, -0.6, -0.3), c, 0.4), k.part(k.feather(-8, 24, 24, 10, -2.3, 0.3), c, 0.4)]);
    k.put(g, [k.part(k.ribbon([-7, 25, -9, 2, -3, -10], 5, 3.2, { profile: 'even' }), c, 0), k.part(k.feather(-5, -7, 33, 18, -0.62, 0.3), P.henCream, 0.9)]);
    k.hair(g, [-3, -8, 9, -17, 17, -19], 1.5, 0.7);
    return;
  }
  // 이삭 끝이 칸 밖으로 나가지 않게 조금 줄여 내린다
  k.at(g, -1, 3, 0, 0.9, (q) => {
    q.put(g, [...reed(q, -17, 35, 9, c), ...reed(q, -6, 47, 12, c), ...reed(q, 7, 31, 9, c)]);
    q.put(g, [q.part(q.feather(-12, 25, 17, 6, -0.5, -0.3), c, 0), q.part(q.feather(2, 25, 15, 6, -0.4, -0.3), c, 0)], q.w * 0.85);
    if (v === 2 && q.fine) for (const [x, y] of [[-17, -17], [-8, -24], [-22, -4], [20, -22]]) q.put(g, [q.part(q.oval(x!, y!, 2.6, 1.5, 0.5), P.henCream, 0)], q.w * 0.6);
  });
});

/** 나뭇잎 한 장. 원점 = 꼭지 */
function leaf(k: MotifKit, x: number, y: number, len: number, a: number, fill: string): Part {
  return k.part(k.feather(x, y, len, len * 0.52, a, 0.2), fill, 0.5);
}

def('leaves', '돌개바람에 도는 나뭇잎', ['셋이 돈다', '다섯이 돈다', '한 장'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.jade;
  const dry = P.ochre;
  if (v === 2) {
    k.put(g, [k.part(k.ribbon([-26, 14, -10, 19, 6, 12, 14, 1, 8, -6, 2, -2], 5, 1.6, { wobble: 0.2, profile: 'even' }), c, 0)]);
    k.put(g, [leaf(k, -15, 6, 33, -0.9, dry)]);
    k.hair(g, [-15, 6, -4, -8, 3, -18], 1.6, 0.7);
    return;
  }
  k.put(g, [k.part(swirl(k, 0, 0, 2, v === 0 ? 17 : 10, 0.4, 1.4, 3, 6.5), c, 0)]);
  const n = v === 0 ? 3 : 5;
  const parts: Part[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU - 1.2;
    const r = v === 0 ? 15 : 17;
    parts.push(leaf(k, Math.cos(a) * r, Math.sin(a) * r, v === 0 ? 23 : 17, a + 1.75, i % 2 ? k.darken(c, 0.2) : dry));
  }
  k.put(g, parts);
});

def('flag', '장대에 매어 나부끼는 깃발', ['세모 깃발', '긴 깃발', '두 폭'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.jade;
  const pole = (x: number, top: number, bot: number): Part[] => [k.part(k.bar(x, top, x, bot, 1.9), P.ochre, 0), k.part(k.disc(x, top - 2, 3.2), P.gardenia, 0)];
  if (v === 0) {
    k.put(g, pole(-17, -22, 26));
    const cloth = k.blob([-15, -22, 4, -21, 26, -9, 12, -5, 6, 1, -15, 6], 0.35);
    k.put(g, [k.part(cloth, c, 1)]);
    k.clipped(g, cloth, () => k.flat(g, k.poly([-15, -12, 26, -11, 26, -6.5, -15, -3.5]), P.paperLit));
  } else if (v === 1) {
    k.put(g, [...pole(-14, -22, 26), k.part(k.bar(-16, -20, 12, -20, 1.6), P.ochre, 0)]);
    const cloth = k.blob([-9, -19, 10, -19, 11, 2, 8, 20, 1, 12, -6, 22, -9, 3], 0.3);
    k.put(g, [k.part(cloth, c, 1)]);
    k.put(g, [k.part(k.disc(0.5, -6, 5.6, 2), P.paperLit, 0)], k.w * 0.7);
    k.dot(g, 0.5, -6, 2.4, P.cinnabar);
  } else {
    for (const s of [-1, 1]) {
      k.at(g, 0, 4, s * 0.5, 1, (q) => {
        q.put(g, pole(0, -24, 22));
        q.put(g, [q.part(q.blob([1.5 * s, -23, 19 * s, -21, 14 * s, -15, 19 * s, -8, 1.5 * s, -8], 0.3), s < 0 ? c : P.paperLit, 0.6)]);
      });
    }
  }
});

def('gust', '끝이 말린 바람 한 줄기', ['크게 말린다', '세 줄기', '회오리'], (g, v, tint, k) => {
  const c = tint ?? k.P.jade;
  const curl = (x: number, y: number, r: number, len: number, w: number): Part =>
    k.part(k.ribbon([x - len, y + r * 0.9, x - len * 0.4, y + r * 1.05, x + r * 0.2, y + r, x + r, y + r * 0.1, x + r * 0.3, y - r * 0.9, x - r * 0.6, y - r * 0.3, x - r * 0.15, y + r * 0.3], w * 0.5, w, { wobble: 0.15, profile: 'swell' }), c, 0);
  if (v === 0) {
    k.put(g, [curl(10, -9, 13, 35, 9.5), curl(4, 16, 7.5, 29, 7)]);
  } else if (v === 1) {
    k.put(g, [curl(13, -17, 7.5, 37, 7), curl(5, 0, 7.5, 30, 7), curl(15, 17, 7.5, 39, 7)]);
  } else {
    k.put(g, [k.part(swirl(k, 0, -1, 2.5, 23, 0.6, 2.1, 3, 8), c, 0)]);
    k.put(g, [k.part(k.ribbon([-18, 23, 0, 26, 18, 23], 2, 3, { profile: 'swell' }), k.lighten(c, 0.5), 0)], k.w * 0.7);
  }
});

/** 제비. 왼쪽 아래로 내리꽂는다. 원점 = 몸 가운데 */
function swallow(g: IconG, k: MotifKit, c: string, seed: boolean): void {
  const P = k.P;
  k.put(g, [
    k.part(k.feather(9, -8, 24, 4.6, -0.55, 0.15), c, 0),
    k.part(k.feather(10, -6, 24, 4.6, -0.2, -0.15), c, 0),
    k.part(k.feather(2, -5, 30, 11, -1.9, -0.35), c, 0.4),
    k.part(k.feather(5, 1, 30, 11, 0.5, 0.35), c, 0.4),
  ]);
  const body = k.oval(0, 0, 14, 7.6, -0.6, 3);
  k.put(g, [k.part(k.poly([-12, 8, -19, 13, -11, 12]), P.ashDark, 0), k.part(body, c, 0.6)]);
  k.clipped(g, body, () => {
    k.flat(g, k.oval(-3, 6, 12, 5, -0.6), P.paperLit);
    k.flat(g, k.disc(-10, 9, 4), P.glaze);
  });
  k.dot(g, -8.6, 3.4, 1.4, P.paperLit);
  if (seed) k.put(g, [k.part(k.oval(-20.5, 15, 3.4, 2.2, 0.6), P.gardenia, 0)], k.w * 0.7);
}

def('swallow', '꼬리 갈라진 제비', ['내리꽂는다', '두 마리', '박씨를 물고'], (g, v, tint, k) => {
  const c = tint ?? k.mix(k.P.indigoLit, k.P.ice, 0.25);
  if (v === 1) {
    k.at(g, -7, 11, 0.1, 0.62, (q) => swallow(g, q, c, false));
    k.at(g, 5, -6, -0.25, 0.52, (q) => swallow(g, q, c, false));
  } else {
    k.at(g, -5, 5, 0, 0.82, (q) => swallow(g, q, c, v === 2));
  }
});
