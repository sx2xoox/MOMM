/** 놀이 (뒤 열둘). */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { fireParts, person } from '../parts';
import { aliasMotif, motifGroup } from '../registry';

const def = motifGroup('games');
const PI = Math.PI;
const TAU = PI * 2;

def('sumbakkokjil', '두 손으로 눈을 가린 술래', ['눈을 가렸다', '손틈으로 본다', '독 뒤에 숨었다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.shade;
  if (v === 2) {
    // 독 뒤에 숨었는데 귀와 꼬리가 나왔다 (독은 거무스름한 옹기 빛: 붉은 갈색은 닭의 것)
    k.put(g, [k.part(k.ribbon([10, 14, 22, 12, 25, 0, 19, -7], 8, 3, { wobble: 0.2 }), P.ochre, 0), k.part(k.poly([-9, -14, -6, -25, -1, -15]), P.ochre, 0), k.part(k.poly([2, -15, 7, -25, 10, -14]), P.ochre, 0)]);
    k.put(g, [k.part(k.blob([-11, -11, 11, -11, 20, 1, 18, 15, 10, 24, -10, 24, -18, 15, -20, 1], 0.6), k.mix(P.inkSoft, P.henBrown, 0.35), 1.1), k.part(k.oval(0, -11.5, 12.5, 3.6), P.henBrown, 0)]);
    k.put(g, [k.part(k.box(0, 5, 9, 9, PI / 4, 1), c, 0)], k.w * 0.7);
    return;
  }
  const face = k.disc(0, 2, 19, 2, 0.02);
  k.put(g, [k.part(face, P.henCream, 1)]);
  k.clipped(g, face, () => k.flat(g, k.blob([-22, -4, -18, -19, 0, -24, 18, -19, 22, -4, 11, -9, 0, -10.5, -11, -9], 0.5), P.inkSoft));
  k.stroke(g, v === 0 ? [-4, 13, 0, 14, 4, 13] : [-5, 12, 0, 15.5, 5, 12], 2, 1.6, { profile: 'swell' });
  const hand = (s: number, drop: number): void => {
    k.at(g, 8.5 * s, 2 + drop, s * (0.18 + drop * 0.04), 1, (q) => {
      q.put(g, [q.part(q.box(s * 6, 9, 8.5, 7, s * -0.5, 2), c, 0), q.part(q.blob([-7.5, -3.5, 0, -6, 7.5, -4, 8, 3, 0, 6, -7.5, 4], 0.55), q.lighten(P.henCream, 0.3), 0.5)]);
      q.hair(g, [-2.5, -5, -2.8, 0.5], 1.2, 0.7);
      q.hair(g, [2.5, -5, 2.8, 0.5], 1.2, 0.7);
    });
  };
  if (v === 1) {
    k.dot(g, 8.5, 0, 2.2);
    hand(1, 7);
  } else hand(1, 0);
  hand(-1, 0);
});

def('jachigi', '긴 자로 치는 자치기 알', ['알을 친다', '알이 솟는다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  const peg = (x: number, y: number, rot: number): Part => k.part(k.poly(k.place([-10, 0, -5, -3.6, 5, -3.6, 10, 0, 5, 3.6, -5, 3.6], x, y, rot)), P.henBrown, 0.4);
  if (v === 0) {
    k.put(g, [k.part(k.bar(-23, 23, 9, -9, 2.8), P.ochre, 0.5)]);
    k.put(g, [peg(15, -15, -0.5)]);
    k.put(g, [k.part(k.spark(9, -9, 6.5, 0.4, 0.26), c, 0), k.part(k.ribbon([20, -5, 25, -3], 3, 1.2), c, 0), k.part(k.ribbon([6, -20, 5, -25], 3, 1.2), c, 0)], k.w * 0.8);
  } else {
    k.put(g, [k.part(k.bar(-24, 18, 22, 14, 2.8), P.ochre, 0.5)]);
    k.put(g, [k.part(k.sector(2, -9, 12, 15.5, PI * 0.2, PI * 0.8), c, 0), k.part(k.sector(2, -9, 12, 15.5, PI * 1.2, PI * 1.8), c, 0)], k.w * 0.75);
    k.put(g, [peg(2, -9, -0.9)]);
  }
});

