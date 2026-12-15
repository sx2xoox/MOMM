/**
 * 붓 획의 윤곽. 화면 막대와 단추는 전부 이 획으로 그린다(먹선: 닿는 데는 굵고 떼는 데는 가늘다).
 * 문자열(SVG path 의 d)만 만든다 — DOM 을 모른다.
 */
import { hash01 } from '@/core/math';

export interface StrokePoint {
  x: number;
  y: number;
  /** 그 자리에서 획의 굵기 */
  w: number;
}

const n2 = (v: number): string => String(Math.round(v * 100) / 100);

/** 부드러운 잡음 -1..1. 같은 seed 면 언제나 같은 값(그림이 켤 때마다 달라지지 않는다) */
function wobble(seed: number, t: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const s = f * f * (3 - 2 * f);
  const a = hash01(seed * 131 + i);
  const b = hash01(seed * 131 + i + 1);
  return (a + (b - a) * s) * 2 - 1;
}

/**
 * 붓의 눌림(0..1). t = 획을 따라간 정도. 닿자마자 굵어지고, 길게 가며 조금 빠지고, 떼면서 가늘어진다.
 * tail = 붓을 뗄 때 남는 굵기. 작으면 뾰족하게 빠지고, 크면 뭉툭하게 끊긴다. head = 붓이 닿는 순간의 굵기.
 */
export function pressure(t: number, tail = 0.05, head = 0.55): number {
  if (t <= 0) return head;
  if (t >= 1) return tail;
  if (t < 0.07) {
    const k = 1 - t / 0.07;
    return 1 - (1 - head) * k * k;
  }
  if (t < 0.76) return 1 - 0.3 * ((t - 0.07) / 0.69);
  const k = 1 - (t - 0.76) / 0.24;
  return tail + (0.7 - tail) * k * k;
}

/** 가운데 줄과 굵기에서 획의 테두리를 만든다. 머리는 둥글고 꼬리는 굵기를 따라 가늘어진다 */
export function strokeOutline(pts: readonly StrokePoint[]): string {
  const n = pts.length;
  if (n < 2) return '';
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(n - 1, i + 1)]!;
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    const h = p.w / 2;
    left.push(`${n2(p.x - ty * h)} ${n2(p.y + tx * h)}`);
    right.push(`${n2(p.x + ty * h)} ${n2(p.y - tx * h)}`);
  }
  const head = n2(pts[0]!.w / 2);
  return `M${left.join('L')}L${right.reverse().join('L')}A${head} ${head} 0 0 0 ${left[0]}Z`;
}

export interface RingOptions {
  /** 붓이 닿는 자리(도). 0 = 오른쪽, 90 = 아래 */
  start?: number;
  /** 돌아간 만큼(도). 360 이 못 되면 고리가 그만큼 열려 있다 */
  sweep?: number;
}

/** 붓으로 한 번 돌린 고리. 반지름 r, 가장 굵은 데가 width */
export function brushRing(r: number, width: number, seed: number, opts: RingOptions = {}): string {
  const start = ((opts.start ?? 150) * Math.PI) / 180;
  const sweep = ((opts.sweep ?? 338) * Math.PI) / 180;
  const steps = Math.max(24, Math.round(Math.abs(sweep) / (Math.PI / 60)));
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = start + sweep * t;
    // 손으로 돌린 원은 조금 찌그러진다
    const rr = r * (1 + 0.014 * wobble(seed, t * 3.1));
    const w = width * pressure(t) * (1 + 0.14 * wobble(seed + 9, t * 10));
    pts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr, w });
  }
  return strokeOutline(pts);
}

/** 짧은 획 하나. bow 만큼 옆으로 휜다(획 길이에 대한 비율). tail 은 pressure 의 것 */
export function brushLine(x0: number, y0: number, x1: number, y1: number, width: number, seed: number, bow = 0, tail = 0.05): string {
  const steps = 14;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const pts: StrokePoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const side = Math.sin(Math.PI * t) * bow;
    pts.push({
      x: x0 + dx * t - dy * side,
      y: y0 + dy * t + dx * side,
      // 짧은 획은 머리가 좁으면 혹처럼 보인다
      w: width * pressure(t, tail, 0.82) * (1 + 0.1 * wobble(seed, t * 4)),
    });
  }
  return strokeOutline(pts);
}
