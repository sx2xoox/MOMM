/** 서리의 기운. 흰 푸른빛 얼음, 쪽빛 그늘. */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { glints } from '../parts';
import { motifGroup } from '../registry';

const def = motifGroup('frost');
const PI = Math.PI;

def('icicle', '처마 끝에 달린 고드름', ['처마 끝 셋', '긴 것 하나', '넷이 녹는다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.ice;
  const set: number[][] =
    v === 0
      ? [
          [-16, 13, 26],
          [0, 16, 45],
          [16, 13, 33],
        ]
      : v === 1
        ? [[0, 23, 46]]
        : [
            [-19, 10, 22],
            [-6.5, 11, 36],
            [6.5, 11, 28],
            [19, 10, 40],
          ];
  k.put(
    g,
    set.map(([x, w, len]) => k.part(k.poly([x! - w! / 2, -19, x! + w! / 2, -19, x! + w! * 0.14, -19 + len! * 0.55, x! + 0.6, -19 + len!, x! - w! * 0.22, -19 + len! * 0.5]), c, 0.7)),
  );
  for (const [x, w, len] of set) k.hair(g, [x! - w! * 0.2, -15, x! - w! * 0.08, -19 + len! * 0.42], 1.6, 0.6, { color: P.white });
  // 눈 쌓인 처마 끝
  k.put(g, [k.part(k.box(0, -20.5, 53, 7, 0, 2), P.indigoLit, 0.5), k.part(k.blob([-27, -24, -15, -28, -1, -26.5, 12, -28.5, 27, -24, 21, -22, -21, -22], 0.5), P.white, 0)]);
  if (v === 2) k.put(g, [k.part(k.drop(-6.5, 23, 2.2, 5.5, -PI / 2), c, 0), k.part(k.drop(6.5, 17, 1.9, 5, -PI / 2), c, 0)], k.w * 0.8);
});

/** 눈 결정. style 0 = 가지 달린 것, 1 = 판 모양 */
function flake(g: IconG, k: MotifKit, c: string, r: number, style: number): void {
  const parts: Part[] = [];
  for (let i = 0; i < 6; i++) {
    const a = -PI / 2 + (i * PI) / 3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    parts.push(k.part(k.bar(0, 0, ca * r, sa * r, r * 0.09), c, 0));
    if (style === 0) {
      parts.push(k.part(k.box(ca * r * 0.97, sa * r * 0.97, r * 0.3, r * 0.3, a + PI / 4), c, 0));
      for (const s of [-1, 1]) {
        const b = a + s * 1.0;
        parts.push(k.part(k.bar(ca * r * 0.5, sa * r * 0.5, ca * r * 0.5 + Math.cos(b) * r * 0.3, sa * r * 0.5 + Math.sin(b) * r * 0.3, r * 0.075), c, 0));
      }
    } else {
      parts.push(k.part(k.disc(ca * r * 0.98, sa * r * 0.98, r * 0.15, i), c, 0));
    }
  }
  if (style === 1) parts.push(k.part(k.star(0, 0, r * 0.62, 3, 1, -PI / 2), c, 0.7));
  k.put(g, parts);
  k.flat(g, style === 1 ? k.star(0, 0, r * 0.3, 3, 1, 0) : k.disc(0, 0, r * 0.16), k.P.white);
}

def('snowflake', '여섯 가지 뻗은 눈 결정', ['가지 결정', '판 결정', '세 송이'], (g, v, tint, k) => {
  const c = tint ?? k.P.ice;
  if (v === 0) flake(g, k, c, 24.5, 0);
  else if (v === 1) flake(g, k, c, 24, 1);
  else {
    k.at(g, -9, -9, 0.2, 1, (q) => flake(g, q, c, 14.5, 0));
    k.at(g, 13, 8, 0, 1, (q) => flake(g, q, c, 11.5, 1));
    k.at(g, -9, 17, 0.5, 1, (q) => flake(g, q, c, 7.5, 1));
  }
});

/** 얼어붙은 잎 한 장: 왼쪽 아래 꼭지에서 오른쪽 위로. 잎맥은 흰 서리 */
function frozenLeaf(g: IconG, k: MotifKit, c: string, drip: boolean): void {
  const P = k.P;
  if (drip) k.put(g, [k.part(k.poly([3, 9, 10, 3, 8.5, 20]), c, 0), k.part(k.poly([13, -1, 19, -7, 19, 8]), c, 0)], k.w * 0.85);
  k.put(g, [k.part(k.bar(-19, 16, -26, 23, 1.7), P.henBrown, 0), k.part(k.feather(-21, 18, 52, 32, -0.74, 0.1), c, 1.1)]);
  const vein = { color: P.white };
  k.hair(g, [-20, 17, -5, 3, 15, -17], 2.4, 1, vein);
  k.hair(g, [-10, 8, -11.5, -3], 1.6, 0.7, vein);
  k.hair(g, [-3.5, 1.5, 7.5, 3], 1.6, 0.7, vein);
  k.hair(g, [3, -4.5, 1.5, -14.5], 1.6, 0.7, vein);
  k.hair(g, [8.5, -10, 17.5, -8], 1.4, 0.6, vein);
}

