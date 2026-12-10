/** 독의 기운. 연두. */
import type { IconG } from '../api';
import type { MotifKit, Part } from '../kit';
import { motifGroup } from '../registry';

const def = motifGroup('poison');
const PI = Math.PI;

/** 두꺼비. 앞을 보고 앉았다. 원점 = 몸 가운데 */
function toad(g: IconG, k: MotifKit, c: string, puff: boolean): void {
  const P = k.P;
  const pale = k.lighten(c, 0.55);
  k.put(g, [k.part(k.oval(-15, 17, 7, 3.6, 0.1), c, 0), k.part(k.oval(15, 17, 7, 3.6, -0.1), c, 0)]);
  const body = k.blob([-23, 13, -21, 1, -13, -8, 0, -10.5, 13, -8, 21, 1, 23, 13, 12, 19, -12, 19], 0.55);
  k.put(g, [k.part(k.disc(-10, -10, 7.2, 2), c, 0), k.part(k.disc(10, -10, 7.2, 3), c, 0), k.part(body, c, 1)]);
  // 배(부풀면 멱이 나온다)
  k.clipped(g, body, () => k.flat(g, puff ? k.oval(0, 14, 15, 10) : k.oval(0, 19, 13, 7), pale));
  // 반쯤 감은 눈
  for (const s of [-1, 1]) {
    k.flat(g, k.oval(10 * s, -10.5, 4.6, 3.6), P.gardeniaLit);
    k.flat(g, k.box(10 * s, -10.2, 6.4, 1.9, 0, 0.9), P.ink);
    if (k.fine) k.stroke(g, [10 * s - 5.6, -12.6, 10 * s, -14.6, 10 * s + 5.6, -12.6], 2, 1.6, { profile: 'even' });
  }
  // 못마땅한 입
  k.stroke(g, [-15, 3.5, -7, 5.4, 0, 4.6, 7, 5.4, 15, 3.5], 2.3, 2, { profile: 'swell' });
  if (k.fine) {
    const wart = k.darken(c, 0.3);
    k.dot(g, -17, 9, 1.6, wart);
    k.dot(g, 17.5, 8, 1.4, wart);
    k.dot(g, -4, -4.5, 1.3, wart);
    k.dot(g, 5.5, -3.5, 1.5, wart);
  }
}

def('toad', '등에 혹이 난 두꺼비', ['앉았다', '독을 뱉는다', '업었다'], (g, v, tint, k) => {
  const c = tint ?? k.P.venom;
  if (v === 0) k.at(g, 0, -2, 0, 1.08, (q) => toad(g, q, c, false));
  else if (v === 1) {
    k.at(g, -3, 3, 0, 0.94, (q) => toad(g, q, c, true));
    k.put(g, [k.part(k.drop(20, -15, 4.4, 9, -PI / 2 - 0.5), c, 0.5), k.part(k.drop(11, -22, 2.4, 5, -PI / 2 - 0.5), c, 0)], k.w * 0.85);
  } else {
    k.at(g, 0, 7, 0, 0.92, (q) => toad(g, q, c, false));
    k.at(g, 1, -13, 0, 0.5, (q) => toad(g, q, k.lighten(c, 0.25), false));
  }
});

/** 버섯 하나. 원점 = 대 밑동 */
function mushroom(g: IconG, k: MotifKit, c: string, tall: number, capW: number): void {
  const P = k.P;
  const cy = -tall;
  k.put(g, [k.part(k.trap(0, -tall / 2 + 1, capW * 0.26, capW * 0.42, tall + 2), P.paperLit, 0.7)]);
  k.put(g, [k.part(k.oval(0, cy + 1.5, capW * 0.36, 2.6), k.lighten(c, 0.6), 0)], k.w * 0.7);
  const cap = k.blob([-capW / 2, cy, -capW * 0.42, cy - capW * 0.3, -capW * 0.16, cy - capW * 0.48, capW * 0.16, cy - capW * 0.48, capW * 0.42, cy - capW * 0.3, capW / 2, cy, 0, cy + 2.4], 0.5);
  k.put(g, [k.part(cap, c, 1)]);
  k.clipped(g, cap, () => {
    k.flat(g, k.disc(-capW * 0.22, cy - capW * 0.22, capW * 0.085, 1), P.paperLit);
    k.flat(g, k.disc(capW * 0.08, cy - capW * 0.34, capW * 0.07, 2), P.paperLit);
    k.flat(g, k.disc(capW * 0.26, cy - capW * 0.14, capW * 0.075, 3), P.paperLit);
    k.flat(g, k.disc(-capW * 0.03, cy - capW * 0.1, capW * 0.05, 4), P.paperLit);
  });
}

