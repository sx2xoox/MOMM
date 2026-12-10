/**
 * 놀이 (앞 열둘). 재주는 놀이에서 이름을 따온다 — 도안도 그 놀이의 물건이다.
 * tint 는 그 재주의 기운 색을 받는 자리(불, 천, 깃)를 물들인다.
 */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { fire, glints } from '../parts';
import { aliasMotif, motifGroup } from '../registry';

const def = motifGroup('games');
const PI = Math.PI;
const TAU = PI * 2;

/** 놀이하는 사람. 머리와 저고리·치마뿐이다. 원점 = 발 */
export function person(k: MotifKit, x: number, y: number, s: number, c: string, rot = 0, arms: 'up' | 'out' | 'none' = 'none'): Part[] {
  const P = k.P;
  const at = (pts: number[]): number[] => k.place(pts, x, y, rot, s);
  const head = at([0, -23]);
  const parts: Part[] = [];
  if (arms === 'up') parts.push(k.part(k.poly(at([-5, -17, -12, -27, -8, -29, -2, -19])), c, 0), k.part(k.poly(at([5, -17, 12, -27, 8, -29, 2, -19])), c, 0));
  if (arms === 'out') parts.push(k.part(k.poly(at([-5, -18, -15, -13, -14, -9, -4, -13])), c, 0), k.part(k.poly(at([5, -18, 15, -13, 14, -9, 4, -13])), c, 0));
  parts.push(k.part(k.blob(at([-5, -19, 5, -19, 10, -2, 8, 0, -8, 0, -10, -2]), 0.3), c, 0.6 * s));
  parts.push(k.part(k.disc(head[0]!, head[1]!, 5.2 * s, 3), P.henCream, 0));
  const hair = at([0, -25.4]);
  parts.push(k.part(k.sector(hair[0]!, hair[1]!, 0, 5.4 * s, PI + rot, TAU + rot), P.inkSoft, 0));
  return parts;
}

/** 쥐불 깡통. 원점 = 깡통 가운데 */
function fireCan(g: IconG, k: MotifKit, c: string): void {
  const P = k.P;
  fire(g, k, 0, -5, 11, 14, c, 0.5);
  k.put(g, [k.part(k.box(0, 1, 13, 14, 0, 2), P.ash, 0.7)]);
  k.dot(g, -3, -1, 1.7, c);
  k.dot(g, 3, 0.5, 1.7, c);
  k.dot(g, -1.5, 4.5, 1.7, c);
}

def('jwibul', '쥐불놀이', ['한 바퀴', '크게 돌린다', '깡통 둘'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.wisp;
  if (v === 1) {
    k.put(g, [k.part(k.annulus(0, 0, 23.5, 18), c, 0.6), k.part(k.annulus(0, 0, 21.8, 19.6), k.lighten(c, 0.7), 0)]);
    k.cord(g, [0, 0, 14, 14], 1.2, P.paperAged, false);
    k.put(g, [k.part(k.disc(0, 0, 3), P.henCream, 0)], k.w * 0.8);
    k.at(g, 15, 15, -0.8, 0.9, (q) => fireCan(g, q, c));
    return;
  }
  if (v === 2) {
    k.put(g, [k.part(k.sector(0, 0, 19, 24, PI * 0.95, PI * 1.6), c, 0), k.part(k.sector(0, 0, 19, 24, -0.15, PI * 0.5), c, 0)]);
    k.cord(g, [-15, -15, 15, 15], 1.2, P.paperAged, false);
    k.at(g, -15, -15, 2.3, 0.82, (q) => fireCan(g, q, c));
    k.at(g, 15, 15, -0.8, 0.82, (q) => fireCan(g, q, c));
    return;
  }
  // 불이 그리는 고리의 한 토막
  k.put(g, [k.part(k.ribbon([-22, 6, -17, -11, -3, -21, 12, -18], 2, 9, { wobble: 0.2, profile: 'even' }), c, 0)]);
  k.cord(g, [-12, 18, 14, -6], 1.3, P.paperAged, false);
  k.put(g, [k.part(k.disc(-13, 19, 3.4), P.henCream, 0)], k.w * 0.8);
  k.at(g, 15, -8, 0.7, 1.15, (q) => fireCan(g, q, c));
});