def('gonu', '말을 놓은 고누판', ['줄고누', '우물고누'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  const dark = P.inkSoft;
  const stone = (x: number, y: number, fill: string): Part => k.part(k.disc(x, y, 5.2, x + y), fill, 0);
  const line = (pts: number[]): void => k.hair(g, pts, 1.5, 1.5, { profile: 'even', smooth: false });
  if (v === 0) {
    k.put(g, [k.part(k.box(0, 0, 47, 47, 0.04, 2), P.paperAged, 1)]);
    for (const d of [-15, 0, 15]) {
      line([-15, d, 15, d]);
      line([d, -15, d, 15]);
    }
    k.put(g, [stone(-15, -15, dark), stone(0, -15, dark), stone(15, 0, dark), stone(-15, 15, c), stone(0, 0, c), stone(15, 15, c)], k.w * 0.75);
  } else {
    k.put(g, [k.part(k.disc(0, 0, 24.5, 2, 0.012), P.paperAged, 1)]);
    if (k.fine) {
      g.strokeStyle = P.ink;
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(0, 0, 15, -PI * 0.25, PI * 1.25);
      g.stroke();
    }
    line([-10.6, -10.6, 10.6, 10.6]);
    line([10.6, -10.6, -10.6, 10.6]);
    k.put(g, [stone(-10.6, -10.6, dark), stone(-10.6, 10.6, dark), stone(10.6, 10.6, c), stone(0, 0, c)], k.w * 0.75);
  }
});

def('sseolmae', '꼬챙이로 미는 얼음 썰매', ['썰매와 꼬챙이', '미끄러진다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.ice;
  k.put(g, [k.part(k.ribbon([-26, 22, 0, 23.5, 26, 22], 3, 3, { profile: 'swell' }), c, 0)], k.w * 0.75);
  const pick = (x0: number, y0: number, x1: number, y1: number): Part[] => [k.part(k.bar(x0, y0, x1, y1, 1.8), P.ochre, 0), k.part(k.bar(x1, y1, x1 + (x1 - x0) * 0.16, y1 + (y1 - y0) * 0.16, 0.9), P.ash, 0)];
  if (v === 0) k.put(g, [...pick(-16, -24, -6, 2), ...pick(15, -22, 4, 2)]);
  k.at(g, v === 0 ? 0 : 3, 0, v === 0 ? 0 : -0.07, 1, (q) => {
    q.put(g, [q.part(q.box(-13, 11, 5, 8), P.henBrown, 0), q.part(q.box(13, 11, 5, 8), P.henBrown, 0), q.part(q.ribbon([-23, 16, 16, 16, 25, 9], 4.6, 4.6, { profile: 'even', wobble: 0.1 }), P.ash, 0)]);
    q.put(g, [q.part(q.box(0, 5, 46, 6.5, 0, 2), P.ochre, 0.5)]);
    q.hair(g, [-9, 2.4, -9, 7.6], 1.2, 1, { profile: 'even' });
    q.hair(g, [6, 2.4, 6, 7.6], 1.2, 1, { profile: 'even' });
  });
  if (v === 1) {
    k.put(g, [k.part(k.ribbon([-17, -2, -26, -1], 3.4, 1.2), c, 0), k.part(k.ribbon([-14, -9, -25, -10], 3.4, 1.2), c, 0), k.part(k.ribbon([-19, 6, -27, 8], 3.4, 1.2), c, 0)], k.w * 0.75);
    k.put(g, person(k, 4, 2, 0.74, P.indigoLit, 0.12, 'out'));
  }
});

