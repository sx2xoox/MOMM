/** 연장 (뒤 열둘). 도안 이름 = 연장 id. */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { fire, fireParts, glints, swirl } from '../parts';
import { motifGroup } from '../registry';

const def = motifGroup('tools');
const PI = Math.PI;

def('banditbul', '반딧불을 가둔 둥근 호롱', ['호롱 속의 빛', '빛이 떼 지어'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  // 반딧불이: 어두운 머리와 날개, 빛나는 꽁무니
  const bug = (x: number, y: number, r: number): void => {
    k.put(g, [k.part(k.oval(x - r * 0.55, y - r * 0.65, r * 0.8, r * 0.55, 0.85), P.indigoLit, 0), k.part(k.disc(x, y, r, x), c, 0)], k.w * 0.75);
    k.flat(g, k.disc(x, y, r * 0.5, 2), P.white);
  };
  if (v === 1) {
    for (const [x, y, r] of [[-13, -12, 6.5], [10, -15, 5], [16, 4, 7], [-4, 4, 5.5], [-15, 16, 5], [5, 19, 6]]) bug(x!, y!, r!);
    return;
  }
  k.cord(g, [-6, -17, 0, -26, 6, -17], 1.5, P.paperAged);
  k.put(g, [k.part(k.box(0, -15, 15, 6, 0, 2), P.ochre, 0.4), k.part(k.disc(0, 5, 17.5, 3), P.indigoLit, 1.1, P.indigo)]);
  bug(-6, 1, 4.2);
  bug(6, 8, 3.6);
  bug(4, -5, 2.8);
  if (k.fine) {
    bug(-22, -13, 2.8);
    bug(23, -6, 2.4);
  }
});

def('horibyeong', '바람을 삼키는 호리병', ['바람을 삼킨다', '깃을 삼킨다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.jade;
  if (v === 0) {
    k.put(g, [k.part(swirl(k, -13, -13, 1.5, 12, 2.2, -1.5, 2.4, 6), c, 0)]);
  } else {
    k.put(g, [k.part(k.ribbon([-25, -4, -17, -15, -9, -11], 5, 2, { profile: 'even', wobble: 0.2 }), c, 0)]);
    k.put(g, [k.part(k.feather(-9, -12, 15, 8, -2.3, 0.2), P.henWhite, 0.4)], k.w * 0.85);
  }
  k.at(g, 6, 9, -0.72, 0.86, (q) => {
    const gourd = P.henCream;
    q.put(g, [q.part(q.box(0, -21, 8, 9, 0, 1.5), gourd, 0), q.part(q.disc(0, -10, 10, 2), gourd, 0.6), q.part(q.disc(0, 9, 16.5, 4), gourd, 1.1)]);
    q.put(g, [q.part(q.box(0, -1.5, 15, 4.6, 0, 2), P.indigoLit, 0)], q.w * 0.85);
    q.cord(g, [6, 0, 13, 6, 11, 14], 1.6, P.indigoLit);
    q.flat(g, q.oval(0, -25, 3, 1.4), P.ink);
  });
});

def('dambaetdae', '연기 오르는 긴 담뱃대', ['연기 한 줄', '연기 뭉치'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.venom;
  const smoke = k.lighten(c, 0.25);
  if (v === 0) {
    k.put(g, [k.part(k.ribbon([17, -7, 11, -13, 18, -19, 12, -27], 6.5, 1.6, { wobble: 0.3, profile: 'swell' }), smoke, 0)], k.w * 0.8);
  } else {
    k.put(g, [k.part(k.disc(6, -13, 7, 1), smoke, 0), k.part(k.disc(15, -17, 9.5, 2), smoke, 0.7), k.part(k.disc(4, -22, 5.5, 3), smoke, 0), k.part(k.bar(17, -6, 15, -10, 2.6), smoke, 0)]);
    k.hair(g, [19, -17, 15, -21, 11, -17, 14.5, -14], 1.8, 0.8, { color: k.darken(c, 0.3) });
  }
  // 물부리 · 설대 · 대통
  k.put(g, [k.part(k.bar(-26, 21, -17, 16, 2.1), P.gardenia, 0), k.part(k.bar(-17, 16, 12, 0, 1.9), P.henBrown, 0), k.part(k.bar(12, 0, 17, -2, 2.1), P.gardenia, 0)]);
  k.put(g, [k.part(k.trap(18.5, -4.5, 10.5, 7, 8.5, 0.12), P.gardenia, 0.6)]);
  k.flat(g, k.oval(18, -8.6, 3.6, 1.5, 0.12), c);
});

