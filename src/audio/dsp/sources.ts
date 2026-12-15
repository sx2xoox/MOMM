/**
 * 소리의 씨: 떠는 것, 잡음, 뜯는 줄, 울림통, 목청.
 * 전부 Float32Array 를 채워 돌려주는 순수 함수다(브라우저 없이 Node 에서도 돈다).
 */
import type { FmLayer, ModalLayer, NoiseLayer, OscLayer, PluckLayer, Vibrato, VoiceLayer } from '../recipe';
import { curveArray } from './curve';

const TAU = Math.PI * 2;

/** 작은 난수(mulberry32). 소리마다 씨앗이 정해져 있어 구울 때마다 같은 소리가 난다 */
export function makeRand(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 떨림을 음높이 배수 배열에 곱해 넣는다 */
function applyVibrato(freq: Float32Array, vib: Vibrato | undefined, sr: number): void {
  if (!vib || vib.depth === 0) return;
  const delay = vib.delay ?? 0;
  const grow = Math.max(1e-3, vib.grow ?? 0.001);
  const w = (TAU * vib.rate) / sr;
  let ph = 0;
  for (let i = 0; i < freq.length; i++) {
    const t = i / sr - delay;
    if (t <= 0) continue;
    const amt = t >= grow ? 1 : t / grow;
    ph += w;
    freq[i] *= Math.pow(2, (vib.depth * amt * Math.sin(ph)) / 12);
  }
}

/** 느리게 헤매는 난수(-1..1). 목청이 떨리는 꼴 */
function wander(n: number, sr: number, rateHz: number, rand: () => number): Float32Array {
  const out = new Float32Array(n);
  const c = 1 - Math.exp((-TAU * rateHz) / sr);
  let y = 0;
  // 저역 통과한 흰 잡음은 작아지므로 대략 되돌려 키운다
  const norm = Math.sqrt(2 / c) * 0.5;
  for (let i = 0; i < n; i++) {
    y += (rand() * 2 - 1 - y) * c;
    out[i] = Math.max(-1, Math.min(1, y * norm));
  }
  return out;
}

/** 톱니·네모의 모서리를 깎는다(접힘 잡음 줄이기) */
function polyBlep(t: number, dt: number): number {
  if (t < dt) {
    const u = t / dt;
    return u + u - u * u - 1;
  }
  if (t > 1 - dt) {
    const u = (t - 1) / dt;
    return u * u + u + u + 1;
  }
  return 0;
}

export function renderOsc(l: OscLayer, n: number, sr: number, rand: () => number): Float32Array {
  const out = new Float32Array(n);
  const freq = curveArray(l.freq, n, sr, true);
  applyVibrato(freq, l.vib, sr);
  if (l.jitter) {
    const w = wander(n, sr, 35, rand);
    for (let i = 0; i < n; i++) freq[i] *= 1 + l.jitter * w[i];
  }
  let ph = rand() * 0.0; // 늘 0 에서 시작: 치는 순간이 또렷하다
  if (l.partials && l.partials.length > 0) {
    const parts = l.partials;
    for (let i = 0; i < n; i++) {
      const f = freq[i];
      ph += f / sr;
      if (ph >= 1) ph -= 1;
      let v = 0;
      for (let k = 0; k < parts.length; k++) {
        const a = parts[k];
        if (a === 0 || f * (k + 1) > sr * 0.45) continue;
        v += a * Math.sin(TAU * ph * (k + 1));
      }
      out[i] = v;
    }
    return out;
  }
  const wave = l.wave ?? 'sine';
  for (let i = 0; i < n; i++) {
    const dt = freq[i] / sr;
    ph += dt;
    if (ph >= 1) ph -= 1;
    switch (wave) {
      case 'sine':
        out[i] = Math.sin(TAU * ph);
        break;
      case 'tri':
        out[i] = 1 - 4 * Math.abs(ph - 0.5);
        break;
      case 'saw':
        out[i] = 2 * ph - 1 - polyBlep(ph, dt);
        break;
      case 'square': {
        let v = ph < 0.5 ? 1 : -1;
        v += polyBlep(ph, dt);
        v -= polyBlep((ph + 0.5) % 1, dt);
        out[i] = v;
        break;
      }
    }
  }
  return out;
}

export function renderNoise(l: NoiseLayer, n: number, sr: number, rand: () => number): Float32Array {
  const out = new Float32Array(n);
  const color = l.color ?? 'white';
  if (color === 'white') {
    for (let i = 0; i < n; i++) out[i] = rand() * 2 - 1;
  } else if (color === 'pink') {
    // Paul Kellet 의 분홍 잡음 거르개
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < n; i++) {
      const w = rand() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.16;
      b6 = w * 0.115926;
    }
  } else {
    let y = 0;
    for (let i = 0; i < n; i++) {
      y = (y + 0.02 * (rand() * 2 - 1)) / 1.02;
      out[i] = y * 3.5;
    }
  }
  if (l.grain) {
    // 알갱이: 아무 때나 튀어 올랐다가 곧 사그라지는 세기를 곱한다
    const rate = curveArray(l.grain.rate, n, sr);
    const len = l.grain.len ?? 0.004;
    const k = Math.exp(-1 / (len * sr));
    let g = 0;
    for (let i = 0; i < n; i++) {
      if (rand() < rate[i] / sr) g = Math.max(g, 0.35 + 0.65 * rand());
      out[i] *= g;
      g *= k;
    }
  }
  return out;
}

