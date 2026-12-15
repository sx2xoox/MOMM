/**
 * 여러 도안이 함께 쓰는 조각: 불길, 반짝임, 화살 꼬리 같은 것.
 * 같은 것을 같은 손으로 그려야 한 벌로 보인다.
 */
import type { IconG } from './api';
import type { MotifKit, Part, Pts } from './kit';

/**
 * 놋쇠: 방울 · 꽹과리 · 엽전 · 쇠테 같은 연장의 쇠붙이. 치자(금빛)는 주울 것의 색이라 연장에 쓰지 않는다:
 * 황토를 누런 종이 쪽으로 밝히고 재를 조금 섞어, 나무(황토)와는 갈리고 주울 것과는 헷갈리지 않게. lit = 밝힌 면
 */
export function brass(k: MotifKit, lit = 0): string {
  const c = k.mix(k.mix(k.P.ochre, k.P.paperAged, 0.3), k.P.ash, 0.08);
  return lit > 0 ? k.lighten(c, lit) : c;
}

/** 불길: 겉불 + 속불. (x, y) = 밑동 가운데 */
export function fire(g: IconG, k: MotifKit, x: number, y: number, w: number, h: number, c: string, lean = 0): void {
  k.put(g, fireParts(k, x, y, w, h, c, lean));
}

export function fireParts(k: MotifKit, x: number, y: number, w: number, h: number, c: string, lean = 0): Part[] {
  return [
    k.part(k.flame(x, y, w, h, lean), c, 0.7),
    k.part(k.flame(x + lean * w * 0.05, y - h * 0.05, w * 0.5, h * 0.55, lean * 0.7), k.lighten(c, 0.75), 0),
  ];
}

/**
 * 튀는 불티 몇 점. pts = [x, y, r, …]. 색 면이라 밤 바탕에서도 보인다.
 * 네 갈래 반짝임(✦)은 흔한 "마법" 표시라 쓰지 않는다: 먹 테를 두른 둥근 불티 하나와, 그 아래 더 작은 티 하나.
 */
export function glints(g: IconG, k: MotifKit, pts: Pts, c: string): void {
  if (!k.fine) return;
  const parts: Part[] = [];
  for (let i = 0, n = 0; i + 2 < pts.length; i += 3, n++) {
    const x = pts[i]!;
    const y = pts[i + 1]!;
    const r = pts[i + 2]!;
    // 티끌은 점마다 조금 다른 쪽으로 처진다 (한 손으로 튄 먹점처럼)
    const side = n % 2 === 0 ? -1 : 1;
    parts.push(k.part(k.disc(x, y, r * 0.5, n + 1, 0.08), c, 0));
    parts.push(k.part(k.disc(x + side * r * 0.55, y + r * 0.95, r * 0.26, n + 3, 0.08), c, 0));
  }
  k.put(g, parts, k.w * 0.7);
}

/** 붓으로 그은 화살: 굵기가 빠지는 띠 + 세모 촉. 부품으로 돌려준다 */
export function arrow(k: MotifKit, pts: Pts, w0: number, w1: number, head: number, c: string): Part[] {
  const n = pts.length;
  const ex = pts[n - 2]!;
  const ey = pts[n - 1]!;
  let dx = ex - pts[n - 4]!;
  let dy = ey - pts[n - 3]!;
  const d = Math.hypot(dx, dy) || 1;
  dx /= d;
  dy /= d;
  const tip = [ex + dx * head * 0.9, ey + dy * head * 0.9, ex - dy * head * 0.62 - dx * head * 0.25, ey + dx * head * 0.62 - dy * head * 0.25, ex + dy * head * 0.62 - dx * head * 0.25, ey - dx * head * 0.62 - dy * head * 0.25];
  return [k.part(k.ribbon(pts, w0, w1, { profile: 'even', wobble: 0.2 }), c, 0), k.part(k.poly(tip), c, 0)];
}

/** 끈 매듭 한 번: 가로로 감은 띠 */
export function band(k: MotifKit, x: number, y: number, w: number, h: number, rot: number, c: string): Part {
  return k.part(k.box(x, y, w, h, rot, Math.min(w, h) * 0.3), c, 0);
}

export interface BirdLook {
  /** 몸 색 */
  body: string;
  /** 어두운 몸일 때 왼쪽 위에 얹는 빛 면의 색 */
  rim?: string;
  /** 배의 색(까치의 흰 배) */
  belly?: string;
  /** 꼬리 길이 */
  tail: number;
  /** 부리를 벌렸다 */
  open?: boolean;
  /** 날개 색 */
  wing?: string;
}

