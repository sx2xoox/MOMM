/**
 * 밤손님 여덟의 얼굴. 도안 이름 = 밤손님 id.
 * 털은 차거나 무던한 색이고, 저마다 옥빛을 한 군데 지닌다. 닭(더운 색)과 섞이지 않는다.
 */
import type { IconG } from '../api';
import type { MotifKit } from '../kit';
import { motifGroup } from '../registry';

const def = motifGroup('guests');
const PI = Math.PI;
const VS = ['평소', '쓰러졌다'];

/** 감은 눈 한 쌍 */
function shut(g: IconG, k: MotifKit, x: number, y: number, r: number, color?: string): void {
  for (const s of [-1, 1]) k.stroke(g, [s * (x - r * 1.35), y - r * 0.3, s * x, y + r * 0.7, s * (x + r * 1.35), y - r * 0.3], r * 0.95, r * 0.6, { profile: 'swell', color });
}

/** 먹점 눈 한 쌍. down = 감았다 */
function eyes(g: IconG, k: MotifKit, x: number, y: number, r: number, down: boolean): void {
  if (down) return shut(g, k, x, y, r);
  for (const s of [-1, 1]) {
    k.dot(g, s * x, y, r);
    if (k.fine) k.dot(g, s * x - r * 0.3, y - r * 0.38, r * 0.34, k.P.paperLit);
  }
}

/** 수염 */
function whiskers(g: IconG, k: MotifKit, x: number, y: number, len: number): void {
  for (const s of [-1, 1]) {
    k.hair(g, [s * x, y, s * (x + len), y - 2.5], 1.1, 0.4);
    k.hair(g, [s * x, y + 2.5, s * (x + len * 0.9), y + 3.5], 1.1, 0.4);
  }
}

def('jokjebi', '머리띠 맨 족제비 얼굴', VS, (g, v, tint, k) => {
  const P = k.P;
  // 몸 그림(src/render/rigs/creatures/jokjebi.ts)의 잿빛 푸른 털과 검은 머리띠에 맞춘다
  const c = tint ?? k.mix(P.moon, P.indigoLit, 0.33);
  const band = P.inkSoft;
  const head = k.blob([-17, -4, -14, -16, 0, -20, 14, -16, 17, -4, 11, 12, 0, 23, -11, 12], 0.5);
  k.put(g, [
    // 머리띠 끝이 날린다
    k.part(k.ribbon([14, -12, 22, -16, 28, -11], 5.5, 2.8, { wobble: 0.3 }), band, 0),
    k.part(k.ribbon([14, -10, 21, -6, 25, 2], 5.5, 2.6, { wobble: 0.3 }), band, 0),
    k.part(k.disc(-15.5, -13, 5.6, 2), c, 0),
    k.part(k.disc(15.5, -13, 5.6, 4), c, 0),
    k.part(head, c, 0),
  ]);
  k.flat(g, k.disc(-16.2, -13.4, 2.6, 1), k.darken(c, 0.3));
  k.clipped(g, head, () => {
    k.flat(g, k.oval(0, 17, 11, 14), P.paperLit);
    k.flat(g, k.box(0, -11.5, 46, 7, -0.04), band);
  });
  k.veil(g, head);
  k.put(g, [k.part(k.box(16, -11.5, 5.5, 8, 0.1, 2), P.jade, 0)], k.w * 0.75);
  eyes(g, k, 7, -1.5, 2.7, v === 1);
  k.flat(g, k.oval(0, 10, 3.3, 2.4), P.ink);
  k.hair(g, [-5, 15, -2.3, 17, 0, 13.5, 2.3, 17, 5, 15], 1.3, 1.1, { profile: 'even' });
  whiskers(g, k, 8, 12, 9);
});

