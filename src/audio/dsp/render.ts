/**
 * 조리법 → 소리. 겹마다 씨를 만들고, 거르고, 세기를 입히고, 좌우에 놓아 섞는다.
 * 순수 함수다. 브라우저에서는 결과를 AudioBuffer 에 담고, Node 에서는 그대로 잰다.
 */
import type { Layer, Recipe, Repeat } from '../recipe';
import { RENDER_SR, curveArray, envArray, envDuration } from './curve';
import { applyFilter, dcBlock, drive, formantBank } from './filters';
import { applySpace } from './reverb';
import { makeRand, renderFm, renderModal, renderNoise, renderOsc, renderPluck, renderVoice } from './sources';

export interface Rendered {
  sr: number;
  l: Float32Array;
  /** 좌우가 같으면 null */
  r: Float32Array | null;
}

const MAX_SECONDS = 12;

/** 겹 하나가 (반복 없이) 울리는 길이 */
export function layerDuration(l: Layer): number {
  if (l.env) return envDuration(l.env);
  switch (l.kind) {
    case 'pluck':
      return Math.min(6, l.decay * 1.05 + 0.05);
    case 'modal': {
      let d = 0.02;
      for (const m of l.modes) d = Math.max(d, m[2] * 1.15 + (m[3] ?? 0) * 2);
      return Math.min(10, d);
    }
    default:
      return 0.2;
  }
}

function repeatOffsets(rep: Repeat, rand: () => number): number[] {
  const out = [0];
  let t = 0;
  let step = rep.every;
  for (let k = 1; k < rep.n; k++) {
    const j = rep.jitter ? 1 + (rand() * 2 - 1) * rep.jitter : 1;
    t += step * j;
    out.push(t);
    step *= rep.accel ?? 1;
  }
  return out;
}

/** 겹 전체(반복 포함)가 끝나는 시각 */
export function layerEnd(l: Layer): number {
  let d = layerDuration(l);
  if (l.repeat) {
    const rep = l.repeat;
    let t = 0;
    let step = rep.every * (1 + (rep.jitter ?? 0));
    for (let k = 1; k < rep.n; k++) {
      t += step;
      step *= rep.accel ?? 1;
    }
    const slow = rep.pitch && rep.pitch < 1 ? Math.pow(1 / rep.pitch, rep.n - 1) : 1;
    d = t + d * slow;
  }
  return (l.at ?? 0) + d;
}

function renderLayer(l: Layer, sr: number, rand: () => number): Float32Array {
  const n = Math.max(8, Math.round(layerDuration(l) * sr));
  let buf: Float32Array;
  switch (l.kind) {
    case 'osc':
      buf = renderOsc(l, n, sr, rand);
      break;
    case 'noise':
      buf = renderNoise(l, n, sr, rand);
      break;
    case 'pluck':
      buf = renderPluck(l, n, sr, rand);
      break;
    case 'fm':
      buf = renderFm(l, n, sr);
      break;
    case 'modal':
      buf = renderModal(l, n, sr, rand);
      break;
    case 'voice':
      buf = renderVoice(l, n, sr, rand);
      break;
  }
  if (l.formants && l.formants.length > 0) {
    const wet = formantBank(buf, l.formants, sr);
    const dry = l.dry ?? 0;
    if (dry > 0) for (let i = 0; i < n; i++) wet[i] += buf[i] * dry;
    buf = wet;
  }
  if (l.filters) for (const f of l.filters) applyFilter(buf, f, sr);
  if (l.drive) drive(buf, l.drive);
  if (l.tremolo) {
    const rate = curveArray(l.tremolo.rate, n, sr);
    const depth = l.tremolo.depth;
    let ph = 0;
    for (let i = 0; i < n; i++) {
      ph += rate[i] / sr;
      buf[i] *= 1 - depth * (0.5 - 0.5 * Math.cos(2 * Math.PI * ph));
    }
  }
  if (l.env) {
    const env = envArray(l.env, n, sr);
    for (let i = 0; i < n; i++) buf[i] *= env[i];
  } else {
    // 세기 곡선이 없는 겹(줄·울림통)도 끝은 0 으로 닿게 한다
    const tail = Math.min(n, Math.round(0.02 * sr));
    for (let i = 0; i < tail; i++) buf[n - 1 - i] *= i / tail;
  }
  return buf;
}

function mixInto(
  L: Float32Array,
  R: Float32Array,
  src: Float32Array,
  at: number,
  gain: number,
  pan: number,
  rate: number,
): void {
  // 같은 세기로 좌우에 나눈다
  const a = ((Math.max(-1, Math.min(1, pan)) + 1) * Math.PI) / 4;
  const gl = Math.cos(a) * Math.SQRT2 * gain;
  const gr = Math.sin(a) * Math.SQRT2 * gain;
  const N = L.length;
  if (rate === 1) {
    const end = Math.min(N, at + src.length);
    for (let i = Math.max(0, at), j = i - at; i < end; i++, j++) {
      const v = src[j];
      L[i] += v * gl;
      R[i] += v * gr;
    }
    return;
  }
  const len = Math.floor((src.length - 1) / rate);
  const end = Math.min(N, at + len);
  for (let i = Math.max(0, at), j = i - at; i < end; i++, j++) {
    const p = j * rate;
    const i0 = Math.floor(p);
    const v = src[i0] + (src[i0 + 1] - src[i0]) * (p - i0);
    L[i] += v * gl;
    R[i] += v * gr;
  }
}

