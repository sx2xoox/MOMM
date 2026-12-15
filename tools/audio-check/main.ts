/**
 * 소리 검사대. http://localhost:5205/tools/audio-check/index.html
 *
 * 소리를 눌러 듣고, 구운 모양(파형·스펙트럼)을 본다. 음악 장면과 거셈을 바꿔 가며 듣는다.
 * 숫자로 재는 일은 check.cjs 가 window.audioCheck 를 불러서 한다:
 *   node tools/audio-check/check.cjs            → 표를 찍고, 어긋난 것이 있으면 실패로 끝난다
 *
 * 주소 뒤에 붙이는 값(갈무리용):
 *  sheet=crow_full,cluck,@boss/1/2/0/8   소리나 음악(@장면/거셈/장단/변주/초)의 그림만 늘어놓는다
 *  cols=3                                 한 줄에 몇 장
 *  pitch=1                                목청 높이를 덧그린다
 */
import '@/styles/fonts.css';
import { audio } from '@/audio';
import type { MusicScene, MusicState } from '@/audio';
import { fft, measure, pitchTrack } from '@/audio/dsp/analyze';
import { P } from '@/render/palette';
import './check.css';
import { api, baked, makeFight, musicBuffer, musicTag, names } from './harness';
import type { CheckApi } from './harness';

declare global {
  interface Window {
    audioCheck: CheckApi;
  }
}
window.audioCheck = api;

const q = new URLSearchParams(location.search);
const root = document.documentElement;
for (const [k, c] of Object.entries(P)) root.style.setProperty(`--c-${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`, c);

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

// ── 그림 ─────────────────────────────────────────────────────────

const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
/** 세기(dB, 가장 큰 값 기준) → 색. 조용한 쪽은 밤, 센 쪽은 종이 */
const HEAT: readonly (readonly [number, [number, number, number]])[] = [
  [-84, rgb(P.nightDeep)],
  [-62, rgb(P.indigo)],
  [-44, rgb(P.indigoLit)],
  [-28, rgb(P.jade)],
  [-12, rgb(P.gardenia)],
  [0, rgb(P.white)],
];
function heat(dbv: number, out: Uint8ClampedArray, o: number): void {
  let i = 1;
  while (i < HEAT.length - 1 && dbv > HEAT[i]![0]) i++;
  const a = HEAT[i - 1]!;
  const b = HEAT[i]!;
  const u = Math.max(0, Math.min(1, (dbv - a[0]) / (b[0] - a[0])));
  out[o] = a[1][0] + (b[1][0] - a[1][0]) * u;
  out[o + 1] = a[1][1] + (b[1][1] - a[1][1]) * u;
  out[o + 2] = a[1][2] + (b[1][2] - a[1][2]) * u;
  out[o + 3] = 255;
}

const F_LO = 50;
const F_HI = 16000;
const WAVE_H = 54;
const SPEC_H = 168;
const AXIS_H = 14;