def('frozenleaf', '서리 맞아 하얗게 언 잎', ['한 장', '두 장', '얼음에 갇힌'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.ice;
  if (v === 0) {
    frozenLeaf(g, k, c, true);
    glints(g, k, [-14, -15, 3.6, 20, 16, 2.6], P.white);
  } else if (v === 1) {
    k.at(g, 5, -3, -0.75, 0.8, (q) => frozenLeaf(g, q, c, false));
    k.at(g, -1, 4, 0.2, 0.86, (q) => frozenLeaf(g, q, c, true));
  } else {
    const block = k.poly([-19, -17, 3, -25, 22, -13, 20, 13, 0, 25, -22, 12]);
    k.put(g, [k.part(block, c, 1.2)]);
    k.clipped(g, block, () => {
      k.flat(g, k.feather(-12, 13, 31, 19, -0.8, 0.1), k.mix(c, P.indigoLit, 0.5));
      k.hair(g, [-12, 13, 0, 0, 9, -11], 1.5, 0.7, { color: c });
    });
    k.hair(g, [-15, -13, 2, -20], 2, 0.8, { color: P.white });
    k.hair(g, [-17, -8, -18, 6], 2, 0.8, { color: P.white });
  }
});

/** 입김 한 덩이: 왼쪽 아래에서 불어 오른쪽 위에 뭉친다 */
function puff(g: IconG, k: MotifKit, c: string): void {
  const line = k.mix(c, k.P.indigoLit, 0.6);
  k.put(g, [
    k.part(k.disc(-19, 19, 3.6, 1), c, 0),
    k.part(k.disc(-11.5, 12, 6.2, 2), c, 0),
    k.part(k.disc(-2, 4, 9.2, 3), c, 0),
    k.part(k.disc(-5, -10, 9.5, 4), c, 0),
    k.part(k.disc(17.5, 6, 7.5, 6), c, 0),
    k.part(k.disc(9, -8, 13.5, 5), c, 1),
  ]);
  k.hair(g, [17, -7, 12, -14, 4, -11, 4.5, -3.5, 11, -2], 2.2, 0.9, { color: line });
  k.hair(g, [-9, -10, -5, -13.5, -1, -9.5], 1.7, 0.7, { color: line });
  k.hair(g, [-6, 5, -2, 1.5, 2, 4.5], 1.7, 0.7, { color: line });
}

def('frostbreath', '찬 공기에 뭉친 입김', ['한 덩이', '두 덩이', '얼음 가루'], (g, v, tint, k) => {
  const c = tint ?? k.P.ice;
  if (v === 1) {
    k.at(g, 6, -7, 0, 0.74, (q) => puff(g, q, c));
    k.at(g, -7, 10, 0.2, 0.6, (q) => puff(g, q, c));
    return;
  }
  k.at(g, 0, 1, 0, 1.08, (q) => puff(g, q, c));
  if (v === 2) k.put(g, [k.part(k.box(-17, -16, 7, 7, PI / 4), c, 0), k.part(k.box(19, 19, 6, 6, PI / 4), c, 0), k.part(k.box(4, 20, 4.4, 4.4, PI / 4), c, 0)], k.w * 0.8);
});

/** 얼음 방울: 추 대신 고드름이 달렸다 */
function iceBell(g: IconG, k: MotifKit, c: string): void {
  const P = k.P;
  k.put(g, [k.part(k.annulus(0, -21.5, 4.8, 2), P.indigoLit, 0)], k.w * 0.8);
  k.put(g, [k.part(k.poly([-3.8, 12, 3.8, 12, 0.5, 27]), c, 0)]);
  const body = k.blob([-7, -17.5, 7, -17.5, 12.5, -6, 14.5, 5, 20, 12, 0, 15, -20, 12, -14.5, 5, -12.5, -6], 0.5);
  k.put(g, [k.part(body, c, 1.1)]);
  k.clipped(g, body, () => k.flat(g, k.box(0, 6.2, 46, 3.4), P.white));
  k.hair(g, [-6, -12, -8.5, -3, -9.5, 2], 2, 0.8, { color: P.white });
}

