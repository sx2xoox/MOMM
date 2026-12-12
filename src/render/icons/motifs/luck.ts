/** 복의 기운. 치자색. */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { coinAt, glints, perchBird, persimmonAt } from '../parts';
import { motifGroup } from '../registry';

const def = motifGroup('luck');
const PI = Math.PI;
const TAU = PI * 2;

def('coin', '네모 구멍 뚫린 엽전', ['한 닢', '두 닢', '세 닢'], (g, v, tint, k) => {
  const c = tint ?? k.P.gardenia;
  if (v === 0) coinAt(g, k, 0, 0, 24, c, 0.15);
  else if (v === 1) {
    coinAt(g, k, 8, -6, 17, c, 0.3);
    coinAt(g, k, -8, 7, 17, c, -0.1);
  } else {
    coinAt(g, k, 0, -11, 14, c, 0.2);
    coinAt(g, k, 12, 9, 14, c, 0.5);
    coinAt(g, k, -12, 9, 14, c, -0.2);
  }
});

def('magpie', '가지에 앉은 까치', ['앉았다', '운다', '까치밥'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.indigoLit;
  k.put(g, [k.part(k.bar(-25, 20, 25, 17, 2.4), P.henBrown, 0), k.part(k.bar(-12, 19, -21, 11, 1.4), P.henBrown, 0)]);
  if (v === 2) k.put(g, [k.part(k.disc(-21, 6, 6, 2), P.persimmon, 0.5)], k.w * 0.9);
  k.at(g, v === 1 ? -3 : 0, v === 1 ? 1 : 0, v === 1 ? -0.14 : 0, v === 1 ? 1 : 1.1, (q) => perchBird(g, q, { body: q.mix(P.indigo, P.ink, 0.12), rim: c, belly: P.white, tail: 27, open: v === 1, wing: P.white }));
  if (v === 1) k.put(g, [k.part(k.ribbon([-23, -23, -26, -17], 2.6, 1.2), c, 0), k.part(k.ribbon([-17, -27, -18, -22], 2.6, 1.2), c, 0)], k.w * 0.7);
});

/** 복주머니. 원점 = 가운데 */
function pouch(g: IconG, k: MotifKit, c: string, open: boolean): void {
  const P = k.P;
  if (open) {
    coinAt(g, k, -5, -17, 7, P.gardenia, 0.3);
    coinAt(g, k, 6, -19, 7, P.gardenia, -0.2);
  }
  const ruffle = k.blob(open ? [-12, -8, -17, -17, -8, -14, 0, -17, 8, -14, 17, -17, 12, -8] : [-10, -8, -15, -20, -6, -15, 0, -21, 6, -15, 15, -20, 10, -8], 0.4);
  const body = k.blob([-9, -9, 0, -7, 9, -9, 18, -3, 21, 9, 13, 22, -13, 22, -21, 9, -18, -3], 0.55);
  k.put(g, [k.part(ruffle, P.cinnabar, 0.5), k.part(body, c, 1.1)]);
  // 조임끈과 술
  k.cord(g, [5, -8, 14, -2, 13, 8], 1.6, P.cinnabar);
  k.cord(g, [-5, -8, -14, -2, -15, 7], 1.6, P.cinnabar);
  k.put(g, [k.part(k.box(0, -8.6, 21, 4.4, 0, 2), P.cinnabar, 0), k.part(k.disc(13, 10, 2.8), P.jade, 0), k.part(k.disc(-15, 9, 2.8), P.jade, 0)], k.w * 0.85);
  // 수놓은 꽃
  if (k.fine) {
    for (let i = 0; i < 5; i++) k.dot(g, Math.cos((i / 5) * TAU - PI / 2) * 4.6, 8 + Math.sin((i / 5) * TAU - PI / 2) * 4.6, 2.5, P.cinnabar);
    k.dot(g, 0, 8, 1.9, P.paperLit);
  }
}

def('pouch', '끈을 여민 수놓은 복주머니', ['여몄다', '엽전이 비친다', '두 개'], (g, v, tint, k) => {
  const c = tint ?? k.P.gardenia;
  if (v === 2) {
    k.at(g, -10, 6, -0.12, 0.76, (q) => pouch(g, q, k.P.jade, false));
    k.at(g, 11, -1, 0.14, 0.8, (q) => pouch(g, q, c, false));
  } else k.at(g, 0, v === 1 ? 3 : 1, 0, v === 1 ? 1 : 1.08, (q) => pouch(g, q, c, v === 1));
});

def('persimmon', '꼭지 달린 잘 익은 홍시', ['한 알', '가지에 둘', '한 입 베어 문'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.persimmon;
  if (v === 0) persimmonAt(g, k, 0, 3, 1.22, c);
  else if (v === 1) {
    k.put(g, [k.part(k.ribbon([-24, -23, -6, -24, 14, -20, 25, -24], 3.4, 2, { profile: 'even' }), P.henBrown, 0), k.part(k.feather(4, -22, 17, 10, 0.5, 0.2), k.darken(P.venom, 0.3), 0.4)]);
    persimmonAt(g, k, -10, 1, 0.82, c);
    persimmonAt(g, k, 11, 9, 0.74, c);
  } else persimmonAt(g, k, -1, 3, 1.22, c, true);
});