def('busitdol', '부싯돌과 쇠 부시', ['불똥이 튄다', '불을 뿜는다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.wisp;
  if (v === 1) k.put(g, [...fireParts(k, 5, -2, 13, 24, c, 0.9), ...fireParts(k, -3, -3, 13, 25, c, -0.2), ...fireParts(k, 13, 2, 11, 18, c, 1.5)]);
  // 부싯돌
  k.put(g, [k.part(k.poly([-25, 9, -17, -1, -4, 1, 3, 11, -3, 22, -19, 22]), P.ash, 1)]);
  k.hair(g, [-17, -1, -12, 9, -3, 11], 1.5, 0.8, { smooth: false });
  // 부시(쇠)
  k.at(g, 13, 9, -0.75, 1, (q) => {
    q.put(g, [q.part(q.box(0, 0, 30, 7.5, 0, 3), P.ashDark, 0.5, P.inkSoft)]);
    q.put(g, [q.part(q.box(2, -4.5, 17, 6, 0, 2.5), P.henBrown, 0.3)], q.w * 0.85);
  });
  if (v === 0) {
    k.put(g, [k.part(k.spark(3, -7, 9, 0.3, 0.24), c, 0), k.part(k.spark(-10, -17, 5.5, 0.1, 0.26), c, 0), k.part(k.spark(15, -19, 6.5, 0.5, 0.26), c, 0)], k.w * 0.85);
  }
});

def('tteokme', '떡을 치는 나무 떡메', ['떡메와 떡', '내리친다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  if (v === 0) k.put(g, [k.part(k.blob([3, 22, 6, 14, 15, 11, 23, 15, 25, 22, 14, 25], 0.55), c, 0.7)]);
  k.at(g, v === 0 ? -3 : 0, v === 0 ? -1 : -4, v === 0 ? 0 : 0.35, 1, (q) => {
    q.put(g, [q.part(q.bar(-19, 25, 5, -5, 2.8), P.ochre, 0.5)]);
    q.at(g, 9, -10, 0.82, 1, (r) => {
      r.put(g, [r.part(r.box(0, 0, 35, 19, 0, 4), P.henBrown, 1)]);
      r.put(g, [r.part(r.box(-12.5, 0, 3.2, 19), P.ochre, 0), r.part(r.box(12.5, 0, 3.2, 19), P.ochre, 0)], r.w * 0.7);
    });
  });
  if (v === 1) {
    k.put(g, [k.part(k.blob([-4, 24, 0, 13, 9, 9, 20, 13, 25, 21, 24, 25, 10, 26], 0.5), c, 0.7)]);
    k.put(g, [k.part(k.ribbon([-9, 9, -15, 5], 3, 1.2), c, 0), k.part(k.ribbon([-10, 16, -18, 16], 3, 1.2), c, 0)], k.w * 0.75);
  }
});

def('nat', '날이 굽은 낫 한 자루', ['낫 한 자루', '돌며 난다'], (g, v, tint, k0) => {
  const c = tint ?? k0.P.jade;
  if (v === 1) k0.put(g, [k0.part(k0.sector(0, 0, 21, 25.5, 0.9, 2.5), c, 0), k0.part(k0.sector(0, 0, 21, 25.5, 3.9, 5.2), c, 0)], k0.w * 0.8);
  k0.at(g, v === 1 ? 0 : -1, v === 1 ? 0 : 1, v === 1 ? 0.5 : 0, v === 1 ? 0.8 : 1, (k) => {
    const P = k.P;
    k.put(g, [k.part(k.bar(-17, 25, 0, -5, 2.9), P.ochre, 0.5)]);
    const blade = k.blob([-5, -5, 0, -17, 13, -24, 26, -19, 28, -9, 21, -14, 12, -15, 6, -10, 4, -1], 0.5);
    k.put(g, [k.part(blade, P.ash, 0.9)]);
    k.stroke(g, [5, -3, 8, -10, 14, -13.5, 22, -12, 27, -9], 2.6, 1, { color: c });
    k.put(g, [k.part(k.box(-1, -3, 8, 6, -0.5, 1.5), P.ashDark, 0)], k.w * 0.85);
  });
});

