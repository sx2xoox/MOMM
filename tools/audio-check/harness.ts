/**
 * 소리 검사대의 셈. 실제 엔진을 OfflineAudioContext 에 물려 굽고 잰다.
 * 화면(main.ts)과 검사 스크립트(check.cjs)가 window.audioCheck 로 함께 쓴다.
 */
import type { MusicState } from '@/audio/api';
import { soundSeed } from '@/audio/bank';
import { db, encodeWav, measure } from '@/audio/dsp/analyze';
import type { Measure } from '@/audio/dsp/analyze';
import { recipeDuration, renderRecipe } from '@/audio/dsp/render';
import { CLIP, Engine, MASTER_TRIM, MUSIC_TRIM, SFX_TRIM } from '@/audio/engine';
import { FX_SOUND } from '@/audio/fx';
import { defineSound, findSound, soundNames } from '@/audio/registry';
import '@/audio/sounds';
import { CORE_FX } from '@/sim/types';
import type { FxEvent } from '@/sim/types';

export const SR = 48000;
/** 누르개가 자리를 잡은 뒤에 잰다(엔진은 켜진 직후 0.2초 동안 누르개를 건너뛴다) */
const SETTLE = 0.4;

/** 검사용 소리: 1kHz 사인. 길(누르개·끝막이)이 크기를 어떻게 바꾸는지 잰다 */
const TONES: readonly (readonly [string, number])[] = [
  ['check_tone_001', 0.01],
  ['check_tone_010', 0.1],
  ['check_tone_025', 0.25],
  ['check_tone_050', 0.5],
  ['check_tone_100', 1],
];
for (const [name, level] of TONES) {
  defineSound(
    name,
    { level, dur: 0.6, layers: [{ kind: 'osc', freq: 1000, env: [[0, 0], [0.02, 1], [0.55, 1], [0.59, 0]] }] },
    { vary: 0, carry: 0, voices: 1 },
  );
}

export interface Row extends Measure {
  name: string;
  /** dB 로 적은 평균 세기 */
  rmsDb: number;
  /** 끝막이가 눕히기 시작하는 높이(knee)를 넘은 표본의 비율 */
  hot: number;
  /** base64 WAV (청했을 때만) */
  wav?: string;
}

export interface SoundRow {
  /** 구운 그대로 */
  raw: Row;
  /** 엔진의 길을 지난 것(음량 손잡이 전부 끝까지) */
  out: Row;
  stereo: boolean;
  /** 굽는 데 걸린 시간(ms) */
  ms: number;
}

export interface MixRow extends Row {
  /** 예약된 음악 음의 수 */
  notes: number;
  /** 부른 효과음 수 / 실제로 난 수 */
  calls: number;
  started: number;
}

export type Volumes = readonly [number, number, number];
const FULL: Volumes = [1, 1, 1];

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function rowOf(name: string, l: Float32Array, r: Float32Array | null, sr: number, wav: boolean): Row {
  const m = measure(l, r, sr);
  let hot = 0;
  for (let i = 0; i < l.length; i++) if (Math.abs(l[i]!) > CLIP.knee || (r && Math.abs(r[i]!) > CLIP.knee)) hot++;
  const row: Row = { ...m, name, rmsDb: db(m.rms), hot: hot / Math.max(1, l.length) };
  if (wav) row.wav = toBase64(encodeWav(l, r, sr));
  return row;
}

const rowOfBuffer = (name: string, b: AudioBuffer, wav: boolean): Row =>
  rowOf(name, b.getChannelData(0), b.numberOfChannels > 1 ? b.getChannelData(1) : null, b.sampleRate, wav);

/** 게임에 들어가는 소리 이름(검사용 소리는 뺀다) */
export const names = (): string[] => soundNames().filter((n) => !n.startsWith('check_'));

/** 소리 하나: 구운 그대로와, 엔진의 길을 지난 것 */
export async function sound(name: string, wav = false, volumes: Volumes = FULL): Promise<SoundRow> {
  const def = findSound(name);
  if (!def) throw new Error(`없는 소리: ${name}`);
  const t0 = performance.now();
  const r = renderRecipe(def.recipe, soundSeed(name, 0));
  const ms = performance.now() - t0;
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * (recipeDuration(def.recipe) * 1.08 + 1.3 + SETTLE)), SR);
  const engine = new Engine(ctx);
  engine.setVolumes(volumes[0], volumes[1], volumes[2], 0);
  engine.play(name, undefined, SETTLE);
  const out = await ctx.startRendering();
  return { raw: rowOf(name, r.l, r.r, r.sr, false), out: rowOfBuffer(name, out, wav), stereo: r.r !== null, ms };
}

