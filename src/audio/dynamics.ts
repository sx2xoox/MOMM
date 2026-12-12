/**
 * 누르개·끝막이·울림방의 셈. 소리를 내지 않는 순수 함수만 둔다(Node 에서 시험한다).
 */
import { makeRand } from './dsp/sources';

const dbToLin = (d: number): number => Math.pow(10, d / 20);
const linToDb = (v: number): number => 20 * Math.log10(v);

/**
 * DynamicsCompressorNode 는 제 설정에 맞춰 스스로 소리를 키운다(끌 수 없다).
 * 그 배수를 같은 식으로 셈해 돌려준다 — 뒤에서 1/배수 를 곱하면 작은 소리는 그대로 지나간다.
 * 식은 브라우저들이 함께 쓰는 구현(무릎 곡선의 k 를 이분법으로 찾고, 0dB 입력의 줄어든 값을 0.6 제곱)을 따랐다.
 */
export function compressorMakeup(thresholdDb: number, kneeDb: number, ratio: number): number {
  const linT = dbToLin(thresholdDb);
  const knee = (x: number, k: number): number => (x < linT ? x : linT + (1 - Math.exp(-k * (x - linT))) / k);
  const slopeAt = (x: number, k: number): number => {
    if (x < linT) return 1;
    const x2 = x * 1.001;
    return (linToDb(knee(x2, k)) - linToDb(knee(x, k))) / (linToDb(x2) - linToDb(x));
  };
  const want = 1 / ratio;
  const kneeEndDb = thresholdDb + kneeDb;
  const kneeEnd = dbToLin(kneeEndDb);
  let lo = 0.1;
  let hi = 10000;
  let k = 5;
  for (let i = 0; i < 15; i++) {
    if (slopeAt(kneeEnd, k) < want) hi = k;
    else lo = k;
    k = Math.sqrt(lo * hi);
  }
  const yKneeDb = linToDb(knee(kneeEnd, k));
  const full = 1 < kneeEnd ? knee(1, k) : dbToLin(yKneeDb + want * (0 - kneeEndDb));
  return Math.pow(1 / full, 0.6);
}

/** 끝막이: knee 까지는 그대로, 그 위는 둥글게 눕혀 ceiling 을 넘지 않는다 */
export function softClip(x: number, knee: number, ceiling: number): number {
  const a = Math.abs(x);
  if (a <= knee) return x;
  const span = ceiling - knee;
  const y = knee + span * Math.tanh((a - knee) / span);
  return x < 0 ? -y : y;
}

/** WaveShaperNode 에 넣을 끝막이 곡선. 입력 -range..range 를 덮는다(앞에서 1/range 를 곱해 넣는다) */
export function softClipCurve(range: number, knee: number, ceiling: number, n = 8193): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) curve[i] = softClip(((i / (n - 1)) * 2 - 1) * range, knee, ceiling);
  return curve;
}

export interface Room {
  /** 꼬리가 -60dB 까지 줄어드는 시간(초) */
  time: number;
  /** 첫 울림까지의 틈(초) */
  pre: number;
  /** 꼬리로 갈수록 어두워지는 정도 0..1 */
  damp: number;
}

/**
 * 울림방의 충격 응답(좌·우). 잦아드는 잡음에 시간이 갈수록 높은 소리를 덜어 낸 것.
 * 채널마다 에너지 합을 1 로 맞춰, 보내는 양(send)만으로 울림의 크기가 정해지게 한다.
 */
export function roomImpulse(sr: number, room: Room, seed = 7): [Float32Array, Float32Array] {
  const n = Math.max(64, Math.round((room.pre + room.time) * sr));
  const pre = Math.round(room.pre * sr);
  const out: [Float32Array, Float32Array] = [new Float32Array(n), new Float32Array(n)];
  for (let ch = 0; ch < 2; ch++) {
    const rand = makeRand(seed * 31 + ch * 977 + 1);
    const buf = out[ch] as Float32Array;
    let lp = 0;
    let hpIn = 0;
    let hpOut = 0;
    // 낮은 웅웅거림은 방에 넣지 않는다(160Hz 아래를 덜어 냄)
    const hpA = Math.exp((-2 * Math.PI * 160) / sr);
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / sr;
      const u = t / room.time;
      const env = Math.exp(-6.908 * u) * (1 - Math.exp(-t / 0.008));
      const cutoff = 9000 * Math.pow(1 - room.damp * 0.85, u * 2) + 900;
      const a = 1 - Math.exp((-2 * Math.PI * cutoff) / sr);
      lp += a * (rand() * 2 - 1 - lp);
      hpOut = hpA * (hpOut + lp - hpIn);
      hpIn = lp;
      buf[i] = hpOut * env;
    }
    let e = 0;
    for (let i = 0; i < n; i++) e += buf[i] * buf[i];
    const g = e > 0 ? 1 / Math.sqrt(e) : 0;
    for (let i = 0; i < n; i++) buf[i] *= g;
  }
  return out;
}
