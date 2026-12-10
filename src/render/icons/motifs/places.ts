/** 곳과 하늘: 길목, 경, 밤하늘에 쓰는 도안. */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { footParts, glints, swirl } from '../parts';
import { motifGroup } from '../registry';

const def = motifGroup('places');
const PI = Math.PI;

/** 봉우리 하나. (x, base) = 밑동 가운데 */
const peak = (k: MotifKit, x: number, base: number, w: number, h: number): Path2D =>
  k.blob([x - w / 2, base, x - w * 0.3, base - h * 0.46, x - w * 0.1, base - h * 0.9, x + w * 0.04, base - h, x + w * 0.2, base - h * 0.68, x + w * 0.36, base - h * 0.36, x + w / 2, base], 0.4);

def('mountain', '안개 두른 세 봉우리', ['세 봉우리', '달 뜬 산', '눈 덮인 산'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.indigoLit;
  const far = k.mix(c, P.ice, 0.45);
  if (v === 1) k.put(g, [k.part(k.disc(13, -15, 11.5, 2, 0.012), P.moon, 0.6)]);
  const left = peak(k, -15, 23, 30, v === 1 ? 26 : 30);
  const right = peak(k, 17, 23, 28, v === 1 ? 20 : 25);
  const mid = peak(k, 0, 23, 36, v === 1 ? 36 : 46);
  k.put(g, [k.part(left, far, 0.8), k.part(right, far, 0.8)]);
  k.put(g, [k.part(mid, c, -1, k.lighten(c, 0.2))]);
  if (v === 2) {
    // 눈은 봉우리 꼭대기에만
    k.clipped(g, mid, () => k.put(g, [k.part(k.poly([-20, -30, 20, -30, 13, -9, 8, -14, 3, -6, -2, -13, -7, -7, -12, -12]), P.ice, 0)], k.w * 0.7));
    k.clipped(g, left, () => k.flat(g, k.poly([-30, -12, -2, -12, -9, 2, -14, -3, -19, 3, -23, -2]), P.ice));
    k.clipped(g, right, () => k.flat(g, k.poly([8, -8, 30, -8, 24, 6, 19, 1, 14, 6]), P.ice));
  } else {
    k.hair(g, [1, -15, -3, -3, 2, 8], 1.4, 0.5, { color: P.ice });
    k.hair(g, [7, -4, 5, 6], 1.2, 0.5, { color: P.ice });
  }
  // 산허리의 안개
  k.put(g, [k.part(k.ribbon([-28, 21, -14, 17.5, 0, 21, 14, 17.5, 28, 21], 5.5, 5.5, { profile: 'swell', wobble: 0.2 }), P.moon, 0)], k.w * 0.8);
});

/** 물결 한 줄. y = 마루 높이 */
function waveRow(g: IconG, k: MotifKit, y: number, shift: number, c: string, bottom: number): void {
  const P = k.P;
  const pts: number[] = [];
  for (let x = -30; x <= 30; x += 5) pts.push(x, y + Math.sin(((x + shift) / 20) * PI * 2) * -4.2 + 2);
  pts.push(30, bottom, -30, bottom);
  const row = k.blob(pts, 0.5);
  k.put(g, [k.part(row, c, 0)]);
  k.clipped(g, row, () => {
    // 마루마다 흰 거품
    for (let x = -40 - shift + 5; x <= 40; x += 20) k.flat(g, swirl(k, x + 1, y + 2.5, 5.2, 1.2, PI * 1.1, 0.8, 2.6, 1.2), P.moon);
  });
}

