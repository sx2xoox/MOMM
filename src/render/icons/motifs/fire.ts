/** 불의 기운. 밤손님의 불은 도깨비불이라 푸르다(기본 색 = 도깨비불 색). */
import type { IconG } from '../api';
import type { MotifKit } from '../kit';
import { fire, fireParts, glints } from '../parts';
import { motifGroup } from '../registry';

const def = motifGroup('fire');

/** 도깨비불 하나: 둥근 몸에 말려 올라간 꼬리. 눈이 달렸다 */
function wisp(g: IconG, k: MotifKit, c: string, face: boolean): void {
  k.put(g, [
    k.part(k.ribbon([3, -3, 10, -11, 5, -18, 10.5, -25], 15, 0.6, { wobble: 0.2 }), c, 0),
    k.part(k.disc(0, 7, 14, 3), c, 0.9),
    k.part(k.oval(-1.5, 8.5, 8.5, 8, 0, 5), k.lighten(c, 0.75), 0),
  ]);
  if (face && k.fine) {
    // 놀라지 않는 눈
    k.dot(g, -6, 7.5, 1.7);
    k.dot(g, 2.5, 7.5, 1.7);
  }
}

def('wisp', '눈 달린 푸른 도깨비불', ['하나', '둘', '셋'], (g, v, tint, k) => {
  const c = tint ?? k.P.wisp;
  if (v === 0) {
    k.at(g, -1, 2, 0, 1.16, (q) => wisp(g, q, c, true));
    if (k.fine) k.put(g, [k.part(k.drop(-20, -13, 2.8, 7, -1.2), c, 0), k.part(k.drop(21, 17, 2.4, 6, -1.9), c, 0)], k.w * 0.8);
  } else if (v === 1) {
    k.at(g, -9, 6, 0, 0.9, (q) => wisp(g, q, c, true));
    k.at(g, 15, -5, 0, 0.62, (q) => wisp(g, q, c, false), true);
  } else {
    k.at(g, 0, -11, 0, 0.6, (q) => wisp(g, q, c, false));
    k.at(g, -15, 12, -0.5, 0.6, (q) => wisp(g, q, c, false));
    k.at(g, 15, 12, 0.5, 0.6, (q) => wisp(g, q, c, false), true);
  }
});

/** 횃불 한 자루. 원점 = 불 밑동, 자루는 아래로 */
function torch(g: IconG, k: MotifKit, c: string, lean: number): void {
  const P = k.P;
  k.put(g, [k.part(k.bar(0, 6, 0, 24, 3.4), P.ochre, 0.6), k.part(k.trap(0, 4, 17, 10, 12), P.henBrown, 0.8)]);
  k.hair(g, [-7, 2, 7, 3.2], 1.7, 1.4, { profile: 'even' });
  k.hair(g, [-6, 6, 6, 7.2], 1.7, 1.4, { profile: 'even' });
  fire(g, k, 0, 0, 27, 28, c, lean);
}

def('torch', '솔가지를 묶은 푸른 횃불', ['곧게', '기울여', '두 자루'], (g, v, tint, k) => {
  const c = tint ?? k.P.wisp;
  if (v === 0) {
    k.at(g, 0, 1, 0, 1, (q) => torch(g, q, c, -0.45));
  } else if (v === 1) {
    k.at(g, 5, 3, 0.55, 1, (q) => torch(g, q, c, -0.9));
    glints(g, k, [-14, -17, 3.4, -20, -5, 2.4], k.lighten(c, 0.4));
  } else {
    k.at(g, -6, 4, -0.5, 0.9, (q) => torch(g, q, c, 0.7));
    k.at(g, 6, 4, 0.5, 0.9, (q) => torch(g, q, c, -0.7));
  }
});

def('emberjar', '불씨를 담은 질그릇 단지', ['뚜껑 열고', '뚜껑 덮고', '엎질러'], (g, v, tint, k0) => {
  k0.at(g, 0, v === 1 ? -2 : -1, 0, 1.12, (k) => emberjar(g, v, tint, k));
});