/** 제기. 원점 = 밑동(엽전) */
function jegi(g: IconG, k: MotifKit, c: string): void {
  const P = k.P;
  const strands: Part[] = [];
  for (let i = -3; i <= 3; i++) {
    const a = -PI / 2 + i * 0.3;
    strands.push(k.part(k.ribbon([0, -2, Math.cos(a) * 13, -2 + Math.sin(a) * 13, Math.cos(a + i * 0.08) * 27, -2 + Math.sin(a + i * 0.08) * 27], 5, 3.4, { profile: 'even', wobble: 0.3, seed: i + 5 }), i % 2 ? P.paperLit : c, 0));
  }
  k.put(g, strands);
  k.put(g, [k.part(k.oval(0, 0, 8.5, 4.6), P.gardenia, 0.5), k.part(k.box(0, -4.5, 7, 5, 0, 1.5), c, 0)]);
}

def('jegi', '제기', ['제기 하나', '찬다', '둘'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  if (v === 0) k.at(g, 0, 19, 0, 1.22, (q) => jegi(g, q, c));
  else if (v === 1) {
    k.at(g, -4, 4, -0.25, 0.9, (q) => jegi(g, q, c));
    // 발등
    k.put(g, [k.part(k.blob([-4, 25, 0, 13, 9, 11, 24, 16, 26, 22, 16, 26], 0.5), P.henCream, 0.7)]);
    k.put(g, [k.part(k.ribbon([4, 8, 9, 5], 3, 1.2), c, 0), k.part(k.ribbon([-13, 9, -17, 5], 3, 1.2), c, 0)], k.w * 0.75);
  } else {
    k.at(g, -10, 22, -0.18, 0.86, (q) => jegi(g, q, c));
    k.at(g, 12, 13, 0.3, 0.7, (q) => jegi(g, q, c));
  }
});

/** 팽이. 원점 = 몸통 가운데 */
function top(g: IconG, k: MotifKit, c: string): void {
  const P = k.P;
  k.put(g, [k.part(k.disc(0, 17.5, 2.4), P.ash, 0), k.part(k.blob([-14, -7, 14, -7, 13, 2, 3, 16, -3, 16, -13, 2], 0.35), P.ochre, 1)]);
  k.put(g, [k.part(k.oval(0, -7, 14.5, 5.4), P.paperLit, 0)]);
  k.put(g, [k.part(k.oval(0, -7, 9.5, 3.4), c, 0), k.part(k.oval(0, -7, 4, 1.5), P.cinnabar, 0)], k.w * 0.5);
  k.hair(g, [-11.5, 3, 0, 5.5, 11.5, 3], 1.5, 1.2, { profile: 'swell' });
}

def('paengi', '팽이', ['팽이 하나', '팽이채', '맞붙는다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  if (v === 0) {
    k.at(g, 0, -3, 0.1, 1.4, (q) => top(g, q, c));
    k.put(g, [k.part(k.sector(0, 21, 14, 17, PI * 0.15, PI * 0.85), c, 0)], k.w * 0.75);
  } else if (v === 1) {
    k.put(g, [k.part(k.bar(25, -24, 8, -14, 1.9), P.ochre, 0), k.part(k.ribbon([9, -14, 0, -18, -9, -12, -17, -17], 4, 2, { wobble: 0.3, profile: 'even' }), c, 0)]);
    k.at(g, -2, 6, 0.12, 1.12, (q) => top(g, q, c));
  } else {
    k.at(g, -11, 3, -0.2, 0.86, (q) => top(g, q, c));
    k.at(g, 12, 4, 0.22, 0.8, (q) => top(g, q, P.cinnabar));
    k.put(g, [k.part(k.spark(1, -15, 7.5, 0.2, 0.26), P.gardeniaLit, 0)], k.w * 0.8);
  }
});

def('yeon', '연날리기', ['얼레와 연', '연줄을 당긴다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.jade;
  // 연줄
  k.cord(g, v === 0 ? [-9, 9, 4, -4, 14, -15] : [-9, 9, 15, -15], 1.2, P.paperLit, v === 0);
  // 작은 방패연
  k.at(g, 16, -16, 0.3, 1, (q) => {
    const p = new Path2D();
    p.rect(-8, -9.5, 16, 19);
    p.moveTo(3.2, 0);
    p.arc(0, 0, 3.2, 0, TAU, true);
    p.closePath();
    q.put(g, [q.part(p, P.paperLit, 0.5)]);
    q.clipped(g, p, () => q.flat(g, q.box(0, -7, 18, 5.4), c));
  });
  // 얼레
  k.at(g, -9, 9, -0.7, 1, (q) => {
    q.put(g, [q.part(q.bar(0, -18, 0, 20, 1.9), P.ochre, 0)]);
    q.put(g, [q.part(q.box(0, 0, 17, 21, 0, 2), P.henBrown, 0.8)]);
    q.put(g, [q.part(q.box(0, 0, 18.5, 12, 0, 1.5), P.paperLit, 0)], q.w * 0.7);
    for (const y of [-3.5, 0, 3.5]) q.hair(g, [-9, y, 9, y + 0.6], 1, 0.9, { profile: 'even', smooth: false });
  });
  if (v === 1) glints(g, k, [3, -3, 4.5], k.lighten(c, 0.3));
});