def('gulleongsoe', '굴렁쇠와 굴리는 채', ['굴렁쇠와 채', '굴린다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  const x = v === 0 ? -4 : -1;
  if (v === 1) k.put(g, [k.part(k.sector(x, 2, 22.5, 25.5, PI * 0.8, PI * 1.25), c, 0), k.part(k.ribbon([-22, 24, -8, 25.5, 8, 24], 2, 3, { profile: 'swell' }), c, 0)], k.w * 0.75);
  k.put(g, [k.part(k.annulus(x, 2, 20.5, 16.2), P.ash, 0.8)]);
  k.put(g, [k.part(k.bar(26, -24, x + 15, 17, 1.9), P.ochre, 0), k.part(k.ribbon([x + 15, 17, x + 11, 22, x + 17, 24], 2.4, 2.4, { profile: 'even' }), P.ashDark, 0)]);
  k.put(g, [k.part(k.box(24.5, -20, 6.5, 7, 0.28, 2), c, 0)], k.w * 0.8);
});

/** 말뚝이탈. 원점 = 얼굴 가운데 */
function malttugi(g: IconG, k: MotifKit): void {
  const P = k.P;
  const face = k.blob([-17, -5, -12, -19, 0, -23, 12, -19, 17, -5, 13, 10, 0, 16, -13, 10], 0.55);
  // 탈 얼굴은 쪽빛: 밤손님의 재주 그림이라 닭의 붉은빛(양념색)을 쓰지 않는다
  k.put(g, [k.part(face, P.indigoLit, 1.1)]);
  k.put(g, [k.part(k.oval(0, 0, 3.8, 6.6), k.lighten(P.indigoLit, 0.3), 0)], k.w * 0.6);
  for (const s of [-1, 1]) {
    k.put(g, [k.part(k.disc(8 * s, -7, 5, 3), P.paperLit, 0)], k.w * 0.6);
    k.dot(g, 8 * s, -7, 2);
    k.stroke(g, [3 * s, -14.5, 9 * s, -16, 14 * s, -12], 2.4, 1.2);
  }
  k.flat(g, k.crescent(0, 5.5, 8.5, 0.34, -PI / 2), P.ink);
  k.flat(g, k.box(0, 10.5, 8, 2.4, 0, 1), P.paperLit);
  if (k.fine) for (const [x, y] of [[-10, -18], [0, -19.5], [10, -18], [-13, 2], [13, 2], [-7, 11], [7, 11]]) k.dot(g, x!, y!, 1.5, P.paperLit);
}

def('talchum', '한삼 뿌리는 말뚝이탈', ['한삼을 뿌린다', '말뚝이탈'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.jade;
  if (v === 1) {
    // 탈 뒤로 늘어진 탈보
    k.put(g, [k.part(k.blob([-20, -22, 0, -28, 20, -22, 26, -2, 23, 22, 12, 16, 0, 25, -12, 16, -23, 22, -26, -2], 0.5), c, 0.9)]);
    k.at(g, 0, 1, 0, 1.12, (q) => malttugi(g, q));
    return;
  }
  const sleeve = (pts: number[]): void => {
    const path = k.ribbon(pts, 9.5, 5.5, { profile: 'even', wobble: 0.3 });
    k.put(g, [k.part(path, P.paperLit, 0.5)]);
    k.clipped(g, path, () => {
      k.flat(g, k.box(pts[2]!, pts[3]!, 5, 16, 0.6), c);
      k.flat(g, k.box(pts[4]! * 0.92, pts[5]! * 0.92, 4, 16, 0.3), P.indigoLit);
    });
  };
  sleeve([-11, 9, -21, 3, -26, -9, -21, -21]);
  sleeve([11, 9, 21, 12, 26, 21, 17, 26]);
  k.at(g, 0, -1, -0.08, 1, (q) => malttugi(g, q));
});