def('icebell', '얼음으로 빚은 작은 방울', ['고요히', '울린다', '둘'], (g, v, tint, k) => {
  const c = tint ?? k.P.ice;
  if (v === 0) iceBell(g, k, c);
  else if (v === 1) {
    k.at(g, -2, 0, 0.3, 0.98, (q) => iceBell(g, q, c));
    k.put(g, [k.part(k.ribbon([16, -17, 22.5, -8, 22, 2], 4, 1.6, { profile: 'swell' }), c, 0), k.part(k.ribbon([-21, 2, -25, 10, -22, 19], 4, 1.6, { profile: 'swell' }), c, 0)], k.w * 0.8);
  } else {
    k.at(g, -11, -3, -0.12, 0.72, (q) => iceBell(g, q, c));
    k.at(g, 12, 5, 0.15, 0.66, (q) => iceBell(g, q, c));
  }
});

def('snowman', '갓을 쓴 두 덩이 눈사람', ['갓 쓴', '목도리 두른', '녹는다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? k.mix(P.ice, P.white, 0.55);
  const twig = (s: number): void => {
    k.cord(g, [10 * s, -1, 22 * s, -9], 1.7, P.henBrown, false);
    k.cord(g, [17 * s, -5.6, 19 * s, -12], 1.3, P.henBrown, false);
  };
  if (v === 2) {
    k.put(g, [k.part(k.oval(0, 19, 24, 5.5, 0, 3), P.indigoLit, 0)], k.w * 0.8);
    k.put(g, [k.part(k.blob([-17, 18, -13, 7, -3, 3, 9, 5, 16, 11, 17, 18, 0, 21], 0.55), c, 0.9), k.part(k.oval(-1, -1, 9, 7.5, -0.15, 5), c, 0.6)]);
    k.dot(g, -4.5, -2, 1.5);
    k.dot(g, 2, -2.6, 1.5);
    k.cord(g, [13, 14, 24, 9], 1.7, P.henBrown, false);
    k.at(g, -6, -9, -0.5, 0.9, (q) => gat(g, q));
    return;
  }
  twig(-1);
  twig(1);
  k.put(g, [k.part(k.disc(0, 12, 14.5, 2), c, 1), k.part(k.disc(0, -7, 10.5, 5), c, 0.8)]);
  k.dot(g, -3.6, -8.5, 1.6);
  k.dot(g, 3.6, -8.5, 1.6);
  if (k.fine) {
    k.dot(g, 0, 8, 1.5);
    k.dot(g, 0, 14.5, 1.5);
  }
  if (v === 0) k.at(g, 0, -15, 0, 1, (q) => gat(g, q));
  else k.put(g, [k.part(k.box(0, 1.5, 19, 5.5, 0, 2.5), P.indigoLit, 0), k.part(k.box(8, 7, 5.5, 11, -0.25, 2), P.indigoLit, 0)]);
});

/** 갓. 원점 = 챙 가운데 */
function gat(g: IconG, k: MotifKit): void {
  const P = k.P;
  k.put(g, [k.part(k.trap(0, -5.5, 9, 11.5, 9), P.inkSoft, 0), k.part(k.oval(0, 0, 15.5, 3.3), P.inkSoft, 0)]);
  k.hair(g, [-5.2, -2.6, 0, -1.8, 5.2, -2.6], 1.3, 1.1, { color: P.ash, profile: 'even' });
  k.hair(g, [-12, 0.2, 0, 1.6, 12, 0.2], 1, 0.8, { color: P.ash, profile: 'even' });
}

def('thinice', '금이 간 살얼음 한 판', ['금이 간다', '조각이 뜬다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.ice;
  k.put(g, [k.part(k.oval(0, 3, 26, 18.5, 0, 2), P.indigoLit, 0)]);
  const shards: number[][] =
    v === 0
      ? [
          [-21, -1, -9, -11, 0, -2, -10, 6],
          [-5, -13, 12, -12, 20, -3, 4, -1],
          [-8, 10, 1, 2, 17, 1, 21, 8, 6, 16],
          [-20, 4, -12, 9, -16, 14],
        ]
      : [
          [-13, -6, 4, -13, 17, -2, 8, 11, -9, 8],
          [-21, 9, -14, 13, -19, 16],
          [15, 12, 21, 9, 20, 15],
        ];
  k.put(
    g,
    shards.map((p) => k.part(k.poly(p), c, 0.6)),
    k.w * 0.85,
  );
  if (v === 0) {
    k.hair(g, [-15, -2, -9, -7], 1.6, 0.6, { color: P.white });
    k.hair(g, [1, -9, 11, -9], 1.6, 0.6, { color: P.white });
    k.hair(g, [0, 8, 9, 5], 1.6, 0.6, { color: P.white });
  } else {
    k.hair(g, [-7, -4, 3, -9], 2, 0.7, { color: P.white });
    k.hair(g, [-14, 16, -2, 19, 10, 17], 1.5, 0.6, { color: c });
  }
});