def('neolttwigi', '널뛰기', ['뛰어오른다', '널과 짚단'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  const tilt = v === 0 ? -0.24 : 0.2;
  // 짚단(받침)
  k.put(g, [k.part(k.box(0, 19, 17, 11, 0, 5), P.ochre, 0.7)]);
  k.hair(g, [-4, 14.5, -4.6, 23.5], 1.3, 1, { profile: 'even' });
  k.hair(g, [4, 14.5, 4.6, 23.5], 1.3, 1, { profile: 'even' });
  k.put(g, [k.part(k.box(0, 11.5, 52, 5, tilt, 1.5), P.henBrown, 0.4)]);
  if (v === 0) {
    k.put(g, person(k, -17, 14, 0.72, c, 0, 'out'));
    k.put(g, person(k, 17, -5, 0.72, P.cinnabar, 0.1, 'up'));
    k.put(g, [k.part(k.ribbon([13, 3, 12, -2], 2.6, 1), c, 0), k.part(k.ribbon([21, 4, 22, -1], 2.6, 1), c, 0)], k.w * 0.7);
  } else {
    k.put(g, [k.part(k.spark(-21, -1, 8.5, 0.2, 0.26), c, 0), k.part(k.ribbon([19, 1, 22, -9], 3, 1.2), c, 0), k.part(k.ribbon([12, 3, 12, -6], 3, 1.2), c, 0)], k.w * 0.8);
  }
});

def('tuho', '투호', ['꽂혔다', '던진다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  const dart = (x: number, y: number, rot: number, len: number): void => {
    k.at(g, x, y, rot, 1, (q) => {
      q.put(g, [q.part(q.feather(0, -len, 9, 6, -PI / 2 - 0.5, 0), c, 0), q.part(q.feather(0, -len, 9, 6, -PI / 2 + 0.5, 0), c, 0), q.part(q.bar(0, 0, 0, -len, 1.3), P.ochre, 0)]);
    });
  };
  const y = v === 0 ? 9 : 11;
  if (v === 0) {
    dart(-3, y - 9, -0.3, 22);
    dart(2, y - 9, 0.12, 25);
    dart(5, y - 9, 0.45, 20);
  } else dart(15, -3, 0.75, 24);
  // 귀 달린 병
  k.put(g, [k.part(k.box(-9.5, y - 8, 5, 9, 0, 2), P.ochre, 0), k.part(k.box(9.5, y - 8, 5, 9, 0, 2), P.ochre, 0)]);
  k.put(g, [k.part(k.box(0, y - 8, 11, 13, 0, 2), P.ochre, 0.4), k.part(k.blob([-7, y - 3, 7, y - 3, 14, y + 5, 12, y + 14, -12, y + 14, -14, y + 5], 0.5), P.ochre, 1)]);
  k.flat(g, k.oval(0, y - 13.5, 4, 1.5), P.ink);
  k.hair(g, [-11, y + 6, 0, y + 8, 11, y + 6], 1.5, 1.2, { profile: 'swell' });
  if (v === 1) k.put(g, [k.part(k.ribbon([22, -17, 26, -22], 2.6, 1), c, 0)], k.w * 0.7);
});

/** 딱지 한 장. 접은 자리가 바람개비 꼴로 보인다. 원점 = 가운데 */
function ttakji(g: IconG, k: MotifKit, c: string, r: number): void {
  const P = k.P;
  const sq = k.box(0, 0, r * 2, r * 2, 0, 1);
  k.put(g, [k.part(sq, c, 0.9)]);
  k.clipped(g, sq, () => {
    k.flat(g, k.poly([-r, -r, 0, -r, 0, 0]), P.paperLit);
    k.flat(g, k.poly([r, -r, r, 0, 0, 0]), P.paperLit);
    k.flat(g, k.poly([r, r, 0, r, 0, 0]), P.paperLit);
    k.flat(g, k.poly([-r, r, -r, 0, 0, 0]), P.paperLit);
  });
  if (k.fine) {
    k.stroke(g, [-r, -r, r, r], 1.1, 1.1, { profile: 'even', smooth: false });
    k.stroke(g, [r, -r, -r, r], 1.1, 1.1, { profile: 'even', smooth: false });
  }
}

