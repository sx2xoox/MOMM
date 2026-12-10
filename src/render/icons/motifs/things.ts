/** 몸과 살림: 능력치와 굴의 살림에 쓰는 도안. */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { coinAt, fireParts, glints, persimmonAt } from '../parts';
import { aliasMotif, motifGroup } from '../registry';

const def = motifGroup('things');
const PI = Math.PI;
const TAU = PI * 2;

/** 짚신 한 짝. 원점 = 가운데, 코가 위 */
function sandal(g: IconG, k: MotifKit, c: string): void {
  const sole = k.blob([0, -25, 9, -17, 10, -2, 7.5, 14, 0, 24, -7.5, 14, -10, -2, -9, -17], 0.55);
  const straw = k.lighten(c, 0.42);
  k.put(g, [k.part(sole, c, 1)]);
  k.clipped(g, sole, () => {
    for (const y of [-18, -12, -6, 0, 6, 12, 18]) k.hair(g, [-11, y + 0.8, 0, y - 0.6, 11, y + 0.8], 1, 1, { profile: 'even' });
  });
  // 앞총과 뒤축 끈
  k.put(
    g,
    [
      k.part(k.ribbon([-9.5, -3, -4.5, -13, 0, -21], 2.8, 2.8, { profile: 'even' }), straw, 0),
      k.part(k.ribbon([9.5, -3, 4.5, -13, 0, -21], 2.8, 2.8, { profile: 'even' }), straw, 0),
      k.part(k.ribbon([-9.5, -3, -7, 9, 0, 16, 7, 9, 9.5, -3], 2.8, 2.8, { profile: 'even' }), straw, 0),
    ],
    k.w * 0.75,
  );
}

def('sandal', '짚으로 삼은 짚신', ['한 짝', '한 켤레', '달린다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.ochre;
  if (v === 0) k.at(g, 0, 0, 0.5, 1.12, (q) => sandal(g, q, c));
  else if (v === 1) {
    k.at(g, -10, 2, -0.12, 0.92, (q) => sandal(g, q, c));
    k.at(g, 11, -2, 0.16, 0.92, (q) => sandal(g, q, c));
  } else {
    k.put(g, [k.part(k.ribbon([-9, 6, -26, 14], 4, 1.4), P.jade, 0), k.part(k.ribbon([-4, 15, -21, 25], 4, 1.4), P.jade, 0), k.part(k.ribbon([-14, -3, -28, 2], 4, 1.4), P.jade, 0)], k.w * 0.75);
    k.at(g, 6, -4, 1.0, 0.98, (q) => sandal(g, q, c));
  }
});

/** 쥔 주먹(정면). 원점 = 가운데 */
function fist(g: IconG, k: MotifKit, c: string): void {
  const P = k.P;
  k.put(g, [k.part(k.box(0, 21, 21, 13, 0, 2), P.indigoLit, 0.5)]);
  const hand = k.blob([-17, -3, -16.5, -14, -11, -18.5, -5.5, -15.5, -1, -20, 4, -16.5, 8.5, -19.5, 13, -15.5, 17, -12, 18, -2, 16, 9, 8, 14, -8, 14, -15, 9], 0.5);
  k.put(g, [k.part(hand, c, 1)]);
  k.put(g, [k.part(k.box(0, 15.5, 25, 5, 0, 1.8), P.jade, 0)], k.w * 0.8);
  for (const x of [-7.5, 0.5, 8.5]) k.stroke(g, [x, -14, x - 0.6, -5], 1.8, 1);
  // 엄지
  k.put(g, [k.part(k.blob([-17, -1.5, -6, -4.5, 7, -3.5, 10, 1.5, 5, 6.5, -8, 5.5, -17, 7], 0.5), k.lighten(c, 0.25), 0.4)], k.w * 0.85);
}

def('fist', '소매 걷고 쥔 주먹', ['쥔 주먹', '내지른다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.paperAged;
  if (v === 0) k.at(g, 0, -1, 0, 1.12, (q) => fist(g, q, c));
  else {
    k.put(g, [k.part(k.ribbon([4, -23, 9, -30], 4, 1.4), P.celadon, 0), k.part(k.ribbon([17, -18, 26, -24], 4.4, 1.4), P.celadon, 0), k.part(k.ribbon([23, -7, 30, -8], 4, 1.4), P.celadon, 0)], k.w * 0.75);
    k.at(g, -4, 5, 0.62, 0.96, (q) => fist(g, q, c));
  }
});

