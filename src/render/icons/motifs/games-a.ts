/**
 * 놀이 (앞 열둘). 재주는 놀이에서 이름을 따온다 — 도안도 그 놀이의 물건이다.
 * tint 는 그 재주의 기운 색을 받는 자리(불, 천, 깃)를 물들인다.
 */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { fire, glints, person } from '../parts';
import { aliasMotif, motifGroup } from '../registry';

const def = motifGroup('games');
const PI = Math.PI;
const TAU = PI * 2;

/** 쥐불 깡통. 원점 = 깡통 가운데 */
function fireCan(g: IconG, k: MotifKit, c: string): void {
  const P = k.P;
  fire(g, k, 0, -5, 11, 14, c, 0.5);
  k.put(g, [k.part(k.box(0, 1, 13, 14, 0, 2), P.ash, 0.7)]);
  k.dot(g, -3, -1, 1.7, c);
  k.dot(g, 3, 0.5, 1.7, c);
  k.dot(g, -1.5, 4.5, 1.7, c);
}

def('jwibul', '불 깡통을 돌리는 쥐불놀이', ['한 바퀴', '크게 돌린다', '깡통 둘'], (g, v, tint, k) => {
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
  k.at(g, 13, -7, 0.7, 1.08, (q) => fireCan(g, q, c));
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

def('jegi', '종이 술을 단 제기', ['제기 하나', '찬다', '둘'], (g, v, tint, k) => {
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
  // 가운데 꼭지는 쪽빛: 밤손님의 재주 그림이라 닭의 붉은빛을 쓰지 않는다
  k.put(g, [k.part(k.oval(0, -7, 9.5, 3.4), c, 0), k.part(k.oval(0, -7, 4, 1.5), P.indigo, 0)], k.w * 0.5);
  k.hair(g, [-11.5, 3, 0, 5.5, 11.5, 3], 1.5, 1.2, { profile: 'swell' });
}

def('paengi', '채로 쳐서 돌리는 팽이', ['팽이 하나', '팽이채', '맞붙는다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  if (v === 0) {
    k.at(g, 0, -5, 0.1, 1.3, (q) => top(g, q, c));
    k.put(g, [k.part(k.sector(0, 16, 14, 17, PI * 0.15, PI * 0.85), c, 0)], k.w * 0.75);
  } else if (v === 1) {
    k.put(g, [k.part(k.bar(25, -24, 8, -14, 1.9), P.ochre, 0), k.part(k.ribbon([9, -14, 0, -18, -9, -12, -17, -17], 4, 2, { wobble: 0.3, profile: 'even' }), c, 0)]);
    k.at(g, -2, 6, 0.12, 1.12, (q) => top(g, q, c));
  } else {
    k.at(g, -11, 3, -0.2, 0.86, (q) => top(g, q, c));
    k.at(g, 12, 4, 0.22, 0.8, (q) => top(g, q, P.indigoLit));
    k.put(g, [k.part(k.spark(1, -15, 7.5, 0.2, 0.26), P.gardeniaLit, 0)], k.w * 0.8);
  }
});

def('yeon', '얼레에 감긴 연줄과 연', ['얼레와 연', '연줄을 당긴다'], (g, v, tint, k) => {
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

def('neolttwigi', '짚단에 걸친 널뛰기 널', ['뛰어오른다', '널과 짚단'], (g, v, tint, k) => {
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
    k.put(g, person(k, 17, -5, 0.72, P.indigoLit, 0.1, 'up'));
    k.put(g, [k.part(k.ribbon([13, 3, 12, -2], 2.6, 1), c, 0), k.part(k.ribbon([21, 4, 22, -1], 2.6, 1), c, 0)], k.w * 0.7);
  } else {
    k.put(g, [k.part(k.spark(-21, -1, 8.5, 0.2, 0.26), c, 0), k.part(k.ribbon([19, 1, 22, -9], 3, 1.2), c, 0), k.part(k.ribbon([12, 3, 12, -6], 3, 1.2), c, 0)], k.w * 0.8);
  }
});

def('tuho', '병에 화살을 던지는 투호', ['꽂혔다', '던진다'], (g, v, tint, k) => {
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
  } else dart(12, -3, 0.7, 22);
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

def('ttakji', '종이를 접어 만든 딱지', ['한 장', '내리친다', '세 장'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.celadon;
  if (v === 0) k.at(g, 0, 0, 0.2, 1, (q) => ttakji(g, q, c, 18.5));
  else if (v === 1) {
    k.at(g, 5, 12, 0.1, 1, (q) => ttakji(g, q, P.indigoLit, 12));
    k.at(g, -6, -9, -0.5, 1, (q) => ttakji(g, q, c, 13));
    k.put(g, [k.part(k.spark(15, -6, 7.5, 0.2, 0.26), P.gardeniaLit, 0)], k.w * 0.8);
  } else {
    k.at(g, 7, 8, 0.4, 1, (q) => ttakji(g, q, P.indigoLit, 12));
    k.at(g, -8, 2, -0.3, 1, (q) => ttakji(g, q, P.gardenia, 12));
    k.at(g, 3, -8, 0.1, 1, (q) => ttakji(g, q, c, 12));
  }
});

def('gonggi', '공깃돌 다섯 알', ['다섯 알', '던져 올린다'], (g, v, tint, k) => {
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

def('ganggangsullae', '손을 잡고 도는 사람들', ['손을 잡았다', '달 아래', '둥글게 돈다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  const other = k.mix(c, P.indigoLit, 0.32);
  if (v === 2) {
    // 위에서 본 원무: 치마가 꽃잎처럼 돈다
    const dancer = (a: number, r: number, fill: string): Part[] => {
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      return [
        k.part(k.poly([ca * (r + 10) - sa * 6.6, sa * (r + 10) + ca * 6.6, ca * (r + 10) + sa * 6.6, sa * (r + 10) - ca * 6.6, ca * (r - 2), sa * (r - 2)]), fill, 0),
        k.part(k.disc(ca * (r - 4.5), sa * (r - 4.5), 3.5, 2), P.ashDark, 0),
      ];
    };
    k.put(g, [k.part(k.annulus(0, 0, 13.6, 11), P.henCream, 0)], k.w * 0.6);
    const parts: Part[] = [];
    for (let i = 0; i < 6; i++) parts.push(...dancer((i / 6) * TAU - PI / 2, 15.5, i % 2 ? c : other));
    k.put(g, parts);
    return;
  }
  if (v === 1) k.put(g, [k.part(k.disc(0, -13, 14.5, 2, 0.012), P.gardeniaLit, 0.6)]);
  const s = v === 0 ? 0.96 : 0.84;
  const y = v === 0 ? 17 : 26;
  const gap = v === 0 ? 15.5 : 14.5;
  k.put(g, [...person(k, -gap, y, s, other, -0.06, 'out'), ...person(k, gap, y, s, other, 0.06, 'out')]);
  k.put(g, person(k, 0, y + 1, s * 1.04, c, 0, 'out'));
});

def('geune', '나뭇가지에 맨 그네', ['그네를 탄다', '빈 그네'], (g, v, tint, k) => {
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
      q.put(g, [q.part(q.ribbon([-4, 20, -13, 24, -18, 33], 4.4, 1.4, { wobble: 0.3 }), P.indigoLit, 0)], q.w * 0.8);
    } else {
      // 누가 두고 간 댕기
      q.put(g, [q.part(q.ribbon([8, 22, 13, 28, 11, 36], 4.4, 1.6, { wobble: 0.3 }), c, 0), q.part(q.ribbon([8, 22, 17, 24, 21, 31], 4.4, 1.6, { wobble: 0.3 }), c, 0), q.part(q.box(8, 21, 6, 5, 0, 2), c, 0)], q.w * 0.8);
    }
  });
});

def('juldarigi', '양쪽에서 당기는 굵은 줄', ['팽팽한 줄', '끊어졌다'], (g, v, tint, k) => {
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

def('biseokchigi', '세운 비석과 던지는 돌', ['돌을 던진다', '쓰러뜨렸다'], (g, v, tint, k) => {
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