/** 가지에 앉은 새(왼쪽을 본다). 원점 = 몸 가운데. 까마귀와 까치가 같은 틀을 쓴다 */
export function perchBird(g: IconG, k: MotifKit, o: BirdLook): void {
  const P = k.P;
  const tone = (path: Path2D, depth: number): Part => (o.rim ? k.part(path, o.body, -depth, o.rim) : k.part(path, o.body, depth));
  k.cord(g, [-3, 9, -4, 17], 1.5, P.ochre, false);
  k.cord(g, [3, 9, 3.5, 17], 1.5, P.ochre, false);
  const body = k.oval(0, 2, 13.5, 9.5, -0.38, 3);
  const beak = o.open
    ? [k.part(k.poly([-15, -13, -26, -14.5, -15.5, -9.5]), P.ashDark, 0), k.part(k.poly([-15.5, -8.5, -23.5, -4.5, -14, -5.5]), P.ashDark, 0)]
    : [k.part(k.poly([-15.5, -12, -26.5, -8.5, -15, -5.5]), P.ashDark, 0)];
  k.put(g, [...beak, tone(k.feather(7, 2, o.tail, 9.5, 0.72, 0.08), 0.5), tone(body, 0.9), tone(k.disc(-10, -9, 7.8, 5), 0.7)]);
  if (o.belly) k.clipped(g, body, () => k.flat(g, k.oval(-4, 8, 10, 6.5, -0.3), o.belly!));
  k.put(g, [k.part(k.feather(-5, -1, 19, 9.5, 0.5, 0.1), o.wing ?? o.body, 0)], k.w * 0.7);
  k.dot(g, -11.5, -10.5, 2.3, P.paperLit);
  k.dot(g, -11.9, -10.5, 1.1);
}

/**
 * 소용돌이 띠. (x, y) = 중심. 반지름 r0 에서 r1 로, a0 에서 turns 바퀴 돌며 풀린다.
 * w0·w1 = 시작·끝 굵기
 */
export function swirl(k: MotifKit, x: number, y: number, r0: number, r1: number, a0: number, turns: number, w0: number, w1: number): Path2D {
  const pts: number[] = [];
  const n = Math.max(6, Math.round(Math.abs(turns) * 12));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = a0 + t * turns * Math.PI * 2;
    const r = r0 + (r1 - r0) * t;
    pts.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  return k.ribbon(pts, w0, w1, { wobble: 0.15, profile: 'even' });
}

const TAU = Math.PI * 2;

/** 엽전 한 닢. 네모 구멍은 정말 뚫려 있다 */
export function coinAt(g: IconG, k: MotifKit, x: number, y: number, r: number, c: string, rot = 0): void {
  k.at(g, x, y, rot, r / 20, (q) => {
    q.put(g, [q.part(q.annulus(0, 0, 20, 5.2, true), c, 1)]);
    if (!q.fine) return;
    g.strokeStyle = q.darken(c, 0.38);
    g.lineWidth = 1.3;
    g.beginPath();
    g.arc(0, 0, 16.4, 0, TAU);
    g.stroke();
    g.strokeRect(-7.4, -7.4, 14.8, 14.8);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      q.stroke(g, [Math.cos(a) * 10, Math.sin(a) * 10, Math.cos(a) * 14.5, Math.sin(a) * 14.5], 2.6, 2.2, { profile: 'even', smooth: false, color: q.darken(c, 0.38) });
    }
  });
}

/** 감 한 알. 원점 = 가운데 */
export function persimmonAt(g: IconG, k: MotifKit, x: number, y: number, s: number, c: string, bite = false): void {
  const P = k.P;
  k.at(g, x, y, 0, s, (q) => {
    const fruit = q.blob([-18, -4, -14, -15, 0, -17.5, 14, -15, 18, -4, 16, 10, 8, 19, -8, 19, -16, 10], 0.58);
    if (bite) {
      g.save();
      const keep = new Path2D();
      keep.rect(-40, -40, 80, 80);
      keep.arc(19, -9, 12.5, 0, TAU);
      g.clip(keep, 'evenodd');
    }
    q.put(g, [q.part(fruit, c, 1.1)]);
    if (bite) {
      g.restore();
      // 베어 문 자리의 속살
      q.clipped(g, fruit, () => q.put(g, [q.part(q.annulus(19, -9, 16, 12.5), q.lighten(c, 0.6), 0)], q.w * 0.8));
    }
    q.hair(g, [-11, -5, -12.5, 4, -9, 11], 2.6, 0.9, { color: q.lighten(c, 0.6) });
    // 꼭지
    q.put(g, [q.part(q.bar(0, -17, -1, -22, 1.5), P.henBrown, 0), q.part(q.star(-0.5, -15.5, 9.5, 4, 0.42, 0.3), q.darken(P.venom, 0.35), 0)], q.w * 0.85);
  });
}


const PI = Math.PI;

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

/** 닭 발자국. 원점 = 발바닥, 발가락은 위(−y)로 */
export function footParts(k: MotifKit, x: number, y: number, s: number, rot: number, c: string): Part[] {
  const p = (pts: number[]): number[] => k.place(pts, x, y, rot, s);
  const toe = (a: number, len: number): Part => {
    const e = p([Math.sin(a) * len, -Math.cos(a) * len]);
    const o = p([0, 0]);
    return k.part(k.limb(o[0]!, o[1]!, 2.9 * s, e[0]!, e[1]!, 1.1 * s), c, 0);
  };
  const o = p([0, 0]);
  return [toe(-0.92, 19), toe(0, 24), toe(0.92, 19), toe(PI, 8), k.part(k.disc(o[0]!, o[1]!, 4.2 * s, 2), c, 0)];
}
