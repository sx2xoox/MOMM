/**
 * 꺾은선과 세기 곡선을 표본 배열로 편다.
 */
import type { Curve, Env, Pt, Strike } from '../recipe';

/** 셈에 쓰는 표본율. 기기와 무관하게 같은 소리가 구워진다(재생 때 브라우저가 맞춘다) */
export const RENDER_SR = 44100;

export const isConst = (c: Curve | undefined): c is number | undefined => typeof c !== 'object';

/** 꺾은선의 마지막 시각 */
export function curveEnd(c: Curve): number {
  if (typeof c === 'number') return 0;
  return c.length > 0 ? c[c.length - 1]![0] : 0;
}

/** t 초에서의 값. log 면 높이처럼 배수로 잇는다 */
export function curveAt(c: Curve, t: number, log = false): number {
  if (typeof c === 'number') return c;
  const n = c.length;
  if (n === 0) return 0;
  if (t <= c[0]![0]) return c[0]![1];
  for (let i = 1; i < n; i++) {
    const b = c[i]!;
    if (t < b[0]) {
      const a = c[i - 1]!;
      const u = (t - a[0]) / (b[0] - a[0] || 1e-9);
      if (log && a[1] > 0 && b[1] > 0) return a[1] * Math.pow(b[1] / a[1], u);
      return a[1] + (b[1] - a[1]) * u;
    }
  }
  return c[n - 1]![1];
}

/** 꺾은선을 표본마다의 값으로. log 면 구간을 배수로 잇는다(음높이) */
export function curveArray(c: Curve, n: number, sr: number, log = false): Float32Array {
  const out = new Float32Array(n);
  if (typeof c === 'number') {
    out.fill(c);
    return out;
  }
  const pts = c as readonly Pt[];
  if (pts.length === 0) return out;
  let seg = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    while (seg < pts.length - 1 && t >= pts[seg + 1]![0]) seg++;
    const a = pts[seg]!;
    if (seg >= pts.length - 1 || t <= a[0]) {
      out[i] = t <= pts[0]![0] ? pts[0]![1] : pts[pts.length - 1]![1];
      continue;
    }
    const b = pts[seg + 1]!;
    const u = (t - a[0]) / (b[0] - a[0] || 1e-9);
    out[i] = log && a[1] > 0 && b[1] > 0 ? a[1] * Math.pow(b[1] / a[1], u) : a[1] + (b[1] - a[1]) * u;
  }
  return out;
}

export const isStrike = (e: Env): e is Strike => !Array.isArray(e);

/** 세기 곡선의 길이(초) */
export function envDuration(e: Env): number {
  if (isStrike(e)) return (e.a ?? 0) + (e.h ?? 0) + e.d;
  return curveEnd(e as readonly Pt[]);
}

/** -60dB 까지 d 초가 걸리는 사그라짐의 지수 */
const T60 = 6.9078;

/** 세기 곡선을 표본마다의 값으로. 끝은 딸깍 소리가 나지 않게 0 으로 닿는다 */
export function envArray(e: Env, n: number, sr: number): Float32Array {
  const out = new Float32Array(n);
  if (isStrike(e)) {
    const a = Math.max(0, e.a ?? 0);
    const h = Math.max(0, e.h ?? 0);
    const d = Math.max(1e-4, e.d);
    const na = Math.round(a * sr);
    const nh = na + Math.round(h * sr);
    const k = T60 / (d * sr);
    for (let i = 0; i < n; i++) {
      if (i < na) {
        // 오르는 쪽은 살짝 둥글게(딱딱한 모서리는 딸깍거린다)
        const u = (i + 1) / (na + 1);
        out[i] = u * (2 - u);
      } else if (i < nh) out[i] = 1;
      else out[i] = Math.exp(-k * (i - nh));
    }
  } else {
    const raw = curveArray(e as readonly Pt[], n, sr);
    // 꺾이는 자리를 2ms 로 무디게 한다
    const c = 1 - Math.exp(-1 / (0.002 * sr));
    let y = raw[0] ?? 0;
    for (let i = 0; i < n; i++) {
      y += (raw[i]! - y) * c;
      out[i] = y;
    }
  }
  // 꼬리 3ms 는 반드시 0 으로
  const tail = Math.min(n, Math.round(0.003 * sr));
  for (let i = 0; i < tail; i++) out[n - 1 - i]! *= i / tail;
  return out;
}
