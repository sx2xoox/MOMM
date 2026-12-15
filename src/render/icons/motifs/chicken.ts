/** 닭의 것. 더운 색은 닭의 색이다. 주울 것(낟알·황금알)만 치자색. */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { footParts, glints } from '../parts';
import { motifGroup } from '../registry';

const def = motifGroup('chicken');
const PI = Math.PI;

/** 볏. 원점 = 밑동 가운데, 위로 솟는다. n = 갈래 수 */
function combPath(k: MotifKit, x: number, y: number, s: number, n: number, rot = 0): Path2D {
  const pts: number[] = [-21, 2, -20, -9];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const px = -15 + t * 31;
    const h = 15 + Math.sin(t * PI * 0.92 + 0.35) * 15;
    pts.push(px, -h);
    if (i < n - 1) pts.push(px + 15.5 / (n - 1) + 1.5, -h * 0.42 - 3);
  }
  pts.push(21, -8, 21, 2);
  return k.blob(k.place(pts, x, y, rot, s), 0.5);
}

def('comb', '머리 위로 솟은 붉은 볏', ['홑볏', '왕볏', '찢긴 볏'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.comb;
  const dome = k.blob([-25, 27, -22, 15, -10, 8, 6, 8, 20, 14, 25, 27], 0.5);
  if (v === 2) {
    // 한 갈래가 뜯겨 나갔다
    g.save();
    const keep = new Path2D();
    keep.rect(-40, -40, 80, 80);
    keep.addPath(k.poly([-1, -32, 14, -32, 9, -15, 13, -9, 5, -2, 3, -11, 7, -17]));
    g.clip(keep, 'evenodd');
    k.put(g, [k.part(combPath(k, 0, 11, 1, 4, -0.06), c, 1)]);
    g.restore();
    k.stroke(g, [8, -16, 4, -11, 6, -2.5], 1.9, 1.5, { profile: 'even', smooth: false });
    k.put(g, [k.part(k.drop(15, -15, 2.6, 6, -PI * 0.3), c, 0), k.part(k.disc(22, -22, 1.8, 2), c, 0)], k.w * 0.75);
  } else k.put(g, [k.part(combPath(k, 0, 11, v === 1 ? 1.12 : 1, v === 1 ? 6 : 4, -0.06), c, 1)]);
  k.put(g, [k.part(dome, P.henWhite, 0.8)]);
  k.hair(g, [-13, 19, -8, 15.5, -3, 19], 1.3, 0.7);
  k.hair(g, [4, 20, 9, 16.5, 14, 20], 1.3, 0.7);
});

const eggAt = (k: MotifKit, x: number, y: number, s: number, rot: number, c: string): Part => k.part(k.egg(x, y, 30 * s, 39 * s, 0.24, rot), c, 1.1 * s);

def('egg', '갓 낳은 달걀', ['한 알', '두 알', '세 알'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.henWhite;
  if (v === 0) {
    k.put(g, [eggAt(k, 0, 1, 1.18, 0.1, c)]);
    k.hair(g, [-9, -9, -11.5, 0, -9, 8], 2.4, 0.8, { color: P.white });
  } else if (v === 1) {
    k.put(g, [eggAt(k, 9, -3, 0.82, 0.3, P.henBrown)]);
    k.put(g, [eggAt(k, -8, 5, 0.9, -0.2, c)]);
  } else {
    k.put(g, [eggAt(k, 0, -11, 0.72, 0.05, c)]);
    k.put(g, [eggAt(k, -12, 9, 0.72, -0.3, P.henBrown)]);
    k.put(g, [eggAt(k, 12, 9, 0.72, 0.3, c)]);
  }
});

const CRACK = [-17, -3, -10, 2, -5, -5, 1, 3, 7, -4, 12, 2, 18, -2];