/** 파형(위)과 스펙트럼(아래, 세로는 로그 주파수)을 그린다 */
function draw(canvas: HTMLCanvasElement, x: Float32Array, sr: number, withPitch: boolean): void {
  const W = 480;
  const H = WAVE_H + SPEC_H + AXIS_H;
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  g.fillStyle = P.nightDeep;
  g.fillRect(0, 0, W, H);
  const n = x.length;
  const seconds = n / sr;

  // 파형
  let peak = 1e-6;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(x[i]!));
  g.fillStyle = P.celadon;
  for (let px = 0; px < W; px++) {
    const a = Math.floor((px / W) * n);
    const b = Math.max(a + 1, Math.floor(((px + 1) / W) * n));
    let lo = 0;
    let hi = 0;
    for (let i = a; i < b && i < n; i++) {
      const v = x[i]!;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    const y0 = WAVE_H / 2 - (hi / peak) * (WAVE_H / 2 - 2);
    const y1 = WAVE_H / 2 - (lo / peak) * (WAVE_H / 2 - 2);
    g.fillRect(px, y0, 1, Math.max(1, y1 - y0));
  }

  // 스펙트럼
  const N = seconds < 0.5 ? 1024 : 2048;
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  const img = g.createImageData(W, SPEC_H);
  const cells = new Float32Array(W * SPEC_H);
  let top = 1e-12;
  const binOf = (row: number): number => (F_LO * Math.pow(F_HI / F_LO, 1 - row / SPEC_H) * N) / sr;
  for (let px = 0; px < W; px++) {
    const centre = Math.floor(((px + 0.5) / W) * n);
    for (let i = 0; i < N; i++) {
      const s = centre - N / 2 + i;
      re[i] = s >= 0 && s < n ? x[s]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))) : 0;
      im[i] = 0;
    }
    fft(re, im);
    for (let row = 0; row < SPEC_H; row++) {
      const b0 = Math.max(1, Math.floor(binOf(row + 1)));
      const b1 = Math.min(N / 2 - 1, Math.max(b0, Math.ceil(binOf(row))));
      let m = 0;
      for (let b = b0; b <= b1; b++) m = Math.max(m, re[b]! * re[b]! + im[b]! * im[b]!);
      cells[row * W + px] = m;
      if (m > top) top = m;
    }
  }
  for (let i = 0; i < cells.length; i++) heat(10 * Math.log10(cells[i]! / top + 1e-12), img.data, i * 4);
  g.putImageData(img, 0, WAVE_H);

  const yOf = (f: number): number => WAVE_H + SPEC_H * (1 - Math.log(f / F_LO) / Math.log(F_HI / F_LO));
  if (withPitch) {
    g.fillStyle = P.vermilion;
    const hop = Math.max(0.005, seconds / 240);
    const track = pitchTrack(x, sr, hop, 90, 2600);
    for (let i = 0; i < track.length; i++) {
      const f = track[i]!;
      if (f > 0) g.fillRect(((i * hop) / seconds) * W - 1, yOf(f) - 1, 2, 2);
    }
  }

  // 눈금: 주파수(왼쪽), 시간(아래)
  g.font = '10px system-ui, sans-serif';
  g.textBaseline = 'middle';
  for (const f of [100, 1000, 10000]) {
    g.fillStyle = P.ashDark;
    g.fillRect(0, yOf(f), W, 1);
    g.fillStyle = P.paper;
    g.fillText(f >= 1000 ? `${f / 1000}k` : String(f), 3, yOf(f) - 7);
  }
  const step = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5].find((s) => seconds / s <= 10) ?? 5;
  g.textBaseline = 'alphabetic';
  for (let t = 0; t < seconds; t += step) {
    const px = (t / seconds) * W;
    g.fillStyle = P.ashDark;
    g.fillRect(px, WAVE_H + SPEC_H, 1, 4);
    g.fillStyle = P.paperShade;
    g.fillText(step < 1 ? t.toFixed(2) : String(t), px + 2, H - 2);
  }
}

function describe(l: Float32Array, r: Float32Array | null, sr: number, extra = ''): string {
  const m = measure(l, r, sr);
  const bands = m.bands.map((b) => Math.round(b * 100)).join(' / ');
  return `봉우리 ${m.peak.toFixed(2)} · 크기 ${m.loud.toFixed(1)}dB · 길이 ${m.dur.toFixed(2)}초 · 무게중심 ${Math.round(m.centroid)}Hz\n낮음→높음 ${bands} · 치는 횟수 ${m.onsets}${extra}`;
}

function mono(l: Float32Array, r: Float32Array | null): Float32Array {
  if (!r) return l;
  const out = new Float32Array(l.length);
  for (let i = 0; i < l.length; i++) out[i] = (l[i]! + r[i]!) * 0.5;
  return out;
}

function panel(title: string, l: Float32Array, r: Float32Array | null, sr: number, withPitch: boolean, extra = ''): HTMLElement {
  const box = document.createElement('article');
  box.className = 'panel';
  const h = document.createElement('h3');
  h.textContent = title;
  const canvas = document.createElement('canvas');
  draw(canvas, mono(l, r), sr, withPitch);
  const p = document.createElement('p');
  p.textContent = describe(l, r, sr, extra);
  box.append(h, canvas, p);
  return box;
}

/** "@boss/1/2/0/8" → 음악 장면과 길이 */
function parseMusic(item: string): { state: MusicState; seconds: number } {
  const [scene, intensity, jangdan, theme, seconds] = item.slice(1).split('/');
  const state: MusicState = { scene: (scene ?? 'combat') as MusicScene };
  if (intensity) state.intensity = Number(intensity);
  if (jangdan) state.jangdan = Number(jangdan);
  if (theme) state.theme = Number(theme);
  return { state, seconds: seconds ? Number(seconds) : 8 };
}

async function showSheet(items: string[]): Promise<void> {
  const sheet = $('sheet');
  $('bar').hidden = true;
  $('desk').hidden = true;
  sheet.hidden = false;
  sheet.style.setProperty('--cols', q.get('cols') ?? '3');
  const withPitch = q.get('pitch') === '1';
  for (const item of items) {
    if (item.startsWith('@')) {
      const { state, seconds } = parseMusic(item);
      const { buffer, notes } = await musicBuffer(state, seconds);
      sheet.append(panel(`음악 · ${musicTag(state)}`, buffer.getChannelData(0), buffer.getChannelData(1), buffer.sampleRate, false, ` · 음 ${notes}개`));
    } else {
      const b = baked(item);
      if (b) sheet.append(panel(item, b.l, b.r, b.sr, withPitch));
    }
  }
  document.body.dataset.ready = '1';
}