/** 조리법의 길이(초). 잔향 꼬리 포함 */
export function recipeDuration(recipe: Recipe): number {
  if (recipe.dur !== undefined) return recipe.dur;
  let d = 0.02;
  for (const l of recipe.layers) d = Math.max(d, layerEnd(l));
  if (recipe.space && recipe.space.mix > 0) d += recipe.space.time * 0.85 + (recipe.space.pre ?? 0);
  return Math.min(MAX_SECONDS, d + 0.01);
}

/**
 * 조리법 하나를 굽는다. seed 가 같으면 결과가 같다.
 * 가장 큰 값이 recipe.level 이 되도록 맞추므로, 겹의 gain 은 서로의 비율만 뜻한다.
 */
export function renderRecipe(recipe: Recipe, seed = 1, sr: number = RENDER_SR): Rendered {
  const steps = renderSteps(recipe, seed, sr);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/**
 * renderRecipe 를 토막 내어 굽는다. 겹 하나, 거르개, 잔향을 마칠 때마다 한 번 쉰다(yield).
 * 긴 소리(울음, 징)를 화면이 멈추지 않게 틈틈이 구울 때 쓴다. 결과는 renderRecipe 와 같다.
 */
export function* renderSteps(recipe: Recipe, seed = 1, sr: number = RENDER_SR): Generator<void, Rendered, void> {
  const N = Math.max(64, Math.round(recipeDuration(recipe) * sr));
  const L = new Float32Array(N);
  const R = new Float32Array(N);
  let stereo = Boolean(recipe.space && recipe.space.mix > 0);
  for (let k = 0; k < recipe.layers.length; k++) {
    const layer = recipe.layers[k];
    const rand = makeRand(Math.imul(seed, 0x9e3779b1) ^ Math.imul(k + 1, 0x85ebca6b));
    const buf = renderLayer(layer, sr, rand);
    const at = Math.round((layer.at ?? 0) * sr);
    const gain = layer.gain ?? 1;
    const pan = layer.pan ?? 0;
    if (pan !== 0) stereo = true;
    const rep = layer.repeat;
    if (!rep) {
      mixInto(L, R, buf, at, gain, pan, 1);
    } else {
      if (rep.spread) stereo = true;
      const offs = repeatOffsets(rep, rand);
      let g = gain;
      let rate = 1;
      for (let j = 0; j < offs.length; j++) {
        const p = rep.spread ? pan + (rand() * 2 - 1) * rep.spread : pan;
        mixInto(L, R, buf, at + Math.round(offs[j] * sr), g, p, rate);
        g *= rep.decay ?? 1;
        rate *= rep.pitch ?? 1;
      }
    }
    yield;
  }
  if (recipe.filters) {
    for (const f of recipe.filters) {
      applyFilter(L, f, sr);
      if (stereo) applyFilter(R, f, sr);
    }
  }
  if (recipe.drive) {
    // 찌그러뜨리기 전에 크기를 맞춰야 양이 일정하다
    normalize(L, stereo ? R : null, 0.8);
    drive(L, recipe.drive);
    if (stereo) drive(R, recipe.drive);
  }
  if (!stereo) R.set(L);
  if (recipe.space && recipe.space.mix > 0) {
    yield;
    applySpace(L, R, recipe.space, sr);
    yield;
  }
  dcBlock(L, sr);
  if (stereo) dcBlock(R, sr);
  normalize(L, stereo ? R : null, recipe.level);
  // 끝 5ms 는 0 으로
  const tail = Math.min(N, Math.round(0.005 * sr));
  for (let i = 0; i < tail; i++) {
    const g = i / tail;
    L[N - 1 - i] *= g;
    if (stereo) R[N - 1 - i] *= g;
  }
  // 들리지 않는 꼬리는 잘라 낸다(-72dB 아래)
  let last = N - 1;
  const floor = recipe.level * 0.00025;
  while (last > 64 && Math.abs(L[last]) < floor && (!stereo || Math.abs(R[last]) < floor)) last--;
  const keep = Math.min(N, last + 1 + Math.round(0.004 * sr));
  if (recipe.dur === undefined && keep < N) {
    const l2 = L.slice(0, keep);
    const r2 = stereo ? R.slice(0, keep) : null;
    const t2 = Math.min(keep, Math.round(0.004 * sr));
    for (let i = 0; i < t2; i++) {
      const g = i / t2;
      l2[keep - 1 - i] *= g;
      if (r2) r2[keep - 1 - i] *= g;
    }
    return { sr, l: l2, r: r2 };
  }
  return { sr, l: L, r: stereo ? R : null };
}

function normalize(L: Float32Array, R: Float32Array | null, level: number): void {
  let peak = 0;
  for (let i = 0; i < L.length; i++) {
    const a = Math.abs(L[i]);
    if (a > peak) peak = a;
  }
  if (R) {
    for (let i = 0; i < R.length; i++) {
      const a = Math.abs(R[i]);
      if (a > peak) peak = a;
    }
  }
  if (peak < 1e-9) return;
  const g = level / peak;
  for (let i = 0; i < L.length; i++) L[i] *= g;
  if (R) for (let i = 0; i < R.length; i++) R[i] *= g;
}