def('yeou', '구슬을 곁에 둔 여우 얼굴', VS, (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.moon;
  const head = k.blob([-22, -1, -12, -13, 0, -15, 12, -13, 22, -1, 10, 10, 0, 22, -10, 10], 0.42);
  const earL = k.poly([-20, -5, -19, -28, -5, -14]);
  const earR = k.poly([20, -5, 19, -28, 5, -14]);
  k.put(g, [k.part(earL, c, 0), k.part(earR, c, 0), k.part(head, c, 0)]);
  // 귀 끝은 쪽빛
  k.clipped(g, earL, () => k.flat(g, k.box(-16, -27, 16, 13, 0.25), P.indigoLit));
  k.clipped(g, earR, () => k.flat(g, k.box(16, -27, 16, 13, -0.25), P.indigoLit));
  k.clipped(g, head, () => k.flat(g, k.blob([-8, -16, 0, -18, 8, -16, 3, -6, 0, 6, -3, -6], 0.4), k.mix(c, P.indigoLit, 0.3)));
  k.veil(g, head);
  if (v === 1) shut(g, k, 9, -2, 2.6);
  else
    for (const s of [-1, 1]) {
      // 가늘게 째진 눈
      k.flat(g, k.blob([s * 4.5, -1, s * 8.5, -5.5, s * 14, -6.5, s * 10, -1.5], 0.45), P.ink);
      if (k.fine) k.dot(g, s * 9, -3.6, 0.9, P.paperLit);
    }
  k.flat(g, k.oval(0, 18.5, 3, 2.4), P.ink);
  k.hair(g, [-16, 2, -11, 5], 1.2, 0.5);
  k.hair(g, [16, 2, 11, 5], 1.2, 0.5);
  // 구슬
  k.put(g, [k.part(k.disc(20, 17, 6, 3), P.celadon, 0.5, P.jade)], k.w * 0.85);
  if (k.fine) k.dot(g, 18, 15, 1.4, P.white);
});

def('bueongi', '눈이 큰 부엉이 얼굴', VS, (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? k.mix(P.ashDark, P.indigoLit, 0.45);
  const rim = k.lighten(c, 0.2);
  const head = k.blob([-21, 3, -19, -11, -9, -16, 0, -13, 9, -16, 19, -11, 21, 3, 13, 18, 0, 22, -13, 18], 0.5);
  k.put(g, [k.part(k.poly([-20, -8, -23, -26, -7, -15]), c, -0.6, rim), k.part(k.poly([20, -8, 23, -26, 7, -15]), c, 0), k.part(head, c, -1, rim)]);
  k.clipped(g, head, () => {
    // 가슴 깃
    for (const [x, y] of [[-8, 17], [0, 19], [8, 17], [-4, 13], [4, 13]]) k.flat(g, k.sector(x!, y!, 0, 3.6, 0, PI), k.lighten(c, 0.42));
  });
  k.put(g, [k.part(k.disc(-9.5, -1, 10.2, 2), P.paperLit, 0), k.part(k.disc(9.5, -1, 10.2, 5), P.paperLit, 0)], k.w * 0.7);
  if (v === 1) shut(g, k, 9.5, -1, 3.6);
  else {
    k.put(g, [k.part(k.disc(-9.5, -1, 6.6, 1), P.jade, 0), k.part(k.disc(9.5, -1, 6.6, 3), P.jade, 0)], k.w * 0.6);
    k.dot(g, -9.5, -1, 3.3);
    k.dot(g, 9.5, -1, 3.3);
    if (k.fine) {
      k.dot(g, -11, -2.6, 1.2, P.white);
      k.dot(g, 8, -2.6, 1.2, P.white);
    }
  }
  k.put(g, [k.part(k.poly([-3.4, 5, 3.4, 5, 0, 12.5]), P.paperAged, 0)], k.w * 0.7);
});