def('eye', '옥빛 눈동자의 눈', ['뜬 눈', '감은 눈', '밤눈'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.jade;
  const almond = new Path2D();
  almond.moveTo(-27, 1);
  almond.quadraticCurveTo(0, -25, 27, 1);
  almond.quadraticCurveTo(0, 23, -27, 1);
  almond.closePath();
  if (v === 1) {
    const lid = new Path2D();
    lid.moveTo(-27, -3);
    lid.quadraticCurveTo(0, 19, 27, -3);
    lid.quadraticCurveTo(0, 8, -27, -3);
    lid.closePath();
    k.put(g, [k.part(lid, P.paperAged, 0)]);
    k.clipped(g, lid, () => k.flat(g, k.ribbon([-23, -0.6, -11, 4.6, 0, 6.6, 11, 4.6, 23, -0.6], 2.6, 2.6, { profile: 'swell' }), c));
    for (const [x, y, dx] of [[-15, 6, -3], [-5, 9.5, -1], [5, 9.5, 1], [15, 6, 3]]) k.stroke(g, [x!, y!, x! + dx!, y! + 8], 2.4, 0.9);
    return;
  }
  const night = v === 2;
  // 밤눈의 흰자는 쪽빛이다. 밤 바탕에서도 눈매가 남는다
  k.put(g, [night ? k.part(almond, P.indigoLit, -0.8, k.mix(P.indigoLit, P.ice, 0.35)) : k.part(almond, P.paperLit, 0.7)]);
  k.clipped(g, almond, () => {
    k.put(g, [k.part(k.disc(0, 0, night ? 12.5 : 10.5, 2), c, 0.5)], k.w * 0.8);
    if (night) k.flat(g, k.ellipse(0, 0, 2.6, 10.5), P.ink);
    else k.dot(g, 0, 0, 5);
    k.dot(g, -3.4, -4, night ? 1.6 : 2, P.white);
  });
  // 윗눈꺼풀
  k.stroke(g, [-27, 1, -13, -8.5, 0, -11.5, 13, -8.5, 27, 1], 2.2, 2.2, { profile: 'swell' });
  if (!night) for (const [x, y, dx] of [[-13, -11, -3], [0, -14, 0], [13, -11, 3]]) k.hair(g, [x!, y!, x! + dx!, y! - 7], 2.2, 0.8);
  else glints(g, k, [20, -17, 3.6, -22, 15, 2.6], c);
});

def('potlid', '꼭지 달린 무쇠 솥뚜껑', ['뚜껑', '막아 낸다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.ashDark;
  const rim = k.lighten(c, 0.28);
  // 가마솥 뚜껑: 낮은 둥근 지붕에 꼭지 하나
  const lid = (q: MotifKit): void => {
    const dome = q.blob([-27, 7, -21, -3, -9, -9.5, 9, -9.5, 21, -3, 27, 7, 18, 14, 0, 17, -18, 14], 0.5);
    q.put(g, [q.part(q.box(0, -12, 6, 7, 0, 1), c, 0), q.part(dome, c, -1.1, rim)]);
    q.put(g, [q.part(q.oval(0, -16.5, 9, 4, 0, 2), rim, 0)]);
    q.hair(g, [-21, 8.5, -10, 12, 0, 13, 10, 12, 21, 8.5], 1.4, 1.4, { profile: 'even', color: q.darken(c, 0.45) });
    q.hair(g, [-9, -4, 0, -5.5, 9, -4], 1.2, 1.2, { profile: 'even', color: q.darken(c, 0.45) });
  };
  if (v === 0) k.at(g, 0, 3, 0, 1.08, lid);
  else {
    k.at(g, 5, 6, -0.5, 0.92, lid);
    // 튕겨 나가는 것들
    k.put(g, [k.part(k.ribbon([-15, -16, -25, -24], 4.4, 1.4), P.vermilion, 0), k.part(k.ribbon([-4, -22, -6, -31], 4.4, 1.4), P.vermilion, 0), k.part(k.ribbon([-22, -6, -31, -8], 4, 1.4), P.vermilion, 0)], k.w * 0.75);
  }
});