def('crackedegg', '금이 가기 시작한 알', ['금이 갔다', '속에서 본다', '깨졌다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.henWhite;
  if (v === 0) {
    k.put(g, [eggAt(k, 0, 1, 1.18, 0, c)]);
    k.stroke(g, CRACK, 1.9, 1.5, { profile: 'even', smooth: false });
    k.stroke(g, [1, 3, -1, 10, 3, 14], 1.6, 0.6, { smooth: false });
    return;
  }
  if (v === 1) {
    const egg = k.egg(0, 1, 35.5, 46, 0.24, 0);
    k.put(g, [k.part(egg, c, 1.2)]);
    // 깨진 틈 안은 어둡고, 눈 둘이 내다본다
    const gap = k.poly([-19, -4, -10, 3, -5, -3, 1, 5, 7, -2, 12, 4, 19, -3, 14, -13, 8, -9, 2, -15, -4, -9, -10, -14]);
    k.clipped(g, egg, () => k.put(g, [k.part(gap, P.inkSoft, 0)], k.w * 0.8));
    k.dot(g, -5, -6, 2.4, P.vermilion);
    k.dot(g, 5, -6, 2.4, P.vermilion);
    return;
  }
  // 아래 껍데기와 벗겨진 뚜껑
  const lower = k.blob([-17, 3, -10, 9, -5, 3, 1, 10, 7, 3, 12, 9, 17, 3, 16, 17, 8, 25, -8, 25, -16, 17], 0.3);
  k.put(g, [k.part(k.oval(0, 6, 15, 5), P.inkSoft, 0)]);
  k.put(g, [k.part(lower, c, 1)]);
  k.at(g, 10, -14, 0.55, 1, (q) => q.put(g, [q.part(q.blob([-15, 3, -13, -7, 0, -14, 13, -7, 15, 3, 10, -2, 5, 4, 0, -2, -5, 4, -10, -2], 0.3), c, 0.8)]));
  glints(g, k, [-14, -12, 3.6, -4, -21, 2.6], P.henCream);
});

/** 깃털 한 닢. 원점 = 깃대 끝(뿌리), angle 쪽으로 뻗는다 */
function plume(g: IconG, k: MotifKit, x: number, y: number, len: number, angle: number, c: string): void {
  k.at(g, x, y, angle, len / 48, (q) => {
    const P = q.P;
    const vane = q.blob([8, 0, 16, -9, 30, -11.5, 43, -7, 49, 0, 43, 7, 30, 11.5, 16, 9], 0.5);
    q.put(g, [q.part(q.bar(0, 0, 12, 0, 1.2), P.bone, 0), q.part(vane, c, 0.9)]);
    q.clipped(g, vane, () => {
      q.flat(g, q.oval(12, 0, 9, 12), P.henCream);
      // 깃이 갈라진 자리
      q.flat(g, q.poly([33, 12, 30, 5, 36, 9]), P.ink);
      q.flat(g, q.poly([22, -12, 21, -5.5, 26, -9.5]), P.ink);
    });
    q.stroke(g, [8, 0, 46, 0], 1.5, 0.5, { color: P.bone });
    q.hair(g, [18, 0, 23, -6], 0.9, 0.4);
    q.hair(g, [27, 0, 32, 6], 0.9, 0.4);
    q.hair(g, [34, 0, 39, -5], 0.9, 0.4);
  });
}

def('feather', '끝이 갈라진 갈색 깃털', ['한 닢', '두 닢', '흩날린다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.henBrown;
  if (v === 0) plume(g, k, -19, 21, 56, -0.82, c);
  else if (v === 1) {
    plume(g, k, -24, 14, 50, -0.45, P.henRust);
    plume(g, k, -10, 24, 50, -1.1, c);
  } else {
    plume(g, k, -25, -6, 30, -0.5, c);
    plume(g, k, 2, -4, 30, 0.7, P.henRust);
    plume(g, k, -18, 25, 30, -0.25, c);
  }
});

def('footprint', '붉게 찍힌 닭 발자국', ['한 짝', '두 짝'], (g, v, tint, k) => {
  const c = tint ?? k.P.cinnabar;
  if (v === 0) k.put(g, footParts(k, 0, 9, 1.32, 0.08, c));
  else {
    k.put(g, footParts(k, -12, 15, 0.82, -0.2, c));
    k.put(g, footParts(k, 12, -2, 0.82, 0.25, c));
  }
});