def('ttakji', '딱지', ['한 장', '내리친다', '세 장'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  if (v === 0) k.at(g, 0, 0, 0.2, 1, (q) => ttakji(g, q, c, 18.5));
  else if (v === 1) {
    k.at(g, 5, 12, 0.1, 1, (q) => ttakji(g, q, P.cinnabar, 12));
    k.at(g, -6, -9, -0.5, 1, (q) => ttakji(g, q, c, 13));
    k.put(g, [k.part(k.spark(15, -6, 7.5, 0.2, 0.26), P.gardeniaLit, 0)], k.w * 0.8);
  } else {
    k.at(g, 7, 8, 0.4, 1, (q) => ttakji(g, q, P.cinnabar, 12));
    k.at(g, -8, 2, -0.3, 1, (q) => ttakji(g, q, P.gardenia, 12));
    k.at(g, 3, -8, 0.1, 1, (q) => ttakji(g, q, c, 12));
  }
});

def('gonggi', '공깃돌', ['다섯 알', '던져 올린다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  const cols = [c, P.ash, P.paperLit, k.darken(c, 0.25), P.ash];
  const spots: number[][] =
    v === 0
      ? [
          [-14, 12, 9],
          [3, 16, 8],
          [17, 8, 8.5],
          [-4, -1, 8],
          [-18, -12, 7.5],
        ]
      : [
          [-13, 17, 8],
          [11, 18, 8.5],
          [-12, -8, 7.5],
          [3, -19, 7.5],
          [14, -4, 7],
        ];
  k.put(
    g,
    spots.map(([x, y, r], i) => k.part(k.blob(k.jitter(k.ring(x!, y!, r!, r! * 0.84, 8, i), r! * 0.12, i + 3), 0.6), cols[i]!, 0.6)),
  );
  if (v === 1) k.put(g, [k.part(k.ribbon([-12, 4, -12, -1], 2.6, 1), c, 0), k.part(k.ribbon([3, -7, 3, -11], 2.6, 1), c, 0), k.part(k.ribbon([14, 8, 14, 3], 2.6, 1), c, 0)], k.w * 0.7);
});

def('ganggangsullae', '강강술래', ['여섯이 돈다', '달 아래 여덟', '감아 든다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  const dancer = (a: number, r: number, s: number, fill: string): Part[] => {
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    return [
      k.part(k.poly([ca * (r + 9.5 * s) - sa * 6 * s, sa * (r + 9.5 * s) + ca * 6 * s, ca * (r + 9.5 * s) + sa * 6 * s, sa * (r + 9.5 * s) - ca * 6 * s, ca * (r - 2 * s), sa * (r - 2 * s)]), fill, 0),
      k.part(k.disc(ca * (r - 4.5 * s), sa * (r - 4.5 * s), 3.3 * s, 2), P.inkSoft, 0),
    ];
  };
  if (v === 2) {
    const parts: Part[] = [];
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      parts.push(...dancer(1 + t * 8.2, 6 + t * 10.5, 0.62 + t * 0.3, i % 2 ? c : k.darken(c, 0.2)));
    }
    k.put(g, parts);
    return;
  }
  const n = v === 0 ? 6 : 8;
  k.put(g, [k.part(k.annulus(0, 0, v === 0 ? 13 : 14, v === 0 ? 10.6 : 11.8), P.henCream, 0)], k.w * 0.6);
  const parts: Part[] = [];
  for (let i = 0; i < n; i++) parts.push(...dancer((i / n) * TAU - PI / 2, 15, v === 0 ? 1 : 0.86, i % 2 ? c : k.darken(c, 0.2)));
  k.put(g, parts);
  if (v === 1) k.put(g, [k.part(k.disc(0, 0, 6.4, 2, 0.01), P.gardeniaLit, 0.4)], k.w * 0.8);
});