def('incense', '향로에 꽂혀 타는 향', ['갓 피웠다', '반쯤 탔다', '다 탔다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  const top = [-13, 0, 8][v] ?? -13;
  // 연기
  const smoke = v === 0 ? [0, top - 3, -3, top - 8, 2, top - 13] : v === 1 ? [0, top - 3, -5, top - 10, 4, top - 18, -2, top - 26] : [0, top - 3, -7, top - 11, 6, top - 20, -5, top - 29, 3, top - 36];
  k.put(g, [k.part(k.ribbon(smoke, 2.4, v === 0 ? 3 : 4.6, { profile: 'even', wobble: 0.2 }), P.moon, 0)], k.w * 0.75);
  k.put(g, [k.part(k.bar(0, 13, 0, top, 1.3), P.henBrown, 0)]);
  k.dot(g, 0, top, 2.1, P.persimmon);
  // 향로
  k.put(g, [k.part(k.bar(-8, 25, -9, 28, 1.6), c, 0), k.part(k.bar(8, 25, 9, 28, 1.6), c, 0), k.part(k.blob([-15, 12, 15, 12, 13, 21, 7, 26, -7, 26, -13, 21], 0.4), c, 0.9)]);
  k.put(g, [k.part(k.oval(0, 12, 15.5, 3.6), P.ash, 0)], k.w * 0.8);
});

/** 엿가락. 원점 = 가운데, 가로로 누웠다 */
function taffy(g: IconG, k: MotifKit, c: string, len: number): void {
  const P = k.P;
  const stick = k.bar(-len / 2, 0, len / 2, 0, 5);
  k.put(g, [k.part(stick, c, 0.6)]);
  k.clipped(g, stick, () => {
    // 꼬아 늘인 결
    for (let x = -len / 2 - 4; x < len / 2 + 6; x += 8.5) k.flat(g, k.poly([x, 6, x + 3.4, 6, x + 9, -6, x + 5.6, -6]), k.lighten(c, 0.5));
  });
  if (k.fine) for (const x of [-len * 0.3, -len * 0.05, len * 0.22]) k.dot(g, x, 2.2, 0.8, P.henBrown);
}

def('taffy', '꼬아 늘인 엿가락', ['한 가락', '두 가락', '낟알이 끌려온다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.gardenia;
  if (v === 0) k.at(g, 0, 0, -0.62, 1.2, (q) => taffy(g, q, c, 46));
  else if (v === 1) {
    k.at(g, 1, 2, 0.5, 1.05, (q) => taffy(g, q, c, 48));
    k.at(g, -1, -1, -0.72, 1.05, (q) => taffy(g, q, c, 48));
  } else {
    k.at(g, 9, -7, -0.62, 1, (q) => taffy(g, q, c, 40));
    for (const [x, y, r] of [[-20, 1, 2.2], [-11, 17, 2.6], [-24, 19, 2.3]]) {
      k.put(g, [k.part(k.ribbon([x! - 2, y! + 3, x! - 6, y! + 8], 2.6, 1), P.jade, 0)], k.w * 0.7);
      k.put(g, [k.part(k.oval(x!, y!, 3.4, 4.8, r!, 2), P.gardeniaLit, 0.4)], k.w * 0.85);
    }
  }
});

/** 열쇠. 원점 = 고리 가운데, 아래(+y)로 뻗는다 */
function key(g: IconG, k: MotifKit, c: string): void {
  const head = new Path2D();
  head.addPath(k.annulus(0, 0, 9.5, 4.2));
  k.put(g, [k.part(k.box(0, 22, 5, 30, 0, 1.6), c, 0.5), k.part(k.box(5, 30, 8, 4.6, 0, 1), c, 0), k.part(k.box(4.5, 23, 7, 4.6, 0, 1), c, 0), k.part(head, c, 0.7)]);
}

def('key', '고리 달린 놋쇠 열쇠', ['한 자루', '꾸러미'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.gardenia;
  if (v === 0) k.at(g, -11, -13, -0.78, 1.18, (q) => key(g, q, c));
  else {
    k.at(g, 0, -15, 0.55, 0.92, (q) => key(g, q, P.ash));
    k.at(g, 0, -15, -0.3, 0.92, (q) => key(g, q, c));
    k.put(g, [k.part(k.annulus(0, -19, 8, 5.4), P.ashDark, 0)], k.w * 0.85);
  }
});