def('sak', '이마에 줄 난 삵 얼굴', VS, (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.paperShade;
  const head = k.blob([-22, 1, -17, -13, 0, -17, 17, -13, 22, 1, 14, 15, 0, 20, -14, 15], 0.55);
  const earL = k.blob([-21, -8, -18, -25, -6, -15], 0.25);
  const earR = k.blob([21, -8, 18, -25, 6, -15], 0.25);
  k.put(g, [k.part(earL, c, 0), k.part(earR, c, 0), k.part(head, c, 0)]);
  k.flat(g, k.blob([-17.5, -11, -16.5, -20, -10.5, -15], 0.25), P.inkSoft);
  k.flat(g, k.blob([17.5, -11, 16.5, -20, 10.5, -15], 0.25), P.inkSoft);
  k.clipped(g, head, () => {
    k.flat(g, k.oval(0, 13, 11, 9.5), P.paperLit);
    // 이마의 흰 줄 둘
    k.flat(g, k.ribbon([-3.2, 1, -3.6, -8, -5, -18], 2.6, 3.2, { profile: 'even' }), P.paperLit);
    k.flat(g, k.ribbon([3.2, 1, 3.6, -8, 5, -18], 2.6, 3.2, { profile: 'even' }), P.paperLit);
    k.flat(g, k.ribbon([0, -4, 0, -18], 2.4, 3.4, { profile: 'even' }), P.inkSoft);
    k.flat(g, k.ribbon([-8.5, -9, -10, -18], 2.2, 3, { profile: 'even' }), P.inkSoft);
    k.flat(g, k.ribbon([8.5, -9, 10, -18], 2.2, 3, { profile: 'even' }), P.inkSoft);
    // 볼의 점
    for (const s of [-1, 1]) {
      k.flat(g, k.oval(s * 17, 1, 2.6, 1.7, s * 0.3), P.inkSoft);
      k.flat(g, k.oval(s * 15.5, 8, 2.4, 1.6, s * -0.2), P.inkSoft);
    }
  });
  k.veil(g, head);
  if (v === 1) shut(g, k, 8.5, 1, 2.6);
  else {
    k.put(g, [k.part(k.oval(-8.5, 0.5, 4.8, 4.2, 0.25, 2), P.celadon, 0), k.part(k.oval(8.5, 0.5, 4.8, 4.2, -0.25, 3), P.celadon, 0)], k.w * 0.6);
    k.flat(g, k.ellipse(-8.5, 0.5, 1.5, 3.7), P.ink);
    k.flat(g, k.ellipse(8.5, 0.5, 1.5, 3.7), P.ink);
  }
  k.flat(g, k.poly([-2.8, 7, 2.8, 7, 0, 10.4]), P.ink);
  k.hair(g, [-4.5, 14, -1.5, 14.5, 0, 11, 1.5, 14.5, 4.5, 14], 1.2, 1, { profile: 'even' });
  whiskers(g, k, 9.5, 11.5, 10);
});

def('dokkaebi', '뿔 하나 난 도깨비 얼굴', VS, (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? k.mix(P.indigoLit, P.ice, 0.5);
  const head = k.blob([-20, -2, -16, -13, 0, -15, 16, -13, 20, -2, 17, 13, 0, 21, -17, 13], 0.6);
  // 헝클어진 머리
  const mane = k.poly([-20, 4, -27, -3, -21, -7, -26, -15, -17, -14, -17, -22, -8, -16, 8, -16, 17, -22, 17, -14, 26, -15, 21, -7, 27, -3, 20, 4]);
  k.put(g, [k.part(mane, P.ashDark, -0.7, P.ash)]);
  k.put(g, [k.part(k.poly([-6, -12, 2, -30, 7.5, -12]), P.paperAged, 0.5), k.part(head, c, 0)]);
  k.clipped(g, head, () => k.flat(g, k.oval(0, -15, 15, 5), P.ashDark));
  k.veil(g, head);
  // 뿔의 옥 테
  k.put(g, [k.part(k.box(0.6, -15.5, 12.5, 4.4, 0.04, 1.6), P.jade, 0)], k.w * 0.75);
  for (const s of [-1, 1]) k.stroke(g, [s * 3.5, -6.5, s * 9, -9, s * 14.5, -7], 3, 1.6);
  if (v === 1) shut(g, k, 8.5, -1.5, 2.8);
  else {
    k.put(g, [k.part(k.disc(-8.5, -1.5, 5, 2), P.paperLit, 0), k.part(k.disc(8.5, -1.5, 5, 5), P.paperLit, 0)], k.w * 0.6);
    k.dot(g, -7.5, -1, 2.3);
    k.dot(g, 9.5, -1, 2.3);
  }
  k.hair(g, [-2, 4.5, 0, 6, 2, 4.5], 1.3, 1.1, { profile: 'even' });
  if (v === 1) k.stroke(g, [-8, 12, 0, 10.5, 8, 12], 2, 1.6, { profile: 'swell' });
  else {
    // 웃는 입과 아랫니 둘
    k.flat(g, k.blob([-11, 8.5, 0, 10.5, 11, 8.5, 7, 15.5, 0, 17, -7, 15.5], 0.5), P.ink);
    k.flat(g, k.poly([-8.2, 15, -6.2, 8.8, -4, 15.8]), P.paperLit);
    k.flat(g, k.poly([8.2, 15, 6.2, 8.8, 4, 15.8]), P.paperLit);
  }
});