def('wave', '거품 이는 푸른 물결', ['잔물결', '큰 물결'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.indigoLit;
  if (v === 0) {
    waveRow(g, k, -12, 10, k.mix(c, P.ice, 0.5), 26);
    waveRow(g, k, 0, 0, k.mix(c, P.ice, 0.22), 26);
    waveRow(g, k, 12, 10, c, 26);
    return;
  }
  // 말려 올라가는 큰 물결 하나
  const body = k.blob([-29, 25, -27, 8, -18, -8, -4, -20, 11, -21, 21, -12, 21, -2, 13, 2, 9, -4, 12, -9, 5, -10, -2, -2, 0, 10, 12, 17, 29, 19, 29, 25], 0.5);
  k.put(g, [k.part(body, c, 0.9)]);
  k.put(g, [k.part(swirl(k, 12, -8, 11, 2.5, PI * 1.05, 1.15, 5, 2), P.moon, 0)], k.w * 0.8);
  k.put(g, [k.part(k.disc(26, -19, 2.6, 2), P.moon, 0), k.part(k.disc(27, -9, 2, 3), P.moon, 0), k.part(k.disc(20, -25, 1.9, 4), P.moon, 0)], k.w * 0.75);
  k.hair(g, [-20, 12, -15, -2, -5, -12], 1.6, 0.6, { color: P.ice });
  k.hair(g, [-10, 17, -8, 6], 1.4, 0.6, { color: P.ice });
});

/** 구름 한 덩이. 원점 = 가운데. 머리는 왼쪽, 꼬리는 오른쪽 */
function cloud(g: IconG, k: MotifKit, c: string): void {
  const body = k.blob([-24, 4, -22, -7, -12, -9, -9, -18, 3, -20, 9, -11, 18, -11, 23, -3, 18, 5, 29, 9, 11, 13, -13, 13], 0.5);
  k.put(g, [k.part(body, c, 0.9)]);
  // 구름무늬의 감긴 속
  k.clipped(g, body, () => k.flat(g, swirl(k, -7, -3, 8.5, 1.5, PI * 0.1, 1.1, 2.6, 1.3), k.mix(c, k.P.indigoLit, 0.4)));
  k.hair(g, [7, -4, 13, -5.5, 17, -2], 1.3, 0.6, { color: k.mix(c, k.P.indigoLit, 0.4) });
}

def('cloud', '꼬리를 끄는 구름 한 덩이', ['한 덩이', '흘러간다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  if (v === 0) k.at(g, -2, 3, 0, 1.02, (q) => cloud(g, q, c));
  else {
    k.put(g, [k.part(k.ribbon([-29, -20, -17, -21, -6, -19], 2.6, 1.2), c, 0), k.part(k.ribbon([-27, 17, -15, 19, -2, 18], 2.6, 1.2), c, 0)], k.w * 0.75);
    k.at(g, 7, -11, 0, 0.66, (q) => cloud(g, q, c));
    k.at(g, -6, 12, 0, 0.72, (q) => cloud(g, q, k.mix(c, P.indigoLit, 0.18)), true);
  }
});

def('star', '네 끝이 뾰족한 별', ['별 하나', '북두칠성', '별 무리'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  if (v === 0) {
    k.put(g, [k.part(k.spark(-2, 1, 24, 0.12, 0.24), c, 0.8)]);
    k.put(g, [k.part(k.spark(19, -19, 7, 0, 0.26), c, 0), k.part(k.spark(-21, 20, 5, 0, 0.26), c, 0)], k.w * 0.8);
  } else if (v === 1) {
    const at = [-25, -9, -15, -15, -5, -10, 4, -2, 7, 13, 22, 14, 24, -2];
    k.cord(g, [...at, 4, -2], 1.6, P.shade, false);
    const stars: Part[] = [];
    for (let i = 0; i < at.length; i += 2) stars.push(k.part(k.spark(at[i]!, at[i + 1]!, i === 12 ? 7.5 : 5.6, 0, 0.3), c, 0));
    k.put(g, stars, k.w * 0.85);
  } else {
    const stars: Part[] = [];
    for (const [x, y, r] of [[-14, -12, 11], [13, -17, 7], [15, 7, 12.5], [-9, 15, 8], [-25, 4, 4.5], [2, -2, 4]]) stars.push(k.part(k.spark(x!, y!, r!, x! * 0.02, 0.26), c, r! > 10 ? 0.5 : 0));
    k.put(g, stars, k.w * 0.9);
  }
});