def('bulkkot', '사방으로 튀는 불꽃놀이', ['손 불꽃', '터진다', '뿜는다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.wisp;
  const hot = k.lighten(c, 0.72);
  const burst = (x: number, y: number, r: number, n: number): void => {
    const rays: Part[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU - PI / 2 + 0.2;
      const len = i % 2 ? r * 0.72 : r;
      rays.push(k.part(k.ribbon([x + Math.cos(a) * r * 0.28, y + Math.sin(a) * r * 0.28, x + Math.cos(a) * len, y + Math.sin(a) * len], r * 0.2, r * 0.07, { wobble: 0.2 }), c, 0));
      if (i % 2 === 0) rays.push(k.part(k.disc(x + Math.cos(a) * (len + r * 0.1), y + Math.sin(a) * (len + r * 0.1), r * 0.1, i), c, 0));
    }
    k.put(g, rays, k.w * 0.9);
    k.put(g, [k.part(k.spark(x, y, r * 0.36, 0.3, 0.3), hot, 0)], k.w * 0.8);
  };
  if (v === 0) {
    k.put(g, [k.part(k.bar(-21, 25, 2, 1, 1.5), P.ash, 0)]);
    burst(5, -4, 21, 10);
  } else if (v === 1) {
    k.put(g, [k.part(k.ribbon([-4, 27, -1, 16, 1, 8], 2, 3.4, { wobble: 0.2 }), c, 0)], k.w * 0.75);
    burst(0, -3, 23.5, 12);
  } else {
    const arcs: Part[] = [];
    for (let i = -2; i <= 2; i++) arcs.push(k.part(k.ribbon([0, 10, i * 4, -8 - (2 - Math.abs(i)) * 5, i * 9.5, -12 - (2 - Math.abs(i)) * 5, i * 12.5, -1 - (2 - Math.abs(i)) * 2], 4.4, 1.4, { wobble: 0.2 }), c, 0));
    k.put(g, arcs);
    k.put(g, [k.part(k.spark(0, -24, 4.5), hot, 0), k.part(k.spark(-19, -17, 3.6), hot, 0), k.part(k.spark(19, -17, 3.6), hot, 0)], k.w * 0.7);
    k.put(g, [k.part(k.trap(0, 17, 10, 15, 14), P.indigoLit, 0.7), k.part(k.box(0, 15, 13.5, 3.6), P.paperLit, 0)]);
  }
});

def('chajeon', '서로 기댄 차전놀이 동채', ['동채가 맞붙는다', '동채 하나'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  const frame = (q: MotifKit, flag: string): void => {
    q.put(g, [q.part(q.poly([0, -24, 9, -27, 9, -20, 1, -18.5]), flag, 0)]);
    q.put(g, [q.part(q.bar(-8, 25, 0, -24, 1.9), P.ochre, 0), q.part(q.bar(8, 25, 0, -24, 1.9), P.ochre, 0), q.part(q.bar(-6, 14, 6, 14, 1.5), P.ochre, 0), q.part(q.bar(-4, 3, 4, 3, 1.5), P.ochre, 0), q.part(q.bar(-2.4, -8, 2.4, -8, 1.5), P.ochre, 0)]);
    q.put(g, [q.part(q.box(0, -17, 6, 5, 0, 1.5), P.indigoLit, 0)], q.w * 0.8);
  };
  if (v === 0) {
    k.at(g, -10, 5, 0.52, 0.84, (q) => frame(q, c));
    // 맞선 동채는 쪽빛, 부딪는 불꽃은 달빛 (고싸움과 같이: 밤손님의 재주 그림에 닭의 붉은빛 · 주울 것의 금빛을 쓰지 않는다)
    k.at(g, 10, 5, -0.52, 0.84, (q) => frame(q, P.indigoLit), true);
    k.put(g, [k.part(k.spark(0, -19, 7, 0.2, 0.26), P.moon, 0)], k.w * 0.8);
  } else {
    k.at(g, 0, 3, 0, 1, (q) => frame(q, c));
    k.put(g, person(k, 0, -4, 0.5, c, 0, 'up'));
  }
});