def('geune', '그네', ['그네를 탄다', '빈 그네'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  k.put(g, [k.part(k.bar(-25, -22, 25, -24, 2.6), P.henBrown, 0.3)]);
  k.put(g, [k.part(k.feather(16, -24, 11, 7, 0.6, 0.2), P.jade, 0), k.part(k.feather(-18, -22, 10, 7, 2.3, -0.2), P.jade, 0)], k.w * 0.8);
  const swing = v === 0 ? 0.34 : 0;
  k.at(g, 0, -23, swing, 1, (q) => {
    q.cord(g, [-8, 0, -8, 38], 1.4, P.ochre, false);
    q.cord(g, [8, 0, 8, 38], 1.4, P.ochre, false);
    q.put(g, [q.part(q.box(0, 39, 22, 4.2, 0, 1.5), P.henBrown, 0)]);
    if (v === 0) {
      q.put(g, person(q, 0, 37, 1, c, 0, 'out'));
      q.put(g, [q.part(q.ribbon([-4, 20, -13, 24, -18, 33], 4.4, 1.4, { wobble: 0.3 }), P.cinnabar, 0)], q.w * 0.8);
    }
  });
});

def('juldarigi', '줄다리기', ['팽팽한 줄', '끊어졌다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  const rope = (pts: number[], w: number): void => {
    const path = k.ribbon(pts, w, w, { profile: 'even', wobble: 0.25 });
    k.put(g, [k.part(path, P.ochre, 0.6)]);
    k.clipped(g, path, () => {
      for (let x = -40; x < 40; x += 5.2) k.hair(g, [x, 14, x + 9, -14], 1.2, 1.2, { profile: 'even', smooth: false });
    });
  };
  if (v === 0) {
    k.put(g, [k.part(k.bar(-13, -2, -20, -13, 1.8), P.ochre, 0), k.part(k.bar(-13, 2, -21, 12, 1.8), P.ochre, 0), k.part(k.bar(13, -2, 20, -13, 1.8), P.ochre, 0), k.part(k.bar(13, 2, 21, 12, 1.8), P.ochre, 0)]);
    rope([-27, 1, -9, -1, 9, 1, 27, -1], 9.5);
    k.put(g, [k.part(k.box(0, 0, 6, 13, 0, 2), c, 0), k.part(k.ribbon([0, 6, -2, 15, 2, 24], 5, 2, { wobble: 0.3 }), c, 0)]);
  } else {
    rope([-27, -6, -14, -3, -5, -8], 9.5);
    rope([27, 7, 14, 4, 5, 9], 9.5);
    k.put(g, [k.part(k.ribbon([-4, -10, 1, -15], 2.4, 0.8), P.ochre, 0), k.part(k.ribbon([-3, -6, 3, -6], 2.4, 0.8), P.ochre, 0), k.part(k.ribbon([4, 11, -1, 16], 2.4, 0.8), P.ochre, 0), k.part(k.ribbon([3, 7, -3, 6], 2.4, 0.8), P.ochre, 0)], k.w * 0.7);
    k.put(g, [k.part(k.spark(0, 0, 7.5, 0.3, 0.26), c, 0)], k.w * 0.8);
  }
});

def('biseokchigi', '비석치기', ['돌을 던진다', '쓰러뜨렸다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  const slab = (q: MotifKit): void => {
    q.put(g, [q.part(q.blob([-8, 12, -9, -12, -5, -19, 5, -19, 9, -12, 8, 12], 0.4), P.ash, 1)]);
    q.hair(g, [-3, -11, -4, 2], 1.5, 0.7);
    q.hair(g, [3, -4, 3.5, 6], 1.3, 0.6);
  };
  k.put(g, [k.part(k.box(4, 23, 44, 4.5, 0, 2), P.henBrown, 0)], k.w * 0.85);
  if (v === 0) {
    k.at(g, 12, 8, 0, 1.08, slab);
    k.put(g, [k.part(k.ribbon([-25, -18, -19, -14], 3, 1.2), c, 0), k.part(k.ribbon([-26, -9, -20, -8], 3, 1.2), c, 0)], k.w * 0.75);
    k.put(g, [k.part(k.oval(-10, -8, 7.5, 5, 0.4, 3), P.ashDark, 0.5, P.inkSoft)]);
  } else {
    k.at(g, 9, 13, 1.25, 1.08, slab);
    k.put(g, [k.part(k.oval(-14, 16, 7, 4.6, -0.2, 3), P.ashDark, 0.5, P.inkSoft)]);
    k.put(g, [k.part(k.spark(-5, -3, 9, 0.2, 0.26), c, 0)], k.w * 0.8);
  }
});

aliasMotif('neol', 'neolttwigi');
aliasMotif('ganggang', 'ganggangsullae');
aliasMotif('biseok', 'biseokchigi');