def('sunegg', '해처럼 떠오르는 알', ['떠오른다', '금이 갔다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.dawn;
  const rays: Part[] = [];
  const n = v === 0 ? 7 : 10;
  for (let i = 0; i < n; i++) {
    const a = v === 0 ? PI + ((i + 0.5) / n) * PI : (i / n) * PI * 2 + 0.3;
    const cx = Math.cos(a);
    const sy = Math.sin(a);
    const y0 = v === 0 ? 6 : 0;
    rays.push(k.part(k.ribbon([cx * 19, y0 + sy * 23, cx * 28, y0 + sy * (v === 0 ? 31 : 29)], 4.6, 1.4), P.persimmon, 0));
  }
  k.put(g, rays, k.w * 0.8);
  if (v === 0) {
    k.put(g, [k.part(k.egg(0, 6, 31, 40, 0.24, 0), c, 1, P.persimmon)]);
    k.hair(g, [-8, -6, -10, 2], 2.6, 0.9, { color: P.dawnHot });
    // 땅금
    const ground = k.blob([-30, 15, -15, 11.5, 0, 13, 15, 11.5, 30, 15, 30, 27, -30, 27], 0.45);
    k.put(g, [k.part(ground, P.indigo, -0.6, P.indigoLit)]);
  } else {
    const egg = k.egg(0, 0, 32, 41, 0.24, 0.06);
    k.put(g, [k.part(egg, c, 1, P.persimmon)]);
    // 금 사이로 빛이 샌다
    k.clipped(g, egg, () => k.flat(g, k.poly([-18, -4, -9, 1, -4, -6, 2, 3, 8, -5, 13, 1, 19, -4, 13, 6, 8, 0, 2, 9, -4, -1, -9, 6]), P.dawnHot));
    k.stroke(g, [-17, -4, -9, 1, -4, -6, 2, 3, 8, -5, 13, 1, 18, -4], 1.7, 1.4, { profile: 'even', smooth: false });
  }
});

def('gate', '기와지붕 얹은 길목의 문', ['닫혔다', '열렸다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.ochre;
  // 문턱
  k.put(g, [k.part(k.box(0, 25.5, 50, 4.6, 0, 1.5), P.ash, 0)]);
  if (v === 0) {
    k.put(g, [k.part(k.box(-8.2, 8, 16, 31), c, 0.7), k.part(k.box(8.2, 8, 16, 31), c, 0.7)]);
    k.put(g, [k.part(k.annulus(-3.6, 9, 3, 1.3), P.ashDark, 0), k.part(k.annulus(3.6, 9, 3, 1.3), P.ashDark, 0)], k.w * 0.7);
    if (k.fine) for (const y of [-2, 20]) for (const x of [-12, -6, 6, 12]) k.dot(g, x, y, 1, P.ashDark);
  } else {
    const hole = k.box(0, 8, 32, 31);
    k.put(g, [k.part(hole, P.indigo, 0)]);
    // 문 너머로 이어지는 길
    k.clipped(g, hole, () => k.flat(g, k.poly([-9, 24, 9, 24, 2.5, 2, -1.5, 2]), P.paperAged));
    k.put(g, [k.part(k.poly([-16, -7.5, -10, -4, -10, 21, -16, 23.5]), c, 0), k.part(k.poly([16, -7.5, 10, -4, 10, 21, 16, 23.5]), c, 0)], k.w * 0.85);
  }
  k.put(g, [k.part(k.box(-18.5, 9, 5, 33, 0, 1), P.henBrown, 0.4), k.part(k.box(18.5, 9, 5, 33, 0, 1), P.henBrown, 0.4), k.part(k.box(0, -7.5, 44, 5, 0, 1), P.henBrown, 0)]);
  // 기와지붕
  const roof = k.blob([-30, -11, -25, -15, -13, -21, 0, -23.5, 13, -21, 25, -15, 30, -11, 22, -9.5, 0, -10.5, -22, -9.5], 0.45);
  k.put(g, [k.part(roof, P.ashDark, -0.8, P.ash)]);
  k.clipped(g, roof, () => {
    for (const x of [-18, -9, 0, 9, 18]) k.hair(g, [x * 0.8, -24, x * 1.08, -9], 1.1, 1.1, { profile: 'even' });
  });
});