def('neoguri', '눈가가 검은 너구리 얼굴', VS, (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.ash;
  const head = k.blob([-24, 2, -17, -13, 0, -18, 17, -13, 24, 2, 13, 13, 0, 17, -13, 13], 0.5);
  // 턱 밑에 맨 보따리 매듭
  k.put(g, [k.part(k.drop(-3, 18, 4.6, 9, PI * 0.72), P.jade, 0), k.part(k.drop(3, 18, 4.6, 9, PI * 0.28), P.jade, 0)]);
  k.put(g, [k.part(k.disc(-15.5, -14.5, 6.6, 2), c, 0), k.part(k.disc(15.5, -14.5, 6.6, 4), c, 0), k.part(head, c, 0)]);
  k.flat(g, k.disc(-15.5, -14.5, 3.2, 1), P.inkSoft);
  k.flat(g, k.disc(15.5, -14.5, 3.2, 1), P.inkSoft);
  k.clipped(g, head, () => {
    k.flat(g, k.oval(0, -16, 11, 8), k.lighten(c, 0.55));
    k.flat(g, k.oval(0, 11, 9.5, 9), P.paperLit);
    // 눈가의 검은 얼룩
    k.flat(g, k.oval(-11, 0.5, 9.5, 6, 0.5), P.inkSoft);
    k.flat(g, k.oval(11, 0.5, 9.5, 6, -0.5), P.inkSoft);
  });
  k.veil(g, head);
  k.put(g, [k.part(k.box(0, 18.5, 6, 5, 0, 2), P.jade, 0)], k.w * 0.75);
  if (v === 1) shut(g, k, 9, 0, 2.5, P.paperLit);
  else {
    k.dot(g, -9, -0.5, 3, P.paperLit);
    k.dot(g, 9, -0.5, 3, P.paperLit);
    k.dot(g, -8.6, -0.3, 1.5);
    k.dot(g, 8.6, -0.3, 1.5);
  }
  k.flat(g, k.oval(0, 6.5, 3.4, 2.5), P.ink);
  k.hair(g, [-4, 11.5, -1.5, 12.5, 0, 9.5, 1.5, 12.5, 4, 11.5], 1.2, 1, { profile: 'even' });
});