/**
 * 뜯는 줄. 한 주기 길이의 지연선에 잡음을 채우고, 돌 때마다 높은 쪽부터 무디게 한다.
 * 명주실을 손끝으로 뜯은 소리가 되려면 윗배음이 금방 죽어야 하므로, 돌림 거르개는 1극 저역 통과다.
 * 음정이 맞도록 거르개가 늦추는 만큼을 빼고, 소수 지연은 전역통과 거르개로 채운다.
 */
export function renderPluck(l: PluckLayer, n: number, sr: number, rand: () => number): Float32Array {
  const bend = l.bend !== undefined || l.vib !== undefined;
  // 음높이를 움직일 때는 넉넉히 굽고 나중에 다시 읽는다
  const m = bend ? Math.ceil(n * 1.2) + 64 : n;
  const raw = new Float32Array(m);
  const f = Math.max(20, Math.min(l.freq, sr * 0.2));
  const bright = Math.max(0, Math.min(1, l.bright ?? 0.5));
  // 한 바퀴 돌 때의 무딤. 높은 줄은 바퀴 수가 많으니 덜 무디게 해야 길이가 비슷해진다
  const a = Math.max(0.02, Math.min(0.8, (0.74 - 0.7 * bright) * Math.min(1.4, Math.sqrt(220 / f))));
  const w0 = (TAU * f) / sr;
  // 1극 거르개가 기음을 늦추는 양(표본)
  const lpDelay = Math.atan2(a * Math.sin(w0), 1 - a * Math.cos(w0)) / w0;
  const lpGain = (1 - a) / Math.sqrt(1 - 2 * a * Math.cos(w0) + a * a);
  const period = sr / f;
  let L = Math.floor(period - lpDelay - 0.1);
  let frac = period - lpDelay - L;
  if (frac < 0.1) {
    L -= 1;
    frac += 1;
  }
  L = Math.max(2, L);
  const C = (1 - frac) / (1 + frac);
  // 한 바퀴에 잃는 양: 기음이 decay 초 뒤 -60dB (거르개가 기음에서 잃는 몫은 되돌려 준다)
  const rho = Math.min(0.99995, Math.pow(10, -3 / (f * Math.max(0.02, l.decay))) / lpGain);
  const line = new Float32Array(L);
  // 뜯는 순간: 잡음 한 주기. 실제 줄처럼 윗배음으로 갈수록 힘이 준다(기음의 몇 배부터 꺾이는지는 밝기가 정한다).
  // 살로 뜯으면 무디고 채로 뜯으면 날카롭다
  const lp = 1 - Math.exp((-TAU * Math.min(sr * 0.4, f * (1.2 + 9 * bright * bright))) / sr);
  for (let i = 0; i < L; i++) line[i] = rand() * 2 - 1;
  let y = 0;
  let dc = 0;
  // 고리 모양 지연선이라 두 바퀴 돌려 이음매를 없앤다
  for (let pass = 0; pass < 2; pass++) {
    dc = 0;
    for (let i = 0; i < L; i++) {
      y += (line[i] - y) * lp;
      if (pass === 1) {
        line[i] = y;
        dc += y;
      }
    }
  }
  dc /= L;
  for (let i = 0; i < L; i++) line[i] -= dc;
  // 뜯는 자리: 그 자리에 마디가 있는 배음은 약해진다
  const pos = l.pos ?? 0;
  if (pos > 0) {
    const d = Math.max(1, Math.round(pos * L));
    const tmp = line.slice();
    for (let i = 0; i < L; i++) line[i] = tmp[i] - tmp[(i - d + L) % L] * 0.55;
  }
  let idx = 0;
  let lpY = 0;
  let apX = 0;
  let apY = 0;
  for (let i = 0; i < m; i++) {
    const x = line[idx];
    raw[i] = x;
    lpY = (1 - a) * x + a * lpY;
    const v = rho * lpY;
    const ap = C * v + apX - C * apY;
    apX = v;
    apY = ap;
    line[idx] = ap;
    idx++;
    if (idx >= L) idx = 0;
  }
  if (!bend) return raw;
  // 다시 읽기: 빨리 읽으면 높아진다
  const rate = new Float32Array(n);
  rate.fill(1);
  if (l.bend !== undefined) {
    const semi = curveArray(l.bend, n, sr);
    for (let i = 0; i < n; i++) rate[i] = Math.pow(2, semi[i] / 12);
  }
  applyVibrato(rate, l.vib, sr);
  const out = new Float32Array(n);
  let p = 0;
  for (let i = 0; i < n; i++) {
    const i0 = Math.floor(p);
    if (i0 + 1 >= m) break;
    const u = p - i0;
    out[i] = raw[i0] + (raw[i0 + 1] - raw[i0]) * u;
    p += rate[i];
  }
  return out;
}