/** 뼈다귀. 원점 = 가운데 */
function boneParts(k: MotifKit, x: number, y: number, len: number, rot: number, c: string): Part[] {
  const p = (pts: number[]): number[] => k.place(pts, x, y, rot);
  const h = len / 2;
  const knob = (px: number, py: number): Part => {
    const q = p([px, py]);
    return k.part(k.disc(q[0]!, q[1]!, 4.6, px + py), c, 0);
  };
  const a = p([-h, 0]);
  const b = p([h, 0]);
  return [k.part(k.bar(a[0]!, a[1]!, b[0]!, b[1]!, 3), c, 0.5), knob(-h - 1, -3.6), knob(-h - 1, 3.6), knob(h + 1, -3.6), knob(h + 1, 3.6)];
}

def('drumstick', '닭다리와 그 뼈다귀', ['뼈다귀', '튀긴 다리', '엇갈린 뼈'], (g, v, tint, k) => {
  const P = k.P;
  if (v === 0) k.put(g, boneParts(k, 0, 0, 38, -0.7, tint ?? P.bone));
  else if (v === 2) {
    k.put(g, boneParts(k, 0, 0, 38, 0.7, tint ?? P.bone));
    k.put(g, boneParts(k, 0, 0, 38, -0.7, tint ?? P.bone));
  } else {
    const c = tint ?? P.batter;
    k.put(g, [k.part(k.bar(-10, 10, -19, 19, 2.6), P.bone, 0), k.part(k.disc(-22.5, 17.5, 4, 2), P.bone, 0), k.part(k.disc(-17.5, 22.5, 4, 4), P.bone, 0)]);
    const meat = k.blob([-11, 6, -8, -9, 4, -21, 17, -21, 23, -11, 21, 2, 9, 11, -4, 12], 0.55);
    k.put(g, [k.part(meat, c, 1.1)]);
    // 튀김옷의 울퉁불퉁한 결
    if (k.fine) for (const [x, y, r] of [[4, -12, 2.2], [13, -14, 1.7], [10, -4, 2.4], [0, -2, 1.8], [15, 1, 1.5], [3, 6, 1.6]]) k.flat(g, k.disc(x!, y!, r!, x! + y!), k.lighten(c, 0.3));
  }
});

def('nest', '짚으로 엮은 둥지', ['알 셋', '빈 둥지', '황금알 하나'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.ochre;
  k.put(g, [k.part(k.oval(0, 3, 25, 8.5), k.darken(c, 0.3), 0)]);
  if (v === 0) {
    k.put(g, [eggAt(k, -11, -3, 0.55, -0.2, P.henWhite), eggAt(k, 11, -3, 0.55, 0.2, P.henWhite)]);
    k.put(g, [eggAt(k, 0, -7, 0.6, 0, P.henBrown)]);
  } else if (v === 2) {
    k.put(g, [eggAt(k, 0, -8, 0.78, 0.08, P.gardenia)]);
    glints(g, k, [15, -19, 4, -17, -13, 3], P.gardeniaLit);
  }
  const bowl = k.blob([-27, 2, -14, 8.5, 0, 10, 14, 8.5, 27, 2, 22, 17, 0, 25, -22, 17], 0.5);
  k.put(g, [k.part(k.ribbon([-22, 8, -29, 3, -31, -2], 2.4, 1), c, 0), k.part(k.ribbon([22, 9, 28, 6, 31, 0], 2.4, 1), c, 0), k.part(bowl, c, 0.9)]);
  // 짚을 엮은 결
  k.hair(g, [-18, 11, -8, 16, 3, 15], 1.3, 0.6);
  k.hair(g, [-4, 20, 8, 19.5, 18, 13], 1.3, 0.6);
  k.hair(g, [-20, 16, -12, 20], 1.2, 0.5);
  k.hair(g, [8, 12.5, 16, 10], 1.2, 0.5);
});