def('dukkeobi', '눈이 불거진 두꺼비 얼굴', VS, (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? k.mix(P.venom, P.ashDark, 0.42);
  const head = k.blob([-25, 5, -19, -6, -9, -8, 0, -7, 9, -8, 19, -6, 25, 5, 17, 16, 0, 20, -17, 16], 0.55);
  k.put(g, [k.part(k.disc(-11.5, -10.5, 9.2, 2), c, 0), k.part(k.disc(11.5, -10.5, 9.2, 5), c, 0), k.part(head, c, 0)]);
  k.clipped(g, head, () => {
    k.flat(g, k.oval(0, 21, 19, 9.5), k.lighten(c, 0.5));
    if (k.fine) for (const [x, y, r] of [[-19, 3, 1.8], [-15, -1, 1.3], [19, 2, 1.8], [16, 7, 1.3], [0, -3, 1.5]]) k.flat(g, k.disc(x!, y!, r!, 1), k.darken(c, 0.3));
  });
  k.veil(g, head);
  if (v === 1) shut(g, k, 11.5, -11, 3);
  else {
    k.put(g, [k.part(k.disc(-11.5, -11, 5.6, 1), P.celadon, 0), k.part(k.disc(11.5, -11, 5.6, 3), P.celadon, 0)], k.w * 0.6);
    k.flat(g, k.box(-11.5, -11, 7.4, 2.6, 0, 1.2), P.ink);
    k.flat(g, k.box(11.5, -11, 7.4, 2.6, 0, 1.2), P.ink);
  }
  k.dot(g, -2.6, 1, 1.1);
  k.dot(g, 2.6, 1, 1.1);
  k.stroke(g, [-18, 7, -9, 10.5, 0, 11.5, 9, 10.5, 18, 7], 1.6, 1.6, { profile: 'swell' });
});

def('horangi', '눈이 따로 노는 호랑이 얼굴', VS, (g, v, tint, k) => {
  const P = k.P;
  const c = tint ?? P.paperLit;
  const head = k.blob([-24, 0, -18, -15, 0, -19, 18, -15, 24, 0, 16, 15, 0, 21, -16, 15], 0.55);
  k.put(g, [k.part(k.disc(-16.5, -16, 6.8, 2), c, 0), k.part(k.disc(16.5, -16, 6.8, 4), c, 0), k.part(head, c, 0)]);
  k.flat(g, k.disc(-16.5, -16, 3.2, 1), P.inkSoft);
  k.flat(g, k.disc(16.5, -16, 3.2, 1), P.inkSoft);
  k.clipped(g, head, () => {
    // 줄무늬: 이마 셋, 볼 둘씩
    k.flat(g, k.ribbon([0, -20, 0, -9], 4.6, 1, { profile: 'taper' }), P.ink);
    for (const s of [-1, 1]) {
      k.flat(g, k.ribbon([s * 8, -19, s * 6.5, -10], 4, 1, { profile: 'taper' }), P.ink);
      k.flat(g, k.ribbon([s * 25, -4, s * 15, -2], 4.4, 1, { profile: 'taper' }), P.ink);
      k.flat(g, k.ribbon([s * 24, 5, s * 15.5, 5.5], 4.4, 1, { profile: 'taper' }), P.ink);
      k.flat(g, k.ribbon([s * 19, 13, s * 13, 11], 3.6, 1, { profile: 'taper' }), P.ink);
    }
  });
  k.veil(g, head);
  if (v === 1) shut(g, k, 9, -3, 3);
  else {
    // 민화 호랑이의 얼빠진 눈: 눈동자가 서로 딴 데를 본다
    k.put(g, [k.part(k.disc(-9, -3, 6.2, 2), P.celadon, 0), k.part(k.disc(9, -3, 6.2, 5), P.celadon, 0)], k.w * 0.6);
    k.dot(g, -6.8, -2, 2.4);
    k.dot(g, 9.6, -5, 2.4);
  }
  k.put(g, [k.part(k.disc(-4.6, 10.5, 5.2, 3), P.white, 0), k.part(k.disc(4.6, 10.5, 5.2, 6), P.white, 0)], k.w * 0.6);
  k.flat(g, k.blob([-3.6, 4.5, 3.6, 4.5, 0, 8.6], 0.3), P.ink);
  if (k.fine) for (const [x, y] of [[-6.5, 10], [-4, 12.5], [6.5, 10], [4, 12.5]]) k.dot(g, x!, y!, 0.75);
  whiskers(g, k, 10.5, 10, 10);
});