def('lock', '빗장을 지른 무쇠 자물쇠', ['잠겼다', '열렸다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.ash;
  const open = v === 1;
  const dx = open ? 9 : 0;
  const dy = open ? -5 : 0;
  // 고리(ㄷ자 빗장)
  k.put(g, [
    k.part(k.bar(-19 + dx, 2 + dy, -19 + dx, -15 + dy, 2.5), P.ashDark, 0),
    k.part(k.bar(-19 + dx, -15 + dy, 19 + dx, -15 + dy, 2.5), P.ashDark, 0),
    k.part(k.bar(19 + dx, -15 + dy, 19 + dx, (open ? -4 : 2) + dy, 2.5), P.ashDark, 0),
  ]);
  const body = k.box(0, 10, 46, 21, 0, 4);
  k.put(g, [k.part(body, c, 1)]);
  k.clipped(g, body, () => {
    k.flat(g, k.box(-18.5, 10, 6, 24), k.darken(c, 0.3));
    k.flat(g, k.box(18.5, 10, 6, 24), k.darken(c, 0.3));
  });
  // 열쇠 구멍
  k.dot(g, 0, 8, 3.1);
  k.flat(g, k.poly([-1.6, 9, 1.6, 9, 2.6, 16, -2.6, 16]), P.ink);
  if (open) glints(g, k, [-10, -14, 4, -18, -5, 2.6], P.gardeniaLit);
});

def('scroll', '끈으로 묶은 두루마리', ['말았다', '펼쳤다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.paperLit;
  if (v === 0) {
    k.at(g, 0, 0, -0.32, 1, (q) => {
      q.put(g, [q.part(q.bar(-25, 0, 25, 0, 2.6), P.henBrown, 0)]);
      q.put(g, [q.part(q.box(0, 0, 40, 19, 0, 3), c, 1)]);
      q.hair(g, [-17, -6, -4, -6.5, 9, -6], 1.1, 1.1, { profile: 'even' });
      // 묶은 끈
      q.put(g, [q.part(q.ribbon([1, 8, 5, 17, 3, 25], 3.4, 2, { wobble: 0.3 }), P.jade, 0), q.part(q.ribbon([-1, 8, -6, 15, -10, 21], 3.4, 2, { wobble: 0.3 }), P.jade, 0), q.part(q.box(0, 0, 6.5, 21.5, 0, 1.5), P.jade, 0)], q.w * 0.8);
    });
    return;
  }
  k.put(g, [k.part(k.box(0, 1, 34, 40, 0, 1), c, 0.9)]);
  k.put(g, [k.part(k.bar(-20, -20, 20, -20, 3.4), P.paperAged, 0.4), k.part(k.bar(-20, 22, 20, 22, 3.4), P.paperAged, 0.4)]);
  for (const x of [9, 2, -5]) k.hair(g, [x, -11, x + 0.4, x === -5 ? 4 : 13], 2, 1.2);
  k.put(g, [k.part(k.box(-9.5, 11.5, 7.5, 7.5, 0.05, 1), P.cinnabar, 0)], k.w * 0.7);
});

def('brush', '먹을 머금은 붓 한 자루', ['붓 한 자루', '한 획 그었다'], (g, v, tint, k) => {
  const P = k.P;
  // 쪽빛 먹. 검은 먹은 밤 바탕에서 획이 사라진다
  const c = tint ?? P.indigoLit;
  if (v === 1) k.put(g, [k.part(k.ribbon([-26, 14, -12, 23, 6, 22, 22, 15], 7, 2, { profile: 'press', wobble: 0.5 }), c, 0)], k.w * 0.6);
  k.at(g, v === 1 ? 2 : 0, v === 1 ? -4 : 0, -PI / 4, v === 1 ? 0.95 : 1.1, (q) => {
    // 세로로 선 붓: 위가 꼭지, 아래가 붓끝
    const tip = q.blob([-5.4, 6, 5.4, 6, 4.6, 16, 0, 28, -4.6, 16], 0.45);
    q.put(g, [q.part(q.annulus(0, -27.5, 3.6, 1.5), P.jade, 0)], q.w * 0.8);
    q.put(g, [q.part(q.box(0, -10, 6, 30, 0, 2), P.ochre, 0.5), q.part(q.box(0, 5.5, 8.5, 5, 0, 1.2), P.ashDark, 0), q.part(tip, P.paperLit, 0.5)]);
    q.clipped(g, tip, () => q.flat(g, q.blob([-7, 17, 0, 14.5, 7, 17, 5, 30, -5, 30], 0.4), c));
    q.hair(g, [-3, -22, 3, -22], 1, 1, { profile: 'even' });
  });
});