def('bridge', '무지개처럼 굽은 돌다리', ['돌다리', '징검다리'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.ash;
  const water = k.mix(P.indigoLit, P.ice, 0.2);
  if (v === 0) {
    k.put(g, [k.part(k.ribbon([-29, 20, -15, 17, 0, 20, 15, 17, 29, 20], 6, 6, { profile: 'even', wobble: 0.2 }), water, 0)], k.w * 0.8);
    const arch = k.blob([-30, 8, -16, -8, 0, -13, 16, -8, 30, 8, 30, 16, 18, 16, 11, 3, 0, -2, -11, 3, -18, 16, -30, 16], 0.42);
    k.put(g, [k.part(arch, c, 0.8)]);
    k.clipped(g, arch, () => {
      // 무지개돌의 이음
      for (const a of [-1.15, -0.6, 0, 0.6, 1.15]) k.hair(g, [Math.sin(a) * 9, 12 - Math.cos(a) * 12, Math.sin(a) * 22, 12 - Math.cos(a) * 26], 1.2, 1.2, { profile: 'even' });
    });
    k.put(g, [k.part(k.box(-22, -6.5, 4, 7, -0.5, 1), c, 0), k.part(k.box(22, -6.5, 4, 7, 0.5, 1), c, 0), k.part(k.box(0, -16, 4, 7, 0, 1), c, 0)], k.w * 0.8);
    return;
  }
  k.put(g, [k.part(k.ribbon([-30, -14, -12, -18, 6, -13, 29, -17], 5, 5, { profile: 'even', wobble: 0.2 }), water, 0), k.part(k.ribbon([-29, 19, -8, 22, 10, 18, 30, 21], 5, 5, { profile: 'even', wobble: 0.2 }), water, 0)], k.w * 0.8);
  for (const [x, y, rx, ry] of [[-19, 9, 9, 5.5], [-4, 0, 8, 5], [9, -6, 7, 4.4], [21, -11, 5.8, 3.6]]) k.put(g, [k.part(k.oval(x!, y!, rx!, ry!, -0.15, x!), c, 0.6)]);
});

/** 밤손님 발자국(발바닥 하나에 발가락 넷). 원점 = 발바닥 */
function pawParts(k: MotifKit, x: number, y: number, s: number, rot: number, c: string): Part[] {
  const p = (px: number, py: number): number[] => k.place([px, py], x, y, rot, s);
  const pad = p(0, 2);
  const out: Part[] = [k.part(k.oval(pad[0]!, pad[1]!, 6.4 * s, 5.2 * s, rot, 2), c, 0)];
  for (const [tx, ty, r] of [[-7.5, -5, 2.7], [-2.8, -9.5, 2.9], [2.8, -9.5, 2.9], [7.5, -5, 2.7]]) {
    const q = p(tx!, ty!);
    out.push(k.part(k.disc(q[0]!, q[1]!, r! * s, tx!), c, 0));
  }
  return out;
}

def('trail', '멀어지는 발자국 한 줄', ['밤손님이 지나갔다', '닭이 지나갔다'], (g, v, tint, k) => {
  const P = k.P;
  if (v === 0) {
    const c = tint ?? P.celadon;
    k.put(g, pawParts(k, -15, 18, 1.12, 0.35, c));
    k.put(g, pawParts(k, 5, 2, 0.92, 0.55, c));
    k.put(g, pawParts(k, 19, -16, 0.72, 0.7, c));
  } else {
    const c = tint ?? P.cinnabar;
    k.put(g, footParts(k, -16, 20, 0.74, 0.3, c));
    k.put(g, footParts(k, 4, 6, 0.6, 0.75, c));
    k.put(g, footParts(k, 15, -13, 0.48, 0.45, c));
  }
});