def('mushroom', '점박이 갓을 쓴 독버섯', ['하나', '세 송이', '갓이 처졌다'], (g, v, tint, k) => {
  const c = tint ?? k.P.venom;
  if (v === 0) k.at(g, 0, 23, 0, 1, (q) => mushroom(g, q, c, 22, 46));
  else if (v === 1) {
    k.at(g, -15, 24, -0.2, 1, (q) => mushroom(g, q, c, 11, 20));
    k.at(g, 15, 24, 0.22, 1, (q) => mushroom(g, q, c, 14, 22));
    k.at(g, 0, 24, 0, 1, (q) => mushroom(g, q, c, 27, 30));
  } else {
    const P = k.P;
    k.put(g, [k.part(k.trap(0, 8, 7, 11, 32), P.paperLit, 0.7)]);
    k.put(g, [k.part(k.blob([-9, 2, 0, -1, 9, 2, 6, 8, 0, 5, -6, 8], 0.5), P.paperLit, 0)], k.w * 0.8);
    k.put(g, [k.part(k.blob([-21, 0, -17, -13, -7, -24, 7, -24, 17, -13, 21, 0, 14, -4, 7, -1, 0, -5, -7, -1, -14, -4], 0.45), c, 1)]);
    k.dot(g, -8, -13, 2.4, P.paperLit);
    k.dot(g, 4, -17, 2, P.paperLit);
    k.dot(g, 10, -9, 2.2, P.paperLit);
    if (k.fine) for (const [x, y] of [[-20, 12], [20, 9], [-15, 20], [17, 19]]) k.dot(g, x!, y!, 1.5, c);
  }
});

/** 가시 하나를 부품으로 */
function thorn(k: MotifKit, x: number, y: number, a: number, len: number, c: string): Part {
  const nx = Math.cos(a + PI / 2) * len * 0.32;
  const ny = Math.sin(a + PI / 2) * len * 0.32;
  return k.part(k.poly([x + nx, y + ny, x + Math.cos(a) * len, y + Math.sin(a) * len, x - nx, y - ny]), c, 0);
}

def('thornvine', '가시 돋은 덩굴 한 줄기', ['굽은 줄기', '둥근 덩굴', '열매 맺은'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.venom;
  const deep = k.darken(c, 0.25);
  if (v === 1) {
    const parts: Part[] = [k.part(k.annulus(0, 0, 20, 14.5), c, 0.7)];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2 + 0.2;
      parts.push(thorn(k, Math.cos(a) * 19, Math.sin(a) * 19, a + (i % 2 ? 0.5 : -0.5), 7.5, c));
    }
    k.put(g, parts);
    k.put(g, [k.part(k.feather(-12, 12, 13, 9, 2.4, 0.2), deep, 0), k.part(k.feather(13, -10, 12, 8, -0.6, 0.2), deep, 0)], k.w * 0.8);
    return;
  }
  const stem = [-22, 25, -10, 13, -14, -1, 1, -6, 13, -14, 9, -27];
  k.put(g, [k.part(k.feather(-12, 10, 21, 15, 0.45, 0.15), deep, 0.6), k.part(k.feather(3, -7, 21, 15, -2.35, -0.15), deep, 0.6)]);
  k.put(g, [
    k.part(k.ribbon(stem, 8.5, 4.5, { wobble: 0.3, profile: 'even' }), c, 0),
    thorn(k, -16, 18, 2.6, 10, c),
    thorn(k, -11, 5, -0.2, 10, c),
    thorn(k, -6, -4, -2.2, 10, c),
    thorn(k, 8, -9.5, 0.9, 10, c),
    thorn(k, 12.5, -19, -2.8, 9, c),
  ]);
  if (v === 2) k.put(g, [k.part(k.disc(18, 6, 6, 2), P.shade, 0.5), k.part(k.disc(20, 18, 5, 3), P.shade, 0.5), k.part(k.disc(9, 15, 4.6, 4), P.shade, 0.4)], k.w * 0.85);
});