def('seal', '옥돌 도장과 붉은 인주', ['도장', '찍은 자리'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.cinnabar;
  if (v === 1) {
    const mark = k.box(0, 0, 40, 40, 0.05, 3);
    k.put(g, [k.part(mark, c, 0)], k.w * 0.7);
    // 새긴 자리는 종이가 드러난다
    k.clipped(g, mark, () => {
      const cut = (pts: number[], w: number): void => k.flat(g, k.ribbon(pts, w, w, { profile: 'even', smooth: false, wobble: 0.4 }), P.paperLit);
      cut([-12, -12, 12, -12, 12, 12, -12, 12, -12, -3, 3, -3, 3, 4, -4, 4], 3.6);
    });
    return;
  }
  k.at(g, -3, 0, 0.16, 1, (q) => {
    // 네모난 돌 몸통에 둥근 꼭지, 바닥에 인주
    q.put(g, [q.part(q.box(0, 19, 25, 7, 0, 1.5), c, 0)]);
    q.put(g, [q.part(q.annulus(0, -17, 7, 2.6), P.jade, 0), q.part(q.box(0, 3, 24, 25, 0, 2.5), P.jade, 1)]);
    q.hair(g, [-7, -5, -7, 11], 1.8, 0.7, { color: P.celadon });
    q.hair(g, [-12, 13, 12, 13], 1.1, 1.1, { profile: 'even' });
  });
  // 인주가 묻은 자리
  k.put(g, [k.part(k.box(21, 22, 10, 6, 0.2, 1.5), c, 0)], k.w * 0.7);
});

/** 청사초롱. 원점 = 몸통 가운데 */
function lantern(g: IconG, k: MotifKit, c: string, lit: boolean): void {
  const P = k.P;
  const body = k.blob([-10, -15, -15.5, -6, -15.5, 6, -10, 15, 10, 15, 15.5, 6, 15.5, -6, 10, -15], 0.5);
  const top = lit ? c : k.mix(c, P.ashDark, 0.5);
  const bottom = lit ? P.cinnabar : k.mix(P.cinnabar, P.ashDark, 0.6);
  k.put(g, [k.part(k.ribbon([0, 18, 1, 24, -1, 29], 3.4, 1.4, { wobble: 0.3 }), P.jade, 0)], k.w * 0.8);
  k.put(g, [k.part(k.annulus(0, -25, 4.2, 2), P.ashDark, 0), k.part(body, top, 0), k.part(k.box(0, -17.5, 17, 5, 0, 1.6), P.ashDark, 0), k.part(k.box(0, 17.5, 15, 5, 0, 1.6), P.ashDark, 0)]);
  k.clipped(g, body, () => {
    k.flat(g, k.box(0, 10, 40, 14), bottom);
    if (lit) k.flat(g, k.oval(0, 0, 8, 10.5), k.lighten(P.wisp, 0.72));
  });
  k.veil(g, body, 0.8);
  k.hair(g, [-6, -14.5, -9, 0, -6, 14.5], 1, 1, { profile: 'even' });
  k.hair(g, [6, -14.5, 9, 0, 6, 14.5], 1, 1, { profile: 'even' });
}

def('lantern', '붉고 푸른 청사초롱', ['켜졌다', '꺼졌다', '한 쌍'], (g, v, tint, k) => {
  const c = tint ?? k.P.indigoLit;
  if (v === 2) {
    k.at(g, -13, -3, -0.08, 0.72, (q) => lantern(g, q, c, true));
    k.at(g, 13, 5, 0.08, 0.72, (q) => lantern(g, q, c, true));
  } else k.at(g, 0, 0, 0, 1, (q) => lantern(g, q, c, v === 0));
});