export function renderFm(l: FmLayer, n: number, sr: number): Float32Array {
  const out = new Float32Array(n);
  const freq = curveArray(l.freq, n, sr, true);
  applyVibrato(freq, l.vib, sr);
  const index = curveArray(l.index, n, sr);
  const fb = l.feedback ?? 0;
  let pc = 0;
  let pm = 0;
  let last = 0;
  for (let i = 0; i < n; i++) {
    const f = freq[i];
    pc += f / sr;
    pm += (f * l.ratio) / sr;
    if (pc >= 1) pc -= 1;
    if (pm >= 1) pm -= Math.floor(pm);
    const mod = Math.sin(TAU * pm + fb * last);
    last = mod;
    out[i] = Math.sin(TAU * pc + index[i] * mod);
  }
  return out;
}

/** 울림통: 사그라지는 사인들의 합. 울림마다 높이·세기·길이·피어나는 시간이 다르다 */
export function renderModal(l: ModalLayer, n: number, sr: number, rand: () => number): Float32Array {
  const out = new Float32Array(n);
  const bend = l.bend !== undefined ? curveArray(l.bend, n, sr) : null;
  if (bend) for (let i = 0; i < n; i++) bend[i] = Math.pow(2, bend[i] / 12);
  const beat = l.beat ?? 0;
  for (let k = 0; k < l.modes.length; k++) {
    const mode = l.modes[k];
    const twins = beat > 0 ? 2 : 1;
    for (let tw = 0; tw < twins; tw++) {
      // 짝은 울림마다 다른 만큼 어긋난다(고르게 어긋나면 한 덩어리로 울렁거린다)
      const f = l.freq * mode[0] + (tw === 1 ? beat * (0.6 + 0.8 * rand()) * (k % 2 === 0 ? 1 : -1) : 0);
      if (f <= 0 || f > sr * 0.46) continue;
      const g = mode[1] * (tw === 1 ? 0.7 : 1);
      const dk = Math.exp(-6.9078 / (Math.max(0.005, mode[2]) * sr));
      const rise = mode[3] ?? 0;
      const rk = rise > 0 ? Math.exp(-1 / (rise * sr)) : 0;
      const w = f / sr;
      // 처음 위상을 흩어 놓으면 치는 순간의 봉우리가 덜 뾰족하다. 맨 아래 울림만 0 에서
      let ph = k === 0 && tw === 0 ? 0 : rand();
      let amp = g;
      let bloom = rise > 0 ? 0 : 1;
      const last = Math.min(n, Math.ceil(Math.max(0.005, mode[2]) * sr * 1.3) + (rise > 0 ? Math.ceil(rise * sr * 4) : 0));
      if (!bend) {
        // 높이가 변하지 않는 울림은 돌아가는 화살(회전) 하나로 센다 — sin 을 표본마다 부르는 것보다 몇 배 빠르다.
        // 긴 징 소리를 굽는 시간이 여기서 갈린다.
        const cw = Math.cos(TAU * w) * dk;
        const sw = Math.sin(TAU * w) * dk;
        let c = Math.cos(TAU * (ph + w)) * amp;
        let sn = Math.sin(TAU * (ph + w)) * amp;
        for (let i = 0; i < last; i++) {
          if (rise > 0) bloom = 1 - (1 - bloom) * rk;
          out[i] += sn * bloom;
          const c2 = c * cw - sn * sw;
          sn = sn * cw + c * sw;
          c = c2;
        }
        continue;
      }
      // 높이가 미끄러지는 울림(징의 처지는 소리): 16 표본(0.4ms)마다 도는 폭을 다시 잡는다
      let c = (Math.cos(TAU * ph) * amp) / dk;
      let sn = (Math.sin(TAU * ph) * amp) / dk;
      for (let i0 = 0; i0 < last; i0 += 16) {
        const wb = TAU * w * bend[i0];
        const cw = Math.cos(wb) * dk;
        const sw = Math.sin(wb) * dk;
        const end = Math.min(last, i0 + 16);
        for (let i = i0; i < end; i++) {
          const c2 = c * cw - sn * sw;
          sn = sn * cw + c * sw;
          c = c2;
          if (rise > 0) bloom = 1 - (1 - bloom) * rk;
          out[i] += sn * bloom;
        }
      }
    }
  }
  return out;
}