/** 독니 하나. 뿌리는 위, 끝은 아래 안쪽(s 쪽 반대)으로 휜 송곳니 */
function fang(k: MotifKit, x: number, s: number, len = 40): Part {
  const y = -15;
  return k.part(k.blob([x - 7.5, y, x + 7.5, y, x + 6.5 - s * 1.5, y + len * 0.42, x - s * 5.5, y + len, x - 5 - s * 2.5, y + len * 0.5], 0.42), k.P.bone, 0.9);
}

def('fang', '잇몸에서 내민 독니', ['하나', '한 쌍', '독이 고였다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.venom;
  // 윗잇몸: 가운데가 들린 두툼한 띠
  const gum = (x0: number, x1: number): Part => k.part(k.ribbon([x0, -16, (x0 + x1) / 2, -21, x1, -16], 12, 12, { profile: 'even', wobble: 0.15 }), P.glaze, 0.5);
  const small = (x: number): Part => k.part(k.blob([x - 3.4, -15, x + 3.4, -15, x + 2.4, -8, x, -4.5, x - 2.4, -8], 0.4), P.bone, 0);
  if (v === 0) {
    k.put(g, [small(-9), fang(k, 5, 1, 40)]);
    k.put(g, [gum(-17, 17)]);
    k.put(g, [k.part(k.drop(-1, 28, 3.2, 7.5, -PI / 2 + 0.2), c, 0.5)], k.w * 0.85);
    return;
  }
  const len = v === 1 ? 36 : 30;
  k.put(g, [small(-4.2), small(4.2), fang(k, -15, -1, len), fang(k, 15, 1, len)]);
  k.put(g, [gum(-26, 26)]);
  if (v === 1) {
    k.put(g, [k.part(k.drop(-9.5, 25, 2.8, 7, -PI / 2), c, 0.4), k.part(k.drop(9.5, 25, 2.8, 7, -PI / 2), c, 0.4)], k.w * 0.85);
  } else {
    k.put(g, [k.part(k.oval(0, 23.5, 17, 3.8), c, 0.4), k.part(k.drop(-9.5, 18, 2.4, 5, -PI / 2), c, 0)], k.w * 0.85);
  }
});

/** 호리병. 원점 = 허리 */
function gourd(g: IconG, k: MotifKit, c: string, cork: boolean): void {
  const P = k.P;
  if (cork) k.put(g, [k.part(k.trap(0, -23, 7, 5, 6), P.ochre, 0)]);
  k.put(g, [k.part(k.box(0, -18, 7, 8, 0, 1.5), c, 0), k.part(k.disc(0, -9, 9, 2), c, 0.6), k.part(k.disc(0, 9, 15, 4), c, 1.1)]);
  k.put(g, [k.part(k.box(0, -1.2, 13, 4.2, 0, 2), P.cinnabar, 0)], k.w * 0.85);
  k.cord(g, [5, 0, 11, 5, 9, 12], 1.5, P.cinnabar);
  k.hair(g, [-9, 3, -11, 10, -8, 17], 2.2, 0.8, { color: k.lighten(c, 0.65) });
}

def('gourdflask', '끈으로 묶은 약 호리병', ['막았다', '김이 샌다', '쏟는다'], (g, v, tint, k) => {
  const c = tint ?? k.P.venom;
  if (v === 0) k.at(g, 0, 2, 0.12, 1, (q) => gourd(g, q, c, true));
  else if (v === 1) {
    k.put(g, [k.part(k.ribbon([1, -15, -6, -20, 2, -24, -3, -30], 5, 1.2, { wobble: 0.3, profile: 'swell' }), k.lighten(c, 0.4), 0), k.part(k.ribbon([8, -13, 14, -18, 10, -23], 4, 1, { wobble: 0.3, profile: 'swell' }), k.lighten(c, 0.4), 0)], k.w * 0.75);
    k.at(g, 0, 6, 0, 0.95, (q) => gourd(g, q, c, false));
  } else {
    k.at(g, -4, -3, 2.1, 0.92, (q) => gourd(g, q, c, false));
    k.put(g, [k.part(k.drop(19, 12, 3.4, 8, -PI / 2 - 0.5), c, 0.4), k.part(k.drop(14, 22, 2.4, 5, -PI / 2 - 0.3), c, 0)], k.w * 0.85);
  }
});