def('gossaum', '맞붙은 고싸움의 고', ['고가 맞붙는다', '고 하나'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  const go = (q: MotifKit, flag: string): void => {
    const loop = new Path2D();
    loop.ellipse(0, -14, 8.6, 11.5, 0, 0, TAU);
    loop.closePath();
    loop.moveTo(4.2, -14);
    loop.ellipse(0, -14, 4.2, 7, 0, 0, TAU, true);
    loop.closePath();
    q.put(g, [q.part(q.bar(-11, 9, 11, 9, 1.7), P.henBrown, 0)]);
    q.put(g, [q.part(q.ribbon([0, -4, 0, 12, 0, 27], 7.5, 11, { profile: 'even', wobble: 0.15 }), P.ochre, 0.5), q.part(loop, P.ochre, 0.5)]);
    q.hair(g, [-3, 2, 3, 5], 1.2, 1, { profile: 'even' });
    q.hair(g, [-3.6, 13, 3.6, 16], 1.2, 1, { profile: 'even' });
    q.put(g, [q.part(q.box(0, -3, 9, 4, 0, 1.5), flag, 0)], q.w * 0.8);
  };
  if (v === 0) {
    // 맞붙는 두 고는 찬 색 둘(재주의 색과 쪽빛), 부딪는 불꽃은 달빛: 밤손님의 재주 그림에 닭의 붉은빛 · 주울 것의 금빛을 쓰지 않는다
    k.at(g, -11, 8, 0.5, 0.92, (q) => go(q, c));
    k.at(g, 11, 8, -0.5, 0.92, (q) => go(q, P.indigoLit));
    k.put(g, [k.part(k.spark(0, -22, 6, 0.2, 0.26), P.moon, 0)], k.w * 0.8);
  } else k.at(g, 0, 2, 0.08, 1, (q) => go(q, c));
});

def('ssireum', '허리에 매는 씨름 샅바', ['샅바', '맞잡은 샅바'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? k.mix(P.indigoLit, P.ice, 0.3);
  const sash = (q: MotifKit, fill: string): void => {
    q.put(g, [q.part(q.ribbon([-3, 15, -8, 21, -7, 28], 6.5, 4, { wobble: 0.3, profile: 'even' }), fill, 0), q.part(q.ribbon([3, 15, 10, 20, 12, 27], 6.5, 4, { wobble: 0.3, profile: 'even' }), fill, 0)]);
    q.put(g, [q.part(q.annulus(0, -3, 19.5, 12.5), fill, 0.9)]);
    q.put(g, [q.part(q.box(0, 14.5, 10, 8, 0, 3), fill, 0.4)]);
    q.hair(g, [-15, -9, -11, -15, -5, -19], 1.6, 0.7);
    q.hair(g, [15, 3, 11, 9], 1.6, 0.7);
  };
  if (v === 0) k.at(g, 0, -1, 0, 1, (q) => sash(q, c));
  else {
    k.at(g, 9, 0, 0.25, 0.74, (q) => sash(q, P.indigoLit));
    k.at(g, -9, -2, -0.25, 0.74, (q) => sash(q, c));
  }
});

def('malttukbakgi', '엎드린 등에 올라타는 말뚝박기', ['올라탄다', '뛰어든다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  const hump = (x: number, y: number, fill: string): Part[] => [
    k.part(k.blob([x - 9, y + 9, x - 9, y - 2, x - 2, y - 9, x + 7, y - 7, x + 10, y, x + 6, y + 2, x + 5, y + 9, x + 1, y + 9, x, y + 1, x - 4, y + 2, x - 5, y + 9], 0.45), fill, 0.5),
    k.part(k.disc(x + 12, y + 1.5, 4.2, x), P.henCream, 0),
    k.part(k.sector(x + 12, y + 0.5, 0, 4.4, PI * 0.9, PI * 1.9), P.inkSoft, 0),
  ];
  k.put(g, [k.part(k.box(0, 24.5, 50, 3.4, 0, 1.5), P.henBrown, 0)], k.w * 0.8);
  const n = v === 0 ? 3 : 2;
  const parts: Part[] = [];
  for (let i = 0; i < n; i++) parts.push(...hump(v === 0 ? -16 + i * 14 : -4 + i * 14, 14, i % 2 ? k.darken(c, 0.22) : c));
  k.put(g, parts);
  if (v === 0) k.put(g, person(k, -6, 6, 0.72, P.indigoLit, 0.5, 'out'));
  else {
    k.put(g, person(k, -19, -1, 0.72, P.indigoLit, 0.9, 'up'));
    k.put(g, [k.part(k.ribbon([-22, 10, -25, 16], 2.6, 1), c, 0), k.part(k.ribbon([-15, 12, -17, 18], 2.6, 1), c, 0)], k.w * 0.7);
  }
});

aliasMotif('sumba', 'sumbakkokjil');