/** 구운 그대로의 표본(그림용) */
export function baked(name: string): { l: Float32Array; r: Float32Array | null; sr: number } | null {
  const def = findSound(name);
  if (!def) return null;
  const r = renderRecipe(def.recipe, soundSeed(name, 0));
  return { l: r.l, r: r.r, sr: r.sr };
}

/**
 * 같은 소리를 한순간에 count 번 부른다.
 * raw 면 목소리 장부를 끄고 전부 낸다 — 길의 누르개와 끝막이만으로 버티는지 본다.
 */
export async function burst(name: string, count: number, raw: boolean, volumes: Volumes = FULL): Promise<MixRow> {
  const ctx = new OfflineAudioContext(2, SR * 2, SR);
  const engine = new Engine(ctx, { raw });
  engine.setVolumes(volumes[0], volumes[1], volumes[2], 0);
  const rand = lcg(77);
  for (let i = 0; i < count; i++) engine.play(name, { x: (rand() * 2 - 1) * 300, y: (rand() * 2 - 1) * 200 }, SETTLE);
  const started = engine.stats.played;
  const out = await ctx.startRendering();
  return { ...rowOfBuffer(`${name} x${count}${raw ? ' (장부 끔)' : ''}`, out, false), notes: 0, calls: count, started };
}

/** 음악 한 장면을 seconds 초 굽는다(표본까지) */
export async function musicBuffer(state: MusicState, seconds: number, volumes: Volumes = FULL): Promise<{ buffer: AudioBuffer; notes: number }> {
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * (seconds + SETTLE)), SR);
  const engine = new Engine(ctx);
  engine.setVolumes(volumes[0], volumes[1], volumes[2], 0);
  void ctx.suspend(SETTLE).then(() => {
    engine.music(state);
    engine.pump(seconds + SETTLE);
    void ctx.resume();
  });
  const buffer = await ctx.startRendering();
  return { buffer, notes: engine.stats.notes };
}

export const musicTag = (state: MusicState): string =>
  `${state.scene}${state.jangdan !== undefined ? ` j${state.jangdan}` : ''}${state.theme !== undefined ? ` t${state.theme}` : ''} i${state.intensity ?? '-'}`;

/** 음악 한 장면을 seconds 초 구워 잰다 */
export async function music(state: MusicState, seconds = 20, wav = false, volumes: Volumes = FULL): Promise<MixRow> {
  const { buffer, notes } = await musicBuffer(state, seconds, volumes);
  return { ...rowOfBuffer(musicTag(state), buffer, wav), notes, calls: 0, started: 0 };
}

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export interface FightSink {
  fx(ev: FxEvent): void;
  play(name: string, x: number, y: number): void;
}

/**
 * 꾸민 싸움의 한 프레임(1/60초)을 만드는 함수를 돌려준다.
 * 닭 200마리쯤과 싸울 때 나올 만한 연출 이벤트를 쏟는다. density 1 이 그 싸움이다.
 */
export function makeFight(density = 1, seed = 4242): (k: number, sink: FightSink) => void {
  const rand = lcg(seed);
  const some = (mean: number): number => {
    // 평균이 mean 인 횟수(푸아송)
    const limit = Math.exp(-mean * density);
    let k = 0;
    for (let p = rand(); p > limit; p *= rand()) k++;
    return k;
  };
  const at = (kind: string, extra: Partial<FxEvent> = {}): FxEvent => ({ kind, x: (rand() * 2 - 1) * 640, y: (rand() * 2 - 1) * 360, ...extra });
  return (k, sink) => {
    for (let i = some(12); i > 0; i--) sink.fx(at('hit', { n: 4 + rand() * 60 }));
    for (let i = some(0.8); i > 0; i--) sink.fx(at('crit', { n: 40 + rand() * 200 }));
    for (let i = some(1.5); i > 0; i--) sink.fx(at('kill', { s: 0.8 + rand() * 0.8 }));
    for (let i = some(1); i > 0; i--) sink.fx(at('pickupXp'));
    for (let i = some(0.1); i > 0; i--) sink.fx(at('pickupCoin'));
    for (let i = some(0.3); i > 0; i--) sink.fx(at('statusBurn'));
    for (let i = some(0.2); i > 0; i--) sink.fx(at('wallHit'));
    for (let i = some(0.05); i > 0; i--) sink.play(rand() < 0.5 ? 'cluck' : 'squawk', (rand() * 2 - 1) * 640, (rand() * 2 - 1) * 360);
    if (k % 6 === 0) sink.fx({ kind: 'sfx', x: 0, y: 0, id: 0, str: 'saechong' });
    if (k % 14 === 3) sink.fx({ kind: 'sfx', x: 0, y: 0, id: 0, str: 'ttakchong' });
    if (k % 40 === 9) sink.fx({ kind: 'sfx', x: 0, y: 0, id: 0, str: 'buk' });
    if (k % 30 === 17) sink.fx(at('explode', { s: 60 + rand() * 200 }));
    if (k % 90 === 45) sink.fx({ kind: 'hurt', x: 0, y: 0 });
    if (k % 600 === 60) sink.fx(at('crowCharge'));
    if (k % 600 === 150) sink.fx(at('crowRelease'));
    if (k % 600 === 200) sink.fx({ kind: 'levelUp', x: 0, y: 0 });
  };
}