def('coop', '초가지붕 얹은 작은 닭장', ['닫혔다', '열렸다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.henBrown;
  const wall = k.box(0, 9, 38, 30, 0, 1.5);
  k.put(g, [k.part(k.bar(-13, 24, -13, 28, 1.7), P.ashDark, 0), k.part(k.bar(13, 24, 13, 28, 1.7), P.ashDark, 0), k.part(wall, c, 0.9)]);
  for (const x of [-12.5, -6, 6, 12.5]) k.hair(g, [x, -4, x, 23], 1.1, 1.1, { profile: 'even' });
  // 초가지붕
  const roof = k.blob([-27, -5, -19, -19, 0, -26, 19, -19, 27, -5, 14, -2.5, 0, -2, -14, -2.5], 0.5);
  k.put(g, [k.part(roof, P.ochre, 0.8)]);
  k.hair(g, [-12, -19, -15, -6], 1.2, 0.6);
  k.hair(g, [0, -22, 0, -5], 1.2, 0.6);
  k.hair(g, [12, -19, 15, -6], 1.2, 0.6);
  const door = k.blob([-8, 24, -8, 8, 0, 2, 8, 8, 8, 24], 0.35);
  if (v === 0) {
    k.put(g, [k.part(door, P.ochre, 0)], k.w * 0.8);
    k.put(g, [k.part(k.box(0, 14.5, 21, 3.6, -0.08, 1.2), P.ashDark, 0)], k.w * 0.75);
  } else {
    k.put(g, [k.part(door, P.inkSoft, 0)], k.w * 0.8);
    k.dot(g, -3.2, 12, 1.9, P.vermilion);
    k.dot(g, 3.2, 12, 1.9, P.vermilion);
    k.put(g, [k.part(k.poly([8.5, 5, 19, 8, 19, 26, 8.5, 24]), P.ochre, 0)], k.w * 0.8);
  }
});

def('beak', '눈을 부라린 닭의 부리', ['다물었다', '벌렸다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.beak;
  const open = v === 1;
  const head = k.blob([-28, 22, -27, -8, -16, -19, -4, -17, 2, -5, 1, 9, -8, 22], 0.5);
  const upper = open ? k.blob([-2, -12, 12, -16, 26, -13, 13, -7, 0, -3], 0.35) : k.blob([-2, -10, 12, -9, 27, 1, 12, 0, 0, 1], 0.35);
  const lower = open ? k.blob([-1, 2, 10, 7, 21, 16, 8, 13, -2, 9], 0.35) : k.blob([-1, 1, 12, 0, 22, 2.5, 10, 6.5, -2, 7], 0.35);
  if (open) k.put(g, [k.part(k.blob([0, -4, 11, -3, 18, 4, 9, 5, 0, 3], 0.4), P.glaze, 0)]);
  k.put(g, [k.part(k.drop(-2, 12, 5.6, 12, PI * 0.56), P.comb, 0.5)]);
  k.put(g, [k.part(lower, k.darken(c, 0.14), 0), k.part(upper, c, 0.6), k.part(head, P.henWhite, 0.9)]);
  k.dot(g, 5, open ? -10.5 : -6, 1.2);
  // 눈과 눈썹
  k.dot(g, -11, -6, 3.1);
  if (k.fine) k.dot(g, -11.9, -7, 1, P.paperLit);
  k.stroke(g, [-17, -13.5, -11, -12, -5.5, -9], 2.6, 1.3);
});

def('wishbone', '두 갈래로 벌어진 차골', ['온전하다', '부러졌다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.bone;
  if (v === 0) {
    k.put(g, [
      k.part(k.ribbon([-1, -17, -6, -4, -14, 10, -19, 24], 5.4, 4.2, { profile: 'even', wobble: 0.15 }), c, 0.5),
      k.part(k.ribbon([1, -17, 6, -4, 14, 10, 19, 24], 5.4, 4.2, { profile: 'even', wobble: 0.15 }), c, 0.5),
      k.part(k.box(0, -21, 7.5, 11, 0, 3), c, 0.5),
      k.part(k.disc(-19.5, 24, 3.6, 2), c, 0),
      k.part(k.disc(19.5, 24, 3.6, 4), c, 0),
    ]);
  } else {
    k.put(g, [k.part(k.ribbon([-4, -15, -8, -3, -15, 11, -19, 24], 5.4, 4.2, { profile: 'even', wobble: 0.15 }), c, 0.5), k.part(k.box(-3.5, -20, 7.5, 11, -0.12, 3), c, 0.5), k.part(k.disc(-19.5, 24, 3.6, 2), c, 0)]);
    k.put(g, [k.part(k.ribbon([8, -9, 11, 0, 19, 12, 25, 22], 5, 4.2, { profile: 'even', wobble: 0.15 }), c, 0.5), k.part(k.disc(25.5, 22.5, 3.6, 4), c, 0)]);
    k.put(g, [k.part(k.spark(5, -16, 6, 0.3, 0.26), P.vermilion, 0)], k.w * 0.75);
  }
});