def('snake', '줄무늬 진 연두 뱀', ['똬리', '기어간다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.venom;
  const deep = k.darken(c, 0.32);
  const head = (x: number, y: number, rot: number): void => {
    k.at(g, x, y, rot, 1, (q) => {
      q.cord(g, [-6, 0, -12, 0], 1.3, P.cinnabar, false);
      q.put(g, [q.part(q.blob([-7, 0, -3, -5, 5, -5.5, 8, 0, 5, 5.5, -3, 5], 0.6), c, 0.6)]);
      q.dot(g, -1.5, -2.3, 1.5);
    });
  };
  if (v === 0) {
    const ring = k.annulus(0, 5, 21, 11.5);
    k.put(g, [k.part(k.ribbon([13, 20, 22, 23, 27, 17], 6, 0.8), c, 0), k.part(ring, c, 1)]);
    k.clipped(g, ring, () => {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * PI * 2;
        k.flat(g, k.sector(0, 5, 0, 24, a, a + 0.3), deep);
      }
    });
    k.put(g, [k.part(k.bar(-6, 4, -5, -9, 5.2), c, 0.5)]);
    head(-6, -14, 0.25);
  } else {
    const body = k.ribbon([22, 21, 8, 16, 15, 4, -2, 0, -15, 6, -19, -6, -8, -15], 9.5, 8, { wobble: 0.2, profile: 'even' });
    k.put(g, [k.part(k.ribbon([22, 21, 27, 23], 7, 1), c, 0), k.part(body, c, 0.8)]);
    k.clipped(g, body, () => {
      for (const [x, y, r] of [[12, 18, 0.5], [12, 7, 2.2], [2, 1, 0.3], [-12, 5, 2.4], [-18, -4, 1.4]]) k.flat(g, k.box(x!, y!, 3.2, 13, r!), deep);
    });
    head(-5, -18, 2.6);
  }
});

def('centipede', '머리가 붉은 다리 많은 지네', ['굽이친다', '말았다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.venom;
  const spine = v === 0 ? k.sample([-15, -21, -3, -16, 8, -8, 1, 2, -10, 9, -2, 19, 13, 20], false, 3) : k.sample([15, -4, 9, -17, -6, -20, -18, -9, -17, 7, -5, 16, 8, 10, 8, 0, 0, -3], false, 2);
  const n = spine.length >> 1;
  const segs: Part[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const x = spine[i * 2]!;
    const y = spine[i * 2 + 1]!;
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const nx = -(spine[b * 2 + 1]! - spine[a * 2 + 1]!);
    const ny = spine[b * 2]! - spine[a * 2]!;
    const d = Math.hypot(nx, ny) || 1;
    if (i > 0 && i % 2 === 0) k.cord(g, [x - (nx / d) * 8.5, y - (ny / d) * 8.5, x + (nx / d) * 8.5, y + (ny / d) * 8.5], 1.3, P.ochre, false);
    segs.push(k.part(k.disc(x, y, i === 0 ? 5.6 : 4.6 - (i / n) * 1.2, i), i === 0 ? P.glaze : c, 0));
  }
  k.put(g, segs);
  const hx = spine[0]!;
  const hy = spine[1]!;
  const dx = hx - spine[2]!;
  const dy = hy - spine[3]!;
  const a = Math.atan2(dy, dx);
  k.cord(g, [hx + Math.cos(a - 0.5) * 5, hy + Math.sin(a - 0.5) * 5, hx + Math.cos(a - 0.7) * 12, hy + Math.sin(a - 0.7) * 12], 1.2, P.ochre, false);
  k.cord(g, [hx + Math.cos(a + 0.5) * 5, hy + Math.sin(a + 0.5) * 5, hx + Math.cos(a + 0.7) * 12, hy + Math.sin(a + 0.7) * 12], 1.2, P.ochre, false);
});