/** 꾸민 싸움을 seconds 초 굽는다. 음악까지 함께 돌려, 다 섞인 소리가 넘치지 않는지 본다 */
export async function fight(seconds: number, state: MusicState | null, volumes: Volumes, density = 1, wav = false): Promise<MixRow> {
  const ctx = new OfflineAudioContext(2, Math.ceil(SR * seconds), SR);
  const engine = new Engine(ctx);
  engine.setVolumes(volumes[0], volumes[1], volumes[2], 0);
  engine.setListener(0, 0);
  let calls = 0;
  const sink: FightSink = {
    fx: (ev) => {
      calls++;
      engine.playFx(ev);
    },
    play: (name, x, y) => {
      calls++;
      engine.play(name, { x, y });
    },
  };
  const frame = makeFight(density);
  const FRAME = 1 / 60;
  const first = Math.ceil(SETTLE / FRAME);
  for (let k = first; k * FRAME < seconds - 0.05; k++) {
    void ctx.suspend(k * FRAME).then(() => {
      if (k === first && state) {
        engine.music(state);
        engine.pump(seconds);
      }
      frame(k, sink);
      void ctx.resume();
    });
  }
  const out = await ctx.startRendering();
  const tag = `싸움 x${density} · ${state ? `${state.scene} i${state.intensity ?? '-'}` : '음악 없음'} · 음량 ${volumes.join('/')}`;
  return { ...rowOfBuffer(tag, out, wav), notes: engine.stats.notes, calls, started: engine.stats.played };
}

/** 길의 입출력: 1kHz 사인을 여러 크기로 넣어 나온 봉우리를 잰다 */
export async function transfer(volumes: Volumes = FULL): Promise<{ in: number; out: number }[]> {
  const rows: { in: number; out: number }[] = [];
  for (const [name, level] of TONES) {
    const ctx = new OfflineAudioContext(2, Math.ceil(SR * (SETTLE + 0.8)), SR);
    const engine = new Engine(ctx);
    engine.setVolumes(volumes[0], volumes[1], volumes[2], 0);
    engine.play(name, undefined, SETTLE);
    const out = await ctx.startRendering();
    // 소리가 난 지 0.3~0.5초 사이(누르개가 다 누른 뒤)의 봉우리
    const x = out.getChannelData(0);
    let peak = 0;
    for (let i = Math.round((SETTLE + 0.3) * SR); i < Math.round((SETTLE + 0.5) * SR); i++) peak = Math.max(peak, Math.abs(x[i]!));
    rows.push({ in: level, out: peak });
  }
  return rows;
}

/** 엔진이 켜진 직후 at 초에 낸 소리의 봉우리. 누르개가 삼키지 않는지 본다 */
export async function early(name: string, at: number, volumes: Volumes = FULL): Promise<number> {
  const ctx = new OfflineAudioContext(2, SR, SR);
  const engine = new Engine(ctx);
  engine.setVolumes(volumes[0], volumes[1], volumes[2], 0);
  engine.play(name, undefined, at);
  const out = await ctx.startRendering();
  return rowOfBuffer(name, out, false).peak;
}

/** 길마다의 기본 크기(음량 손잡이를 끝까지 올렸을 때의 배수) */
export const trims = (): { sfx: number; music: number } => ({ sfx: SFX_TRIM * MASTER_TRIM, music: MUSIC_TRIM * MASTER_TRIM });

/** FX_SOUND 가 CORE_FX 를 빠짐없이 덮는지, 가리키는 소리가 모두 있는지 */
export function coverage(): { missing: string[]; unknown: string[]; silent: string[] } {
  const missing: string[] = [];
  const unknown: string[] = [];
  const silent: string[] = [];
  for (const kind of CORE_FX) {
    const s = FX_SOUND[kind];
    if (s === undefined) missing.push(kind);
    else if (s === null) silent.push(kind);
    else if (!findSound(s)) unknown.push(`${kind}→${s}`);
  }
  return { missing, unknown, silent };
}

export const api = { SR, names, sound, burst, music, fight, transfer, early, trims, coverage };
export type CheckApi = typeof api;