/** 범종. 원점 = 몸통 가운데 */
function bell(g: IconG, k: MotifKit, c: string): void {
  const body = k.blob([-12, -17, 12, -17, 16.5, -6, 17.5, 8, 20, 21, -20, 21, -17.5, 8, -16.5, -6], 0.4);
  const dark = k.darken(c, 0.32);
  k.put(g, [k.part(k.annulus(0, -22.5, 5.6, 2.4), dark, 0), k.part(body, c, 0)]);
  k.clipped(g, body, () => {
    k.flat(g, k.box(0, -14.5, 44, 4.4), dark);
    k.flat(g, k.box(0, 18.5, 44, 5), dark);
    // 당좌(치는 자리)
    k.flat(g, k.disc(0, 5, 5.2, 2), k.lighten(c, 0.45));
    if (k.fine) for (const x of [-9, -4.5, 0, 4.5, 9]) k.dot(g, x, -8, 1.1, dark);
  });
  k.veil(g, body);
}

def('bell', '푸른 녹이 슨 범종', ['범종', '친다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? k.mix(P.jade, P.ashDark, 0.5);
  if (v === 0) k.at(g, 0, 3, 0, 1.12, (q) => bell(g, q, c));
  else {
    k.at(g, -7, 4, 0, 0.9, (q) => bell(g, q, c));
    // 당목과 울림
    k.cord(g, [17, -26, 16.5, 6], 1.3, P.paperAged, false);
    k.cord(g, [27, -26, 26.5, 6], 1.3, P.paperAged, false);
    k.put(g, [k.part(k.bar(11, 9, 29, 9, 3.6), P.ochre, 0.4)]);
    k.put(g, [k.part(k.ribbon([-23, -14, -28, -19], 3.6, 1.2), P.celadon, 0), k.part(k.ribbon([-26, -2, -31, -3], 3.6, 1.2), P.celadon, 0), k.part(k.ribbon([8, -19, 12, -25], 3.6, 1.2), P.celadon, 0)], k.w * 0.7);
  }
});

/** 장구. 원점 = 조롱목, 가로로 누웠다 */
function janggu(g: IconG, k: MotifKit, c: string): void {
  const P = k.P;
  const body = k.blob([-18, -13, -4, -5, 4, -5, 18, -13, 18, 13, 4, 5, -4, 5, -18, 13], 0.25);
  k.put(g, [k.part(body, c, 0.8)]);
  // 조임줄
  k.clipped(g, body, () => {
    for (const s of [-1, 1]) k.hair(g, [-18, s * 11, -9, s * 2, 0, s * 9, 9, s * 2, 18, s * 11], 1.2, 1.2, { profile: 'even', smooth: false, color: P.paperLit });
  });
  k.put(g, [k.part(k.box(0, 0, 5.5, 12, 0, 1.5), P.jade, 0)], k.w * 0.8);
  k.put(g, [k.part(k.oval(-20, 0, 5.4, 19.5, 0, 2), P.paperLit, 0.5), k.part(k.oval(20, 0, 5.4, 19.5, 0, 5), P.paperLit, 0.5)]);
}

def('janggu', '허리가 잘록한 장구', ['장구', '친다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.ochre;
  if (v === 0) k.at(g, 0, 0, -0.2, 1.08, (q) => janggu(g, q, c));
  else {
    k.at(g, -3, 6, -0.2, 0.95, (q) => janggu(g, q, c));
    k.put(g, [k.part(k.bar(13, -8, 28, -27, 1.5), P.ochre, 0), k.part(k.disc(12.5, -7.5, 3, 2), P.ochre, 0)]);
    k.put(g, [k.part(k.ribbon([2, -15, 0, -23], 3.6, 1.2), P.celadon, 0), k.part(k.ribbon([10, -18, 13, -25], 3.6, 1.2), P.celadon, 0)], k.w * 0.7);
  }
});