function emberjar(g: IconG, v: number, tint: string | undefined, k: MotifKit): void {
  const P = k.P;
  const c = tint ?? P.wisp;
  const jar = (q: MotifKit): Path2D => q.blob([-8, -6, 8, -6, 16.5, 4, 15, 16, 8, 23, -8, 23, -15, 16, -16.5, 4], 0.62);
  if (v === 2) {
    k.at(g, -5, 6, -1.25, 0.9, (q) => {
      q.put(g, [q.part(jar(q), P.henRust, 1), q.part(q.oval(0, -6.5, 9.5, 3.2), P.henBrown, 0)]);
      q.flat(g, q.oval(0, -6.3, 7, 1.9), c);
    });
    k.put(g, [k.part(k.disc(11, 9, 4.2, 2), c, 0.5), k.part(k.disc(19, 15, 3, 3), c, 0.4), k.part(k.disc(15, 20, 2.2, 4), k.lighten(c, 0.5), 0)], k.w * 0.85);
    fire(g, k, 12, 6, 8, 11, c, 0.5);
    return;
  }
  if (v === 0) fire(g, k, 0, -5, 13, 19, c, 0.4);
  k.put(g, [k.part(jar(k), P.henRust, 1), k.part(k.oval(0, -6.5, 9.5, 3.2), P.henBrown, 0)]);
  if (v === 0) {
    k.flat(g, k.oval(0, -6.3, 7, 1.9), c);
  } else {
    k.put(g, [k.part(k.blob([-11, -6, -7, -11, 7, -11, 11, -6, 0, -4.5], 0.5), P.henBrown, 0.5), k.part(k.disc(0, -12.5, 2.8), P.henBrown, 0)]);
    k.put(g, [k.part(k.flame(-14, -3, 5, 9, -0.8), c, 0), k.part(k.flame(14, -3, 5, 9, 0.8), c, 0)], k.w * 0.8);
  }
  // 몸통의 숨구멍으로 불씨가 비친다
  k.put(g, [k.part(k.disc(-6, 9, 2.7, 1), c, 0), k.part(k.disc(5, 6, 2.7, 2), c, 0), k.part(k.disc(1.5, 15, 2.7, 3), c, 0)], k.w * 0.6);
}

def('brazier', '다리 셋 달린 무쇠 화로', ['잔불', '큰불', '부젓가락'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.wisp;
  if (v === 1) {
    fire(g, k, 0, 3, 26, 30, c, -0.35);
  } else {
    k.put(g, [...fireParts(k, -8, 3, 12, 14, c, -0.5), ...fireParts(k, 8, 3, 12, 13, c, 0.5), ...fireParts(k, 0, 3, 14, 21, c, 0.3)]);
  }
  if (v === 2) {
    k.put(g, [k.part(k.bar(9, 2, 19, -22, 1.2), P.ash, 0), k.part(k.bar(13, 2, 24, -20, 1.2), P.ash, 0)], k.w * 0.8);
  }
  k.put(g, [
    k.part(k.bar(-12, 17, -15, 25, 2.6), P.ashDark, 0),
    k.part(k.bar(12, 17, 15, 25, 2.6), P.ashDark, 0),
    k.part(k.blob([-21, 2, 21, 2, 19, 11, 12, 19, -12, 19, -19, 11], 0.5), P.ash, 1),
    k.part(k.box(0, 2.5, 46, 5.5, 0, 2.5), k.lighten(P.ash, 0.25), 0),
  ]);
  k.put(g, [k.part(k.disc(-24, 9, 3.2), P.ash, 0), k.part(k.disc(24, 9, 3.2), P.ash, 0)], k.w * 0.8);
  k.hair(g, [-11, 9.5, 0, 11.5, 11, 9.5], 1.6, 1.2, { profile: 'swell' });
});

/** 폭죽 한 자루. 원점 = 자루 가운데 */
function cracker(g: IconG, k: MotifKit, c: string, lit: boolean): void {
  const P = k.P;
  k.cord(g, [0, -14, 2, -19, 7, -22], 1.5, P.paperAged);
  k.put(g, [k.part(k.box(0, 0, 11, 27, 0, 1.5), c, 0.8), k.part(k.box(0, -8.5, 11, 3.6), P.paperLit, 0), k.part(k.box(0, 8.5, 11, 3.6), P.paperLit, 0)]);
  if (lit) k.put(g, [k.part(k.spark(8, -23, 6.5, 0.3), k.lighten(c, 0.55), 0)], k.w * 0.8);
}

def('firecracker', '심지 달린 종이 폭죽', ['한 자루', '세 자루 묶음', '터진다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.wisp;
  if (v === 0) {
    k.at(g, -4, 5, 0.5, 1.5, (q) => cracker(g, q, c, true));
  } else if (v === 1) {
    k.at(g, -13, 7, -0.22, 1.1, (q) => cracker(g, q, c, false));
    k.at(g, 13, 7, 0.22, 1.1, (q) => cracker(g, q, c, false));
    k.at(g, 0, 5, 0, 1.1, (q) => cracker(g, q, c, true));
    k.put(g, [k.part(k.box(0, 10, 40, 5, 0, 1.5), P.cinnabar, 0)]);
  } else {
    k.put(g, [k.part(k.star(0, -2, 25, 9, 0.5, -1.2), c, 0), k.part(k.star(0, -2, 13, 9, 0.55, -0.9), k.lighten(c, 0.75), 0)]);
    k.put(g, [k.part(k.box(-15, 19, 8, 10, -0.5, 1), P.paperLit, 0.4), k.part(k.box(17, 17, 7, 9, 0.7, 1), P.paperLit, 0.4)], k.w * 0.85);
  }
});