/** 수탉 머리(오른쪽을 본다). 원점 = 머리 가운데. open = 부리를 벌렸다 */
function roosterHead(g: IconG, k: MotifKit, c: string, open: boolean): void {
  const P = k.P;
  // 목깃
  const neck = k.blob([-9, 2, 7, 6, 12, 22, 9, 34, 3, 28, -2, 35, -8, 28, -13, 34, -18, 26, -17, 12], 0.4);
  const upper = open ? k.blob([6, -9, 17, -17, 27, -20, 19, -9, 9, -2], 0.35) : k.blob([7, -7, 17, -7, 27, 0, 16, 0.5, 8, 1], 0.35);
  const lower = open ? k.blob([8, 0, 17, 0.5, 24, 5, 15, 6.5, 7, 5], 0.35) : k.blob([8, 1, 16, 0.5, 21, 2.5, 14, 5.5, 7, 5], 0.35);
  k.put(g, [k.part(combPath(k, -3, -8, 0.8, 4, -0.32), P.comb, 0.8)]);
  if (open) k.put(g, [k.part(k.blob([8, -3, 17, -6, 20, 1, 9, 2], 0.4), P.glaze, 0)]);
  k.put(g, [k.part(k.drop(6, 9, 5, 11, PI * 0.45), P.comb, 0.5)]);
  k.put(g, [k.part(lower, k.darken(P.beak, 0.14), 0), k.part(upper, P.beak, 0.5), k.part(neck, c, 0.9), k.part(k.disc(0, 0, 11, 3), c, 0.6)]);
  k.clipped(g, neck, () => {
    for (const x of [-13, -8, -2, 3, 9]) k.flat(g, k.ribbon([x, 36, x + 1.5, 22], 5, 1.2, { profile: 'taper' }), P.henRust);
  });
  k.dot(g, 2.5, -2.5, 2.7);
  if (k.fine) k.dot(g, 1.7, -3.4, 0.9, P.paperLit);
  k.stroke(g, [-3.5, -8.5, 2.5, -7.5, 7, -4.5], 2.5, 1.2);
}

def('rooster', '목을 빼고 우는 수탉', ['운다', '노려본다', '거짓 새벽'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.henWhite;
  if (v === 1) {
    k.at(g, -3, -6, 0, 1.08, (q) => roosterHead(g, q, c, false));
    return;
  }
  if (v === 2) {
    // 해가 아니다. 닭이 울어서 뜨는 빛
    k.put(g, [k.part(k.disc(8, -8, 21, 2, 0.012), P.dawn, 0.9, P.persimmon)]);
    k.at(g, -9, 6, -0.42, 0.8, (q) => roosterHead(g, q, c, true));
    return;
  }
  k.at(g, -5, -1, -0.42, 1, (q) => roosterHead(g, q, c, true));
  // 울음
  k.put(g, [k.part(k.ribbon([19, -20, 26, -27], 3.4, 1.2), P.cinnabar, 0), k.part(k.ribbon([24, -13, 31, -15], 3.4, 1.2), P.cinnabar, 0), k.part(k.ribbon([24, -5, 30, -1], 3.4, 1.2), P.cinnabar, 0)], k.w * 0.75);
});