def('geomungo', '괘를 세운 여섯 줄 거문고', ['줄을 고른다', '벼락이 지나간다'], (g, v, tint, k0) => {
  const c = tint ?? k0.P.violet;
  k0.at(g, -1, 1, -0.52, 0.93, (k) => {
    const P = k.P;
    const board = k.box(0, 0, 56, 16.5, 0, 6);
    k.put(g, [k.part(k.bar(22, -5, 31, -8, 1.8), P.indigoLit, 0), k.part(k.bar(22, 0, 32, 0, 1.8), P.indigoLit, 0), k.part(k.bar(22, 5, 31, 8, 1.8), P.indigoLit, 0)]);
    k.put(g, [k.part(board, P.henBrown, 1)]);
    k.clipped(g, board, () => {
      for (const y of [-5.2, -2.6, 0, 2.6, 5.2]) k.hair(g, [-27, y, 27, y], 0.9, 0.9, { color: P.paperLit, profile: 'even', smooth: false });
    });
    // 괘(받침)와 안족
    k.put(g, [k.part(k.box(-17, 0, 3, 13), P.ochre, 0), k.part(k.box(-10.5, 0, 3, 11), P.ochre, 0), k.part(k.box(-4.5, 0, 3, 9), P.ochre, 0)], k.w * 0.7);
    k.put(g, [k.part(k.poly([8, -3, 11, -8, 14, -3]), P.paperLit, 0), k.part(k.poly([14, 7.5, 17, 2.5, 20, 7.5]), P.paperLit, 0)], k.w * 0.7);
    if (v === 1) k.put(g, [k.part(k.poly([-27, -3, -13, -6.5, -15, -1.5, 3, -5.5, 1, -0.5, 27, -4, -2, 4, 0.5, -1.5, -17, 3, -15.5, -2.5]), c, 0)], k.w * 0.85);
  });
  if (v === 0) k0.put(g, [k0.part(k0.bar(-23, -6, -11, -21, 1.5), c, 0)], k0.w * 0.85);
});

def('dadeumi', '다듬이 방망이 두 자루', ['엇갈린 두 자루', '다듬잇돌을 친다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  // 몸통은 굵고 곧다. 자루는 가늘게 깎았다
  const bat = (q: MotifKit): void => {
    q.put(g, [q.part(q.bar(0, 6, 0, 22, 2.4), P.ochre, 0), q.part(q.box(0, -8, 12.5, 30, 0, 5), P.ochre, 0.9)]);
    q.put(g, [q.part(q.box(0, 9.5, 7, 4.4, 0, 1.5), c, 0)], q.w * 0.8);
    q.hair(g, [-6, 2, 0, 3.5, 6, 2], 1.5, 1.2, { profile: 'swell' });
    q.hair(g, [-6, -2, 0, -0.5, 6, -2], 1.5, 1.2, { profile: 'swell' });
  };
  if (v === 0) {
    k.at(g, -1, 0, -0.62, 1.1, bat);
    k.at(g, 1, 0, 0.62, 1.1, bat);
  } else {
    k.put(g, [k.part(k.box(0, 18, 46, 13, 0, 3), P.ash, 0.9)]);
    k.hair(g, [-17, 17, -5, 19], 1.4, 0.6);
    k.at(g, 5, -7, 0.95, 1, bat);
    k.put(g, [k.part(k.spark(-13, 5, 8, 0.2, 0.26), c, 0)], k.w * 0.85);
  }
});

def('malttuk', '끝을 깎은 굵은 말뚝', ['날아간다', '박혔다'], (g, v, tint, k0) => {
  const c = tint ?? k0.P.celadon;
  const stake = (k: MotifKit, sunk: boolean): void => {
    const P = k.P;
    const body = k.poly(sunk ? [-7, -18, 7, -18, 7, 14, -7, 14] : [-7, -18, 7, -18, 7, 9, 0, 27, -7, 9]);
    k.put(g, [k.part(body, P.ochre, 1), k.part(k.box(0, -20, 18.5, 6.5, 0, 2.5), P.henBrown, 0.4)]);
    k.hair(g, [-2, -13, -3, 0, -1.5, 9], 1.5, 0.7);
    k.hair(g, [3, -12, 3.5, -3], 1.3, 0.6);
    k.put(g, [k.part(k.box(0, -8, 15.5, 4.2, 0.08, 1.5), P.paperAged, 0)], k.w * 0.8);
  };
  if (v === 0) {
    k0.put(g, [k0.part(k0.ribbon([-9, -24, -20, -13], 4, 1.4), c, 0), k0.part(k0.ribbon([2, -26, -4, -20], 3.4, 1.2), c, 0), k0.part(k0.ribbon([-21, -5, -26, 0], 3.4, 1.2), c, 0)], k0.w * 0.8);
    k0.at(g, 2, 0, -0.78, 1.05, (k) => stake(k, false));
  } else {
    k0.at(g, 0, -3, 0.06, 1.1, (k) => stake(k, true));
    k0.put(g, [k0.part(k0.blob([-24, 25, -18, 15, -7, 11, 7, 11, 18, 15, 24, 25, 0, 26.5], 0.5), k0.P.henBrown, 0.6)]);
    k0.put(g, [k0.part(k0.ribbon([-11, 9, -18, 3], 3, 1.2), c, 0), k0.part(k0.ribbon([11, 9, 18, 3], 3, 1.2), c, 0)], k0.w * 0.75);
  }
});

