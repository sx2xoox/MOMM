/**
 * 소리를 재는 자. 들을 수 없는 자리(검사 도구, 테스트)에서 소리를 숫자로 본다.
 */

export interface Measure {
  /** 가장 큰 값 */
  peak: number;
  /** 소리가 있는 구간의 평균 세기(RMS) */
  rms: number;
  /** 귀에 들리는 크기(dB). 가장 시끄러운 46ms 를 귀의 민감도(K 가중: 방송 음량 기준)로 잰다 */
  loud: number;
  /** 들리는 길이(초). 봉우리보다 50dB 작아질 때까지 */
  dur: number;
  /** 소리의 무게중심(Hz). 높을수록 날카롭다 */
  centroid: number;
  /** 치는 횟수(세기가 뛰어오른 자리 수) */
  onsets: number;
  /** 힘이 어느 높이에 실렸나(합 1): [150Hz 아래, 150~800Hz, 800Hz~4kHz, 4kHz 위] */
  bands: [number, number, number, number];
}

export const db = (v: number): number => (v > 1e-9 ? 20 * Math.log10(v) : -180);

export function peakOf(x: Float32Array): number {
  let p = 0;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > p) p = a;
  }
  return p;
}

/** 제자리 FFT (길이는 2의 거듭제곱) */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}

const FRAME = 2048;
const HOP = 512;

/** 프레임마다의 세기 스펙트럼을 f 에 넘긴다 */
function eachFrame(x: Float32Array, f: (power: Float32Array, frame: number) => void): number {
  const re = new Float32Array(FRAME);
  const im = new Float32Array(FRAME);
  const power = new Float32Array(FRAME / 2);
  let frames = 0;
  for (let start = 0; start < x.length; start += HOP) {
    for (let i = 0; i < FRAME; i++) {
      const v = start + i < x.length ? x[start + i] : 0;
      re[i] = v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (FRAME - 1)));
      im[i] = 0;
    }
    fft(re, im);
    for (let i = 0; i < FRAME / 2; i++) power[i] = re[i] * re[i] + im[i] * im[i];
    f(power, frames);
    frames++;
  }
  return frames;
}

/** 세기로 무게를 준 주파수 평균(Hz) */
export function centroidOf(x: Float32Array, sr: number): number {
  let num = 0;
  let den = 0;
  eachFrame(x, (p) => {
    // 20Hz 아래는 재지 않는다
    for (let i = 1; i < p.length; i++) {
      const mag = Math.sqrt(p[i]);
      num += mag * ((i * sr) / FRAME);
      den += mag;
    }
  });
  return den > 0 ? num / den : 0;
}

/**
 * 귀의 민감도(K 가중, ITU-R BS.1770 을 본뜬 것)의 제곱.
 * 아주 낮은 소리는 덜 들리고(60Hz 아래로 꺾인다), 2kHz 위는 4dB 더 크게 들린다.
 */
function kWeight2(f: number): number {
  const f2 = f * f;
  const hp = (f2 * f2) / ((f2 + 3600) * (f2 + 3600));
  const shelf = Math.pow(10, (4 * (f2 / (f2 + 2250000))) / 10);
  return hp * shelf;
}

/** 가장 시끄러운 프레임의 K 가중 세기(dB) */
export function loudnessOf(x: Float32Array, sr: number): number {
  const w = new Float32Array(FRAME / 2);
  for (let i = 1; i < w.length; i++) w[i] = kWeight2((i * sr) / FRAME);
  let best = 0;
  eachFrame(x, (p) => {
    let s = 0;
    for (let i = 1; i < p.length; i++) s += p[i] * w[i];
    // Hann 창의 힘(0.375)과 한쪽 스펙트럼(×2)을 되돌린다
    const power = (2 * s) / (FRAME * FRAME * 0.375);
    if (power > best) best = power;
  });
  return best > 1e-18 ? 10 * Math.log10(best) : -180;
}

const BAND_EDGES = [150, 800, 4000];

/** 힘(제곱)의 띠별 몫 */
export function bandsOf(x: Float32Array, sr: number): [number, number, number, number] {
  const out: [number, number, number, number] = [0, 0, 0, 0];
  eachFrame(x, (p) => {
    for (let i = 1; i < p.length; i++) {
      const f = (i * sr) / FRAME;
      out[f < BAND_EDGES[0] ? 0 : f < BAND_EDGES[1] ? 1 : f < BAND_EDGES[2] ? 2 : 3] += p[i];
    }
  });
  const sum = out[0] + out[1] + out[2] + out[3] || 1;
  return [out[0] / sum, out[1] / sum, out[2] / sum, out[3] / sum];
}

/**
 * 치는 횟수. 스펙트럼이 갑자기 불어난 자리(spectral flux)를 센다.
 * 음악이 얼마나 빽빽한지 비교하는 데 쓴다.
 */