/** 병아리(오른쪽을 본다). 원점 = 몸 가운데 */
function chick(g: IconG, k: MotifKit, c: string): void {
  const P = k.P;
  k.put(g, [k.part(k.bar(-4, 13, -5, 20, 1.2), P.leg, 0), k.part(k.bar(4, 13, 5, 20, 1.2), P.leg, 0), k.part(k.bar(-8, 20.5, -2, 20.5, 1.2), P.leg, 0), k.part(k.bar(2, 20.5, 8, 20.5, 1.2), P.leg, 0)], k.w * 0.8);
  k.put(g, [k.part(k.poly([12, -6, 22, -2.5, 12.5, 1]), P.beak, 0), k.part(k.poly([-14, 3, -22, -2, -15, 9]), c, 0), k.part(k.oval(0, 0, 16, 15, 0, 3, 0.03), c, 1)]);
  k.put(g, [k.part(k.feather(-9, 4, 13, 8, 0.25, 0.1), k.darken(c, 0.12), 0)], k.w * 0.7);
  k.dot(g, 6, -5.5, 2.4);
  k.stroke(g, [1.5, -11, 6, -10.5, 10, -8], 2.2, 1.1);
}

def('chick', '눈썹 치켜뜬 노란 병아리', ['한 마리', '줄지어 온다'], (g, v, tint, k) => {
  const c = tint ?? k.P.chick;
  if (v === 0) k.at(g, -1, -1, 0, 1.25, (q) => chick(g, q, c));
  else {
    k.at(g, -17, -9, 0, 0.5, (q) => chick(g, q, c));
    k.at(g, -5, 2, 0, 0.62, (q) => chick(g, q, c));
    k.at(g, 11, 10, 0, 0.78, (q) => chick(g, q, c));
  }
});

def('goldegg', '빛나는 황금알 한 알', ['한 알', '빛난다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.gardenia;
  if (v === 1) {
    const rays: Part[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2 + 0.2;
      rays.push(k.part(k.ribbon([Math.cos(a) * 19, 1 + Math.sin(a) * 22, Math.cos(a) * 28, 1 + Math.sin(a) * 29], 5, 1.6), P.gardeniaLit, 0));
    }
    k.put(g, rays, k.w * 0.8);
  }
  k.put(g, [eggAt(k, 0, 1, v === 1 ? 0.92 : 1.18, 0.1, c)]);
  const s = v === 1 ? 0.78 : 1;
  k.hair(g, [-9 * s, -9 * s, -11.5 * s, 0, -9 * s, 8 * s], 2.4, 0.8, { color: P.dawnHot });
  if (v === 0) glints(g, k, [17, -18, 4.6, 22, -8, 2.8], P.gardeniaLit);
});

/** 낟알 한 알. 원점 = 가운데, 뾰족한 끝이 위 */
const grainAt = (k: MotifKit, x: number, y: number, s: number, rot: number, c: string): Part => k.part(k.blob(k.place([0, -11, 5.4, -3, 5, 6, 0, 10.5, -5, 6, -5.4, -3], x, y, rot, s), 0.5), c, 0.5 * s);

def('grain', '껍질째인 노란 낟알', ['한 알', '한 줌', '이삭'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.gardenia;
  if (v === 0) {
    k.put(g, [k.part(k.ribbon([2, -22, 5, -29], 2, 0.8), c, 0), grainAt(k, 0, 1, 2.1, 0.22, c)]);
    k.hair(g, [3.5, -17, -1, 0, -3, 17], 1.6, 0.7);
    k.hair(g, [-6, -6, -8, 2, -7, 9], 2, 0.8, { color: P.gardeniaLit });
  } else if (v === 1) {
    for (const [x, y, r] of [[-14, -8, -0.5], [5, -14, 0.5], [16, 4, 1.2], [-3, 6, -0.2], [-17, 14, 0.9], [7, 19, 1.9]]) k.put(g, [grainAt(k, x!, y!, 1.02, r!, c)]);
  } else {
    // 고개 숙인 이삭
    k.put(g, [k.part(k.ribbon([-17, 28, -13, 4, -4, -15, 9, -22], 2.6, 1.8, { profile: 'even' }), P.ochre, 0)]);
    const ear: Part[] = [];
    for (const [x, y, r] of [[8, -22, 1.5], [17, -19, 2.1], [13, -11, 2.6], [22, -8, 2.6], [17, 0, 2.9], [25, 4, 3], [20, 12, 3.1]]) ear.push(grainAt(k, x!, y!, 0.82, r!, c));
    k.put(g, ear);
    k.put(g, [k.part(k.feather(-13, 6, 20, 7, -2.3, 0.3), P.ochre, 0)], k.w * 0.8);
  }
});
