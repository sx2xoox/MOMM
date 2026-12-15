/**
 * 2차 거르개(RBJ cookbook)와 작은 도우미.
 */
import type { FilterSpec, FilterType } from '../recipe';
import { curveArray, isConst } from './curve';

export class Biquad {
  b0 = 1;
  b1 = 0;
  b2 = 0;
  a1 = 0;
  a2 = 0;
  private z1 = 0;
  private z2 = 0;

  set(type: FilterType, f: number, q: number, db: number, sr: number): void {
    const fc = Math.min(Math.max(f, 10), sr * 0.45);
    const w = (2 * Math.PI * fc) / sr;
    const cs = Math.cos(w);
    const sn = Math.sin(w);
    const alpha = sn / (2 * Math.max(0.05, q));
    let b0: number;
    let b1: number;
    let b2: number;
    let a0: number;
    let a1: number;
    let a2: number;
    switch (type) {
      case 'lp':
        b0 = (1 - cs) / 2;
        b1 = 1 - cs;
        b2 = (1 - cs) / 2;
        a0 = 1 + alpha;
        a1 = -2 * cs;
        a2 = 1 - alpha;
        break;
      case 'hp':
        b0 = (1 + cs) / 2;
        b1 = -(1 + cs);
        b2 = (1 + cs) / 2;
        a0 = 1 + alpha;
        a1 = -2 * cs;
        a2 = 1 - alpha;
        break;
      case 'bp':
        // 봉우리 높이가 1 인 띠거르개
        b0 = alpha;
        b1 = 0;
        b2 = -alpha;
        a0 = 1 + alpha;
        a1 = -2 * cs;
        a2 = 1 - alpha;
        break;
      case 'notch':
        b0 = 1;
        b1 = -2 * cs;
        b2 = 1;
        a0 = 1 + alpha;
        a1 = -2 * cs;
        a2 = 1 - alpha;
        break;
      case 'peak': {
        const A = Math.pow(10, db / 40);
        b0 = 1 + alpha * A;
        b1 = -2 * cs;
        b2 = 1 - alpha * A;
        a0 = 1 + alpha / A;
        a1 = -2 * cs;
        a2 = 1 - alpha / A;
        break;
      }
      case 'ls': {
        const A = Math.pow(10, db / 40);
        const s = 2 * Math.sqrt(A) * alpha;
        b0 = A * (A + 1 - (A - 1) * cs + s);
        b1 = 2 * A * (A - 1 - (A + 1) * cs);
        b2 = A * (A + 1 - (A - 1) * cs - s);
        a0 = A + 1 + (A - 1) * cs + s;
        a1 = -2 * (A - 1 + (A + 1) * cs);
        a2 = A + 1 + (A - 1) * cs - s;
        break;
      }
      case 'hs': {
        const A = Math.pow(10, db / 40);
        const s = 2 * Math.sqrt(A) * alpha;
        b0 = A * (A + 1 + (A - 1) * cs + s);
        b1 = -2 * A * (A - 1 + (A + 1) * cs);
        b2 = A * (A + 1 + (A - 1) * cs - s);
        a0 = A + 1 - (A - 1) * cs + s;
        a1 = 2 * (A - 1 - (A + 1) * cs);
        a2 = A + 1 - (A - 1) * cs - s;
        break;
      }
    }
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = a1 / a0;
    this.a2 = a2 / a0;
  }

  reset(): void {
    this.z1 = 0;
    this.z2 = 0;
  }

  tick(x: number): number {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}

/** 계수를 다시 셈하는 간격(표본). 움직이는 거르개는 이만큼씩 끊어 따라간다 */
const CTRL = 32;

/** buf 를 제자리에서 거른다 */
export function applyFilter(buf: Float32Array, spec: FilterSpec, sr: number): void {
  const bq = new Biquad();
  const q = spec.q ?? 0.707;
  const db = spec.db ?? 0;
  const n = buf.length;
  if (isConst(spec.f)) {
    bq.set(spec.type, spec.f as number, q, db, sr);
    for (let i = 0; i < n; i++) buf[i] = bq.tick(buf[i]!);
    return;
  }
  const f = curveArray(spec.f, n, sr, true);
  for (let i = 0; i < n; i++) {
    if (i % CTRL === 0) bq.set(spec.type, f[i]!, q, db, sr);
    buf[i] = bq.tick(buf[i]!);
  }
}

/** 나란한 띠거르개 묶음의 합을 돌려준다 */
export function formantBank(
  buf: Float32Array,
  formants: readonly { f: FilterSpec['f']; q?: number; gain?: number }[],
  sr: number,
): Float32Array {
  const n = buf.length;
  const out = new Float32Array(n);
  for (const fm of formants) {
    const bq = new Biquad();
    const q = fm.q ?? 6;
    const g = fm.gain ?? 1;
    if (isConst(fm.f)) {
      bq.set('bp', fm.f as number, q, 0, sr);
      for (let i = 0; i < n; i++) out[i]! += bq.tick(buf[i]!) * g;
    } else {
      const f = curveArray(fm.f, n, sr, true);
      for (let i = 0; i < n; i++) {
        if (i % CTRL === 0) bq.set('bp', f[i]!, q, 0, sr);
        out[i]! += bq.tick(buf[i]!) * g;
      }
    }
  }
  return out;
}

/** 부드럽게 찌그러뜨린다. amount 0..1 */
export function drive(buf: Float32Array, amount: number): void {
  if (amount <= 0) return;
  const k = 1 + amount * 7;
  const norm = 1 / Math.tanh(k);
  for (let i = 0; i < buf.length; i++) buf[i] = Math.tanh(buf[i]! * k) * norm;
}

/** 아주 낮은 떨림(DC)을 걷어 낸다 */
export function dcBlock(buf: Float32Array, sr: number): void {
  const r = 1 - (2 * Math.PI * 18) / sr;
  let x1 = 0;
  let y1 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i]!;
    const y = x - x1 + r * y1;
    x1 = x;
    y1 = y;
    buf[i] = y;
  }
}