/** 초 한 자루와 촛대. 원점 = 촛대 접시 가운데 */
function candle(g: IconG, k: MotifKit, c: string, tall: number, drip: boolean): void {
  const P = k.P;
  fire(g, k, 0, -tall - 2, 14, 19, c, 0.35);
  const wax = [k.part(k.box(0, -tall / 2, 12.5, tall, 0, 1.4), P.paperLit, 0.8)];
  if (drip) wax.push(k.part(k.drop(-6, -tall + 5, 2.4, 7, Math.PI * 1.5), P.paperLit, 0), k.part(k.disc(6.4, -tall + 7, 2.8), P.paperLit, 0));
  k.put(g, wax);
  k.put(g, [k.part(k.bar(0, 3, 0, 12, 2.6), P.ochre, 0), k.part(k.oval(0, 1.5, 13.5, 3.2), P.ochre, 0.5), k.part(k.trap(0, 15, 11, 22, 6), P.ochre, 0.7)]);
}

def('candle', '촛대에 꽂은 초 한 자루', ['긴 초', '녹은 초', '쌍초'], (g, v, tint, k) => {
  const c = tint ?? k.P.wisp;
  if (v === 0) k.at(g, 0, 8, 0, 1, (q) => candle(g, q, c, 14, false));
  else if (v === 1) k.at(g, 0, 3, 0, 1.2, (q) => candle(g, q, c, 7, true));
  else {
    k.at(g, -13, 9, 0, 0.82, (q) => candle(g, q, c, 18, false));
    k.at(g, 13, 9, 0, 0.82, (q) => candle(g, q, c, 10, true));
  }
});

/** 살별 하나: 머리는 원점, 꼬리는 왼쪽 위로 */
function comet(g: IconG, k: MotifKit, c: string): void {
  k.put(g, [
    k.part(k.ribbon([0, 0, -12, -9, -30, -26], 17, 0.5, { wobble: 0.25 }), c, 0),
    k.part(k.ribbon([2, -6, -6, -15, -17, -31], 6, 0.4, { wobble: 0.25 }), c, 0),
    k.part(k.ribbon([-6, 3, -17, -3, -33, -13], 6, 0.4, { wobble: 0.25 }), c, 0),
    k.part(k.disc(0, 0, 9.5, 4), c, 0.8),
    k.part(k.disc(-0.8, -0.8, 5.2, 6), k.lighten(c, 0.78), 0),
  ]);
}

def('comet', '꼬리를 끄는 푸른 살별', ['하나', '불똥과 함께', '둘'], (g, v, tint, k) => {
  const c = tint ?? k.P.wisp;
  if (v === 2) {
    k.at(g, 15, 1, 0, 0.8, (q) => comet(g, q, c));
    k.at(g, 6, 19, 0, 0.6, (q) => comet(g, q, c));
  } else {
    k.at(g, 13, 13, 0, 1.12, (q) => comet(g, q, c));
    if (v === 1) glints(g, k, [16, -14, 4.5, -15, 14, 3.5, 4, -22, 2.4], k.lighten(c, 0.4));
  }
});

/** 숯 한 덩이. 금 간 자리로 불빛이 샌다 */
function coal(g: IconG, k: MotifKit, c: string, seed: number): void {
  const P = k.P;
  k.put(g, [k.part(k.blob(k.jitter([-11, -3, -4, -8, 6, -7, 12, -1, 10, 6, 0, 9, -9, 6], 1.2, seed), 0.3), P.ashDark, 0.8, P.inkSoft)]);
  k.stroke(g, [-7, 1, -2, -2, 2, 2, 7, -1], 2.4, 1.6, { color: c, smooth: false, profile: 'swell', seed });
}

def('ember', '금 사이로 빛나는 숯덩이', ['한 덩이', '숯 더미', '사그라든다'], (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.wisp;
  if (v === 0) {
    fire(g, k, 1, 2, 19, 26, c, 0.4);
    k.at(g, 0, 12, 0, 1.75, (q) => coal(g, q, c, 3));
    glints(g, k, [-17, -10, 3, 18, -15, 2.4], k.lighten(c, 0.4));
  } else if (v === 1) {
    k.put(g, [...fireParts(k, -7, 2, 10, 13, c, -0.5), ...fireParts(k, 6, -1, 12, 18, c, 0.4)]);
    k.at(g, -12, 17, 0.1, 1.15, (q) => coal(g, q, c, 5));
    k.at(g, 13, 17, -0.15, 1.15, (q) => coal(g, q, c, 8));
    k.at(g, 0, 7, 0, 1.2, (q) => coal(g, q, c, 2));
  } else {
    k.put(g, [k.part(k.ribbon([2, 0, -6, -9, 4, -17, -3, -27], 6.5, 1.4, { wobble: 0.3, profile: 'swell' }), P.ash, 0)], k.w * 0.7);
    k.at(g, 0, 12, 0, 1.75, (q) => coal(g, q, c, 6));
  }
});