export function onsetsOf(x: Float32Array, sr: number): number {
  const flux: number[] = [];
  let prev: Float32Array | null = null;
  eachFrame(x, (p) => {
    const mag = new Float32Array(p.length);
    let f = 0;
    for (let i = 0; i < p.length; i++) {
      mag[i] = Math.log1p(40 * Math.sqrt(p[i]));
      if (prev) {
        const d = mag[i] - prev[i];
        if (d > 0) f += d;
      }
    }
    flux.push(f);
    prev = mag;
  });
  // 둘레 평균보다 뚜렷이 큰 봉우리만 센다
  const W = Math.max(3, Math.round((0.1 * sr) / HOP));
  let count = 0;
  let lastHit = -999;
  let mean = 0;
  for (const f of flux) mean += f;
  mean /= Math.max(1, flux.length);
  for (let i = 1; i < flux.length - 1; i++) {
    let local = 0;
    let c = 0;
    for (let j = Math.max(0, i - W); j <= Math.min(flux.length - 1, i + W); j++) {
      local += flux[j];
      c++;
    }
    local /= c;
    const v = flux[i];
    if (v > flux[i - 1] && v >= flux[i + 1] && v > local * 1.5 && v > mean * 0.6 && i - lastHit >= 3) {
      count++;
      lastHit = i;
    }
  }
  return count;
}

export function measure(l: Float32Array, r: Float32Array | null, sr: number): Measure {
  const n = l.length;
  // 좌우를 합친 한 줄로 잰다(봉우리는 양쪽 중 큰 쪽)
  let mono = l;
  let peak = peakOf(l);
  if (r) {
    peak = Math.max(peak, peakOf(r));
    mono = new Float32Array(n);
    for (let i = 0; i < n; i++) mono[i] = (l[i] + r[i]) * 0.5;
  }
  // 들리는 길이
  const floor = peak * 0.00316;
  let last = n - 1;
  while (last > 0 && Math.abs(l[last]) < floor && (!r || Math.abs(r[last]) < floor)) last--;
  let first = 0;
  while (first < last && Math.abs(l[first]) < floor && (!r || Math.abs(r[first]) < floor)) first++;
  let sq = 0;
  for (let i = first; i <= last; i++) {
    const a = l[i];
    const b = r ? r[i] : a;
    sq += (a * a + b * b) * 0.5;
  }
  const rms = Math.sqrt(sq / Math.max(1, last - first + 1));
  return {
    peak,
    rms,
    loud: r ? Math.max(loudnessOf(l, sr), loudnessOf(r, sr)) : loudnessOf(l, sr),
    dur: (last - first + 1) / sr,
    centroid: centroidOf(mono, sr),
    onsets: onsetsOf(mono, sr),
    bands: bandsOf(mono, sr),
  };
}

/**
 * 목청 높이를 따라간다(자기상관). 울음의 가락이 뜻한 대로 움직이는지 볼 때 쓴다.
 * 돌려주는 값: hop 초마다의 Hz (소리가 없거나 높이가 없으면 0)
 */
export function pitchTrack(x: Float32Array, sr: number, hop = 0.02, fmin = 120, fmax = 2400): number[] {
  const out: number[] = [];
  const W = Math.round(0.04 * sr);
  const minLag = Math.floor(sr / fmax);
  const maxLag = Math.ceil(sr / fmin);
  for (let start = 0; start + W + maxLag < x.length; start += Math.round(hop * sr)) {
    let e = 0;
    for (let i = 0; i < W; i++) e += x[start + i] * x[start + i];
    if (e / W < 1e-6) {
      out.push(0);
      continue;
    }
    let bestLag = 0;
    let bestV = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let s = 0;
      let e2 = 0;
      for (let i = 0; i < W; i++) {
        s += x[start + i] * x[start + i + lag];
        e2 += x[start + i + lag] * x[start + i + lag];
      }
      const v = s / Math.sqrt(e * e2 + 1e-12);
      // 더 긴 주기는 뚜렷이 나을 때만 고른다(한 옥타브 아래로 잘못 짚지 않게)
      if (v > bestV * 1.04) {
        bestV = v;
        bestLag = lag;
      }
    }
    out.push(bestV > 0.5 && bestLag > 0 ? sr / bestLag : 0);
  }
  return out;
}

/** 16비트 WAV 로 싼다 */
export function encodeWav(l: Float32Array, r: Float32Array | null, sr: number): Uint8Array {
  const ch = r ? 2 : 1;
  const n = l.length;
  const bytes = new Uint8Array(44 + n * ch * 2);
  const v = new DataView(bytes.buffer);
  const tag = (o: number, s: string): void => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  tag(0, 'RIFF');
  v.setUint32(4, 36 + n * ch * 2, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * ch * 2, true);
  v.setUint16(32, ch * 2, true);
  v.setUint16(34, 16, true);
  tag(36, 'data');
  v.setUint32(40, n * ch * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    v.setInt16(o, Math.max(-1, Math.min(1, l[i])) * 32767, true);
    o += 2;
    if (r) {
      v.setInt16(o, Math.max(-1, Math.min(1, r[i])) * 32767, true);
      o += 2;
    }
  }
  return bytes;
}
