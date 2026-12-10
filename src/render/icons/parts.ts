/**
 * 여러 도안이 함께 쓰는 조각: 불길, 반짝임, 화살 꼬리 같은 것.
 * 같은 것을 같은 손으로 그려야 한 벌로 보인다.
 */
import type { IconG } from './api';
import type { MotifKit, Part, Pts } from './kit';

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

/** 반짝임 몇 개. pts = [x, y, r, …]. 색 면이라 밤 바탕에서도 보인다 */
export function glints(g: IconG, k: MotifKit, pts: Pts, c: string): void {
  if (!k.fine) return;
  const parts: Part[] = [];
  for (let i = 0; i + 2 < pts.length; i += 3) parts.push(k.part(k.spark(pts[i]!, pts[i + 1]!, pts[i + 2]!), c, 0));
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