// ── 듣기 ─────────────────────────────────────────────────────────

const MUSIC_SOUNDS = /^(jg_|buk_|kk_|jing|bak$)/;
const SCENES: readonly (readonly [MusicScene, string])[] = [
  ['silence', '고요'],
  ['title', '첫 화면'],
  ['hub', '굴'],
  ['map', '길목'],
  ['combat', '싸움'],
  ['boss', '우두머리'],
  ['dawn', '날이 밝았다'],
  ['win', '밤을 지켰다'],
];
const JANGDAN = ['굿거리', '자진모리', '휘모리', '엇모리', '세마치'];

function showDesk(): void {
  const grid = $('grid');
  const detail = $('detail');
  const stateOut = $<HTMLOutputElement>('state');
  const all = names();

  const select = (name: string): void => {
    audio.unlock();
    audio.play(name);
    const b = baked(name);
    if (b) detail.replaceChildren(panel(name, b.l, b.r, b.sr, q.get('pitch') === '1'));
  };
  for (const name of all) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.dataset.name = name;
    if (MUSIC_SOUNDS.test(name)) b.dataset.kind = 'music';
    b.addEventListener('click', () => select(name));
    grid.append(b);
  }
  $<HTMLInputElement>('filter').addEventListener('input', (e) => {
    const needle = (e.target as HTMLInputElement).value.trim().toLowerCase();
    for (const b of grid.children) (b as HTMLElement).hidden = needle !== '' && !(b as HTMLElement).dataset.name!.includes(needle);
  });

  const volume = (): void =>
    audio.setVolumes(Number($<HTMLInputElement>('vol-master').value), Number($<HTMLInputElement>('vol-music').value), Number($<HTMLInputElement>('vol-sfx').value));
  for (const id of ['vol-master', 'vol-music', 'vol-sfx']) $(id).addEventListener('input', volume);
  volume();
  $('unlock').addEventListener('click', () => audio.unlock());

  // 음악
  const now: MusicState = { scene: 'silence', intensity: 0.4, jangdan: 1, theme: 0 };
  const chips = (host: HTMLElement, labels: readonly string[], current: () => number, pick: (i: number) => void): (() => void) => {
    const buttons = labels.map((label, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', () => {
        pick(i);
        audio.unlock();
        audio.music(now);
        paint();
      });
      host.append(b);
      return b;
    });
    const paint = (): void => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === current())));
    paint();
    return paint;
  };
  chips(
    $('scenes'),
    SCENES.map((s) => s[1]),
    () => SCENES.findIndex((s) => s[0] === now.scene),
    (i) => (now.scene = SCENES[i]![0]),
  );
  chips($('jangdans'), JANGDAN, () => now.jangdan ?? 1, (i) => (now.jangdan = i));
  chips(
    $('themes'),
    ['변주 하나', '변주 둘', '변주 셋', '변주 넷'],
    () => now.theme ?? 0,
    (i) => (now.theme = i),
  );
  const intensity = $<HTMLInputElement>('intensity');
  intensity.addEventListener('input', () => {
    now.intensity = Number(intensity.value);
    $('intensity-out').textContent = now.intensity.toFixed(2);
    audio.music(now);
  });
  $('duck').addEventListener('click', () => audio.duck(0.7, 2));

  // 꾸민 싸움: 실제 싸움만큼의 연출 이벤트를 쏟아 본다
  const brawl = $('brawl');
  let timer: ReturnType<typeof setInterval> | null = null;
  brawl.addEventListener('click', () => {
    audio.unlock();
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    } else {
      const frame = makeFight(1, Math.floor(performance.now()));
      let k = 0;
      audio.setListener(0, 0);
      timer = setInterval(() => frame(++k, { fx: (ev) => audio.playFx(ev), play: (name, x, y) => audio.play(name, { x, y }) }), 1000 / 60);
    }
    brawl.setAttribute('aria-pressed', String(timer !== null));
  });

  setInterval(() => {
    stateOut.textContent = `소리 ${all.length}개 · ${audio.unlocked ? '켜짐' : '꺼짐(눌러서 켠다)'}`;
  }, 250);

  const first = q.get('sound');
  if (first) {
    const b = baked(first);
    if (b) detail.replaceChildren(panel(first, b.l, b.r, b.sr, q.get('pitch') === '1'));
  }
  document.body.dataset.ready = '1';
}

const sheet = q.get('sheet');
if (sheet) void showSheet(sheet.split(',').filter(Boolean));
else showDesk();