def('kkwaenggwari', '끈 달린 꽹과리와 채', ['채와 함께', '울린다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.violet;
  const x = v === 0 ? -3 : 3;
  k.cord(g, [x - 8, -11, x, -22, x + 8, -11], 1.8, c);
  k.put(g, [k.part(k.disc(x, 5, 18.5, 2, 0.012), P.gardenia, 1.1)]);
  k.put(g, [k.part(k.disc(x, 5, 12.5, 3, 0.012), k.lighten(P.gardenia, 0.35), 0)], k.w * 0.5);
  k.put(g, [k.part(k.bar(x + 25, -22, x + 12, -6, 1.7), P.ochre, 0), k.part(k.disc(x + 11, -5, 4.8, 2), P.henBrown, 0.4)]);
  if (v === 1) {
    k.put(g, [k.part(k.poly([-17, -12, -24, -15, -21, -11, -27, -11, -20, -7]), c, 0), k.part(k.poly([-19, 5, -27, 4, -23, 7.5, -28, 10, -20, 10]), c, 0), k.part(k.poly([-13, 21, -20, 24, -15, 25, -18, 29, -11, 26]), c, 0)], k.w * 0.8);
  } else glints(g, k, [20, 19, 3.6], k.lighten(c, 0.3));
});

def('yeouguseul', '빛을 끄는 여우구슬', ['불꼬리를 끈다', '여우 눈이 비친다', '꼬리가 감싼다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.shade;
  const pale = k.lighten(c, 0.72);
  if (v === 2) {
    // 끝이 흰 여우 꼬리
    const tail = k.blob([-24, 4, -20, 16, -6, 25, 12, 24, 24, 14, 25, 2, 19, 6, 12, 14, 0, 16, -10, 12, -17, 2], 0.55);
    k.put(g, [k.part(tail, P.henBrown, 1)]);
    k.clipped(g, tail, () => k.flat(g, k.disc(25, 4, 9), P.henWhite));
  } else {
    k.put(g, [k.part(swirl(k, 0, 1, 15.5, 24.5, 0.5, v === 0 ? 0.92 : 0.6, 7.5, 0.8), c, 0)]);
    if (v === 1) k.put(g, [k.part(swirl(k, 0, 1, 15.5, 24.5, 3.64, 0.6, 7.5, 0.8), c, 0)]);
  }
  const y = v === 2 ? -3 : 1;
  k.put(g, [k.part(k.disc(0, y, 14, 2, 0.012), pale, 1, c)]);
  if (v === 1) {
    k.flat(g, k.crescent(-5, y, 3.4, 0.5, -PI / 2 + 0.35), P.ink);
    k.flat(g, k.crescent(5, y, 3.4, 0.5, -PI / 2 - 0.35), P.ink);
  } else k.hair(g, [-8, y - 4, -5, y - 9, 0, y - 10.5], 2.6, 1, { color: P.white });
});

def('deungjan', '받침 위에 불 켠 등잔', ['불을 켰다', '기름을 쏟았다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.wisp;
  if (v === 1) {
    k.put(g, [...fireParts(k, 11, 22, 10, 14, c, 0.4), ...fireParts(k, 20, 23, 8, 10, c, -0.4)]);
    k.put(g, [k.part(k.oval(13, 23, 13, 3.4), k.lighten(c, 0.3), 0)], k.w * 0.8);
  }
  const x = v === 0 ? 0 : -7;
  k.at(g, x, 0, v === 0 ? 0 : -0.1, 1, (q) => {
    fire(g, q, 2, -8, 10.5, 17, c, 0.35);
    q.put(g, [q.part(q.bar(0, 0, 0, 18, 2.4), P.henBrown, 0.4), q.part(q.trap(0, 21.5, 11, 24, 6), P.henBrown, 0.6), q.part(q.blob([-14.5, -7, 14.5, -7, 9, 0.5, -9, 0.5], 0.4), P.ash, 0.7)]);
    q.put(g, [q.part(q.box(0, 9, 9, 3.4, 0, 1.2), P.ochre, 0)], q.w * 0.8);
  });
});