/**
 * 목청. 톱니꼴 떨림에 숨을 섞는다. 걸러 내는 일(formants)은 겹 공통 단계가 맡는다.
 * rough: 한 번 걸러 한 번씩 약하고 늦게 떨게 해서 갈라지는 소리를 만든다.
 */
export function renderVoice(l: VoiceLayer, n: number, sr: number, rand: () => number): Float32Array {
  const out = new Float32Array(n);
  const f0 = curveArray(l.f0, n, sr, true);
  applyVibrato(f0, l.vib, sr);
  const jit = l.jitter ?? 0;
  const drift = jit > 0 ? wander(n, sr, 28, rand) : null;
  const rough = Math.max(0, Math.min(1, l.rough ?? 0));
  const breath = Math.max(0, Math.min(1, l.breath ?? 0));
  const tilt = l.tilt ?? 3200;
  const tc = 1 - Math.exp((-TAU * tilt) / sr);
  let ph = 0;
  let cycle = 0;
  let cycleGain = 1;
  let cycleJit = 0;
  let lp = 0;
  let bn = 0;
  for (let i = 0; i < n; i++) {
    let f = f0[i];
    if (drift) f *= 1 + jit * drift[i];
    f *= 1 + cycleJit;
    const dt = f / sr;
    ph += dt;
    if (ph >= 1) {
      ph -= 1;
      cycle++;
      // 갈라짐: 짝수 번째 떨림은 약하고, 길이도 조금 어긋난다
      const odd = (cycle & 1) === 1;
      cycleGain = odd ? 1 : 1 - rough * (0.55 + 0.3 * rand());
      cycleJit = rough > 0 ? (odd ? 1 : -1) * rough * 0.035 + (rand() - 0.5) * rough * 0.05 : 0;
    }
    const saw = 2 * ph - 1 - polyBlep(ph, dt);
    // 숨은 목청이 열려 있는 동안(주기의 앞쪽) 더 샌다
    bn += (rand() * 2 - 1 - bn) * 0.6;
    const air = bn * breath * (0.55 + 0.45 * (1 - ph));
    lp += (saw * cycleGain * (1 - breath * 0.5) + air * 1.6 - lp) * tc;
    out[i] = lp;
  }
  return out;
}