def('crossedtools', '엇갈려 놓은 낫과 떡메', ['낫과 떡메', '끈으로 묶었다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.ochre;
  // 낫
  k.put(g, [k.part(k.ribbon([-7, -7, -15, -17, -9, -27, 6, -25, 14, -17], 6.5, 1.2, { profile: 'press', wobble: 0.15 }), P.ash, 0.5), k.part(k.bar(21, 23, -7, -6, 2.5), c, 0.4)]);
  // 떡메
  k.put(g, [k.part(k.bar(-21, 23, 12, -10, 2.5), c, 0.4), k.part(k.box(15, -14, 25, 14, PI / 4, 3.5), P.henBrown, 0.9)]);
  if (v === 1) k.put(g, [k.part(k.ribbon([2, 8, 7, 15, 5, 22], 3.6, 1.8, { wobble: 0.3 }), P.jade, 0), k.part(k.ribbon([-2, 8, -7, 16, -5, 23], 3.6, 1.8, { wobble: 0.3 }), P.jade, 0), k.part(k.box(0, 5.5, 9.5, 7.5, 0, 2.5), P.jade, 0)], k.w * 0.8);
});

def('bundle', '귀를 묶은 보따리', ['묶었다', '풀었다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.gardenia;
  if (v === 0) {
    const body = k.blob([-22, 7, -17, -6, -6, -12, 6, -12, 17, -6, 22, 7, 15, 21, 0, 24, -15, 21], 0.55);
    k.put(g, [k.part(k.drop(-3, -13, 4.6, 14, -PI * 0.72), c, 0), k.part(k.drop(3, -13, 4.6, 14, -PI * 0.25), c, 0), k.part(body, c, 1.1)]);
    k.clipped(g, body, () => {
      if (k.fine) for (const [x, y] of [[-12, 2], [0, 9], [12, 1], [-7, 16], [8, 17], [-2, -4]]) k.flat(g, k.spark(x!, y!, 2.6, 0.4, 0.5), P.indigoLit);
    });
    k.put(g, [k.part(k.box(0, -12.5, 8.5, 7, 0, 2.5), k.darken(c, 0.18), 0)], k.w * 0.8);
    k.hair(g, [-3, -8, -9, 2, -10, 12], 1.3, 0.5);
    k.hair(g, [3, -8, 8, 0], 1.3, 0.5);
    return;
  }
  // 펼친 보자기와 든 것
  const cloth: Part[] = [k.part(k.blob([-29, 10, -14, 5, 0, 1, 14, 5, 29, 10, 16, 20, 0, 26, -16, 20], 0.35), c, 0.6)];
  k.put(g, cloth);
  coinAt(g, k, -11, 1, 9.5, P.gardeniaLit, -0.3);
  persimmonAt(g, k, 9, -5, 0.62, P.persimmon);
  coinAt(g, k, -1, 11, 8, P.gardeniaLit, 0.2);
});

/** 부적 한 장. 원점 = 가운데 */
function talisman(g: IconG, k: MotifKit, c: string): void {
  const P = k.P;
  k.put(g, [k.part(k.box(0, 0, 23, 52, 0, 1), c, 0.8)]);
  const red = { color: P.cinnabar, smooth: false, profile: 'even' as const, wobble: 0.5 };
  k.stroke(g, [-6.5, -19, 6.5, -19], 2.6, 2.6, red);
  k.stroke(g, [0, -23, 0, -13], 2.6, 2.6, red);
  k.stroke(g, [-6.5, -9, 6.5, -9, 6.5, 2, -6.5, 2, -6.5, -4, 2, -4], 2.4, 2.4, red);
  k.stroke(g, [-6.5, 7, 6.5, 10.5, -6.5, 14, 6.5, 17.5, 0, 22], 2.4, 2.4, red);
}

def('talisman', '붉은 글씨를 쓴 부적', ['한 장', '두 장', '타오른다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.gardeniaLit;
  if (v === 0) k.at(g, 0, 0, 0.1, 1.08, (q) => talisman(g, q, c));
  else if (v === 1) {
    k.at(g, 7, 1, 0.32, 0.94, (q) => talisman(g, q, c));
    k.at(g, -7, 0, -0.2, 0.94, (q) => talisman(g, q, c));
  } else {
    k.at(g, -2, -5, -0.12, 0.96, (q) => talisman(g, q, c));
    k.put(g, [...fireParts(k, 5, 29, 20, 30, P.wisp, -0.5), ...fireParts(k, 15, 29, 11, 15, P.wisp, 0.5)]);
  }
});

aliasMotif('drum', 'janggu');