def('den', '풀이 난 굴 어귀', ['굴 어귀', '불 켠 굴'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.paperShade;
  const mound = k.blob([-29, 24, -24, 4, -12, -13, 4, -18, 18, -9, 27, 8, 29, 24], 0.5);
  k.put(g, [k.part(mound, c, 1)]);
  const hole = k.blob([-12, 24, -12, 8, -5, -2, 5, -2, 12, 8, 12, 24], 0.5);
  k.put(g, [k.part(hole, v === 0 ? P.inkSoft : P.indigo, 0)], k.w * 0.85);
  if (v === 0) {
    k.dot(g, -4, 9, 2.2, P.celadon);
    k.dot(g, 4, 9, 2.2, P.celadon);
  } else {
    // 안에 도깨비불 하나
    k.clipped(g, hole, () => k.flat(g, k.oval(0, 20, 11, 9), k.mix(P.indigoLit, P.wisp, 0.3)));
    k.put(g, [k.part(k.flame(0, 22, 12, 19, 0.55), P.wisp, 0), k.part(k.flame(0.6, 21, 6, 10, 0.4), k.lighten(P.wisp, 0.75), 0)], k.w * 0.75);
  }
  // 풀
  k.put(g, [k.part(k.ribbon([-20, 2, -24, -8], 3.4, 0.8), P.jade, 0), k.part(k.ribbon([-17, 0, -16, -11], 3.4, 0.8), P.jade, 0), k.part(k.ribbon([17, -9, 23, -18], 3.4, 0.8), P.jade, 0), k.part(k.ribbon([20, -5, 28, -9], 3.4, 0.8), P.jade, 0)], k.w * 0.75);
  k.hair(g, [-22, 16, -19, 12, -16, 16], 1.2, 0.6);
  k.hair(g, [16, 14, 19, 10, 22, 14], 1.2, 0.6);
});

/** 장승 하나. 원점 = 가운데. hat = 모자 쓴 쪽(대장군) */
function jangseung(g: IconG, k: MotifKit, c: string, hat: boolean): void {
  const P = k.P;
  const post = k.blob([-9, 29, -10, -14, -8, -24, 0, -27, 8, -24, 10, -14, 9, 29], 0.35);
  if (hat) k.put(g, [k.part(k.box(0, -27, 11, 7, 0, 1.5), P.ashDark, 0), k.part(k.box(0, -23, 25, 3.6, 0, 1.2), P.ashDark, 0)]);
  else k.put(g, [k.part(k.disc(0, -28.5, 3.6, 2), P.ashDark, 0)]);
  k.put(g, [k.part(post, c, 1)]);
  k.clipped(g, post, () => k.flat(g, k.box(0, 20, 9.5, 20, 0, 1), P.paperLit));
  // 얼굴: 퉁방울눈, 주먹코, 드러난 이
  k.put(g, [k.part(k.disc(-4.4, -14, 3.9, 2), P.paperLit, 0), k.part(k.disc(4.4, -14, 3.9, 5), P.paperLit, 0)], k.w * 0.6);
  k.dot(g, -4.4, -14, 1.7);
  k.dot(g, 4.4, -14, 1.7);
  k.stroke(g, [-8.5, -19, -4, -20.5, -1, -18.5], 1.9, 1);
  k.stroke(g, [8.5, -19, 4, -20.5, 1, -18.5], 1.9, 1);
  k.put(g, [k.part(k.blob([-2.2, -11, 2.2, -11, 3.6, -5.5, 0, -3.6, -3.6, -5.5], 0.5), k.lighten(c, 0.25), 0)], k.w * 0.6);
  k.put(g, [k.part(k.box(0, 1.5, 13, 5, 0, 1.5), P.paperLit, 0)], k.w * 0.6);
  for (const x of [-3.2, 0, 3.2]) k.hair(g, [x, -1, x, 4], 1, 1, { profile: 'even' });
  k.hair(g, [0, 13, 0.4, 18, -0.3, 23, 0.3, 27], 1.8, 1.2, { profile: 'even', smooth: false, wobble: 0.6 });
}

def('jangseung', '이를 드러낸 나무 장승', ['대장군', '한 쌍'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.henBrown;
  if (v === 0) {
    k.at(g, 0, 0, 0, 1, (q) => jangseung(g, q, c, true));
    glints(g, k, [-21, -8, 3.4, 21, 6, 2.8], P.celadon);
  } else {
    k.at(g, -12, 1, -0.05, 0.9, (q) => jangseung(g, q, c, true));
    k.at(g, 13, 4, 0.06, 0.8, (q) => jangseung(g, q, k.mix(c, P.ochre, 0.5), false));
  }
});