/** 윷가락 하나. flat = 배(평평한 쪽)가 보인다 */
function yutStick(g: IconG, k: MotifKit, x: number, y: number, rot: number, flat: boolean, c: string): void {
  const P = k.P;
  k.at(g, x, y, rot, 1, (q) => {
    q.put(g, [q.part(q.box(0, 0, 10.5, 44, 0, 4.5), c, flat ? 0 : 0.9)]);
    if (flat) {
      q.flat(g, q.box(0.4, 0, 7.4, 41.5, 0, 3), P.paperLit);
      for (const yy of [-12, 0, 12]) {
        q.stroke(g, [-2.8, yy - 3.2, 2.8, yy + 3.2], 1.8, 1.4, { profile: 'even', smooth: false });
        q.stroke(g, [2.8, yy - 3.2, -2.8, yy + 3.2], 1.8, 1.4, { profile: 'even', smooth: false });
      }
    } else q.hair(g, [-1.5, -17, -2.2, 0, -1.2, 16], 1.5, 0.8, { color: q.lighten(c, 0.45) });
  });
}

def('yut', '등과 배가 섞인 윷가락 넷', ['도', '개', '걸', '윷', '모'], (g, v, tint, k) => {
  const c = tint ?? k.P.henBrown;
  const flats = [1, 2, 3, 4, 0][v] ?? 1;
  const lay: number[][] = [
    [-18, 1, -0.22],
    [-6, -2, 0.06],
    [6, 2, -0.1],
    [18, -1, 0.26],
  ];
  // 배가 보이는 가락이 왼쪽부터 놓이지 않게 섞는다
  const order = [2, 0, 3, 1];
  lay.forEach(([x, y, rot], i) => yutStick(g, k, x!, y!, rot!, order.indexOf(i) < flats, c));
});

/** 매듭 한 송이: 네 고리와 가운데 마름모. 원점 = 가운데 */
function knot(g: IconG, k: MotifKit, c: string, r: number): void {
  const parts: Part[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + PI / 4;
    parts.push(k.part(k.annulus(Math.cos(a) * r, Math.sin(a) * r, r * 0.78, r * 0.3), c, 0.5));
  }
  parts.push(k.part(k.box(0, 0, r * 1.25, r * 1.25, PI / 4, 1.5), c, 0));
  k.put(g, parts);
  if (k.fine) {
    g.strokeStyle = k.P.ink;
    g.lineWidth = k.w * 0.45;
    g.stroke(k.box(0, 0, r * 0.62, r * 0.62, PI / 4));
  }
}

def('knot', '술을 단 금빛 매듭', ['술 달린 매듭', '겹매듭', '옥고리 노리개'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.gardenia;
  const tassel = (y: number, len: number): void => {
    k.put(g, [k.part(k.trap(0, y + len / 2, 7, 12, len), P.cinnabar, 0.7), k.part(k.disc(0, y - 1, 3.6), c, 0)]);
    k.hair(g, [-2, y + 3, -3, y + len - 1], 1.2, 0.8);
    k.hair(g, [2, y + 3, 3, y + len - 1], 1.2, 0.8);
  };
  if (v === 0) {
    k.cord(g, [0, -27, 0, -16], 2, c, false);
    tassel(12, 14);
    k.at(g, 0, -5, 0, 1, (q) => knot(g, q, c, 11.5));
  } else if (v === 1) {
    k.cord(g, [0, -27, 0, -20], 2, c, false);
    tassel(15, 11);
    k.at(g, 0, -13, 0, 1, (q) => knot(g, q, c, 6.6));
    k.at(g, 0, 3, 0, 1, (q) => knot(g, q, c, 6.6));
  } else {
    tassel(15, 11);
    k.at(g, 0, 3, 0, 1, (q) => knot(g, q, c, 6.6));
    k.put(g, [k.part(k.annulus(0, -15, 10, 5), P.jade, 0.8)]);
  }
});

/** 복숭아 한 알. 원점 = 가운데 */
function peach(g: IconG, k: MotifKit, x: number, y: number, s: number, c: string): void {
  const P = k.P;
  k.at(g, x, y, 0, s, (q) => {
    q.put(g, [q.part(q.feather(3, 16, 17, 10, 0.3, 0.2), q.darken(P.venom, 0.3), 0.4), q.part(q.feather(-3, 16, 15, 9, 2.7, -0.2), q.darken(P.venom, 0.3), 0.4)]);
    const body = q.blob([1, -21, 11, -15, 18, -3, 15, 11, 0, 18, -15, 11, -18, -3, -11, -14], 0.6);
    q.put(g, [q.part(body, c, 1.1)]);
    // 끝이 붉게 익었다
    q.clipped(g, body, () => q.flat(g, q.blob([-14, -24, 14, -24, 12, -12, 5, -8, 0, -12, -6, -7, -13, -11], 0.5), q.mix(c, P.vermilion, 0.6)));
    q.hair(g, [1, -20, -3, -8, -1, 6, 1, 16], 1.8, 0.8);
  });
}

def('peach', '잎 달린 복숭아', ['한 알', '두 알', '꽃 핀 가지'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? k.mix(P.gardeniaLit, P.persimmon, 0.25);
  if (v === 0) peach(g, k, 0, 1, 1.22, c);
  else if (v === 1) {
    peach(g, k, -10, 3, 0.86, c);
    peach(g, k, 11, -2, 0.8, c);
  } else {
    k.put(g, [k.part(k.ribbon([-26, 22, -12, 10, 2, 5, 20, -16], 4, 2, { profile: 'even' }), P.henBrown, 0)]);
    peach(g, k, -5, 6, 0.8, c);
    const petals: Part[] = [];
    for (let i = 0; i < 5; i++) petals.push(k.part(k.disc(17 + Math.cos((i / 5) * TAU) * 5, -17 + Math.sin((i / 5) * TAU) * 5, 4, i), k.mix(P.paperLit, P.vermilion, 0.3), 0));
    k.put(g, petals, k.w * 0.8);
    k.dot(g, 17, -17, 2.2, P.gardenia);
    glints(g, k, [-20, -14, 3.2], P.gardeniaLit);
  }
});
