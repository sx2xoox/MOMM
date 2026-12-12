/**
 * 노래. "몇 번째 장단에 무엇을 치는가"를 내놓는 순수 함수다(시계도, 소리도 모른다).
 * 씨앗이 같으면 가락이 같다 — 같은 싸움에는 같은 음악이 나온다.
 */
import type { MusicScene, MusicState } from '../api';
import type { Ornament } from '../recipe';
import { makeRand } from '../dsp/sources';
import { accents, beatToPulse, jangdanOf } from './jangdan';
import type { Hit, Jangdan } from './jangdan';
import {
  FLUTE_BOSS,
  FLUTE_LONE,
  GYEMYEON,
  MENARI,
  OSTINATO_HIGH,
  OSTINATO_LOW,
  PYEONG,
  ZITHER_DEN,
  ZITHER_FEAST,
  pitchOf,
} from './modes';
import type { Mode, MotifTable } from './modes';

/** 악기 무리. 무리마다 울림(잔향)의 양이 다르다 */
export type Group = 'drum' | 'pluck' | 'wind';

export interface NoteEvent {
  /** 장단 머리부터의 자리(박 자리 단위) */
  p: number;
  /** 자리에서 앞당기거나 늦추는 시간(초). 겹채의 '기', 사람 손의 어긋남 */
  shift: number;
  /** 타악은 구운 소리 이름, 가락은 악기 이름 */
  sound: string;
  /** 가락의 음높이. 타악은 0 */
  midi: number;
  /** 가락의 길이(박 자리 수). 타악은 0 */
  len: number;
  orn: Ornament;
  vel: number;
  pan: number;
  group: Group;
}

export interface SongSpec {
  scene: MusicScene;
  /** 같은 노래인지 가리는 열쇠. 달라지면 장단 머리에서 갈아탄다 */
  key: string;
  jangdan: Jangdan;
  /** 빠르기: 분당 박 자리 수 [거셈 0, 거셈 1] */
  ppm: readonly [number, number];
  mode: Mode;
  /** 본청(midi) */
  tonic: number;
  seed: number;
  janggu: { vel: number; vary: number; fills: boolean } | null;
  /** 층이 들어오는 거셈. null 이면 그 층은 없다, 0 이면 늘 있다 */
  buk: number | null;
  kkwaeng: number | null;
  ostinato: number | null;
  jing: { every: number; soft: boolean; from: number; vel?: number } | null;
  melody: { inst: 'zither' | 'flute'; table: MotifTable; span: number; density: number; vel: number; octave: number } | null;
  /** 이만큼 장단을 돌면 next 로 넘어간다 */
  cycles?: number;
  next?: MusicScene;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** 세 수를 섞어 씨앗 하나로 */
export function mix3(a: number, b: number, c: number): number {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b) ^ Math.imul((c | 0) + 0x165667b1, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

/** 층이 얼마나 들어와 있나 0..1. 문턱 둘레에서 부드럽게 열린다 */
export function layerAmount(threshold: number | null, intensity: number): number {
  if (threshold === null) return 0;
  if (threshold <= 0) return 1;
  const t = clamp01((intensity - (threshold - 0.08)) / 0.16);
  return t * t * (3 - 2 * t);
}

const SCENE_ID: Record<MusicScene, number> = { silence: 0, title: 1, hub: 2, map: 3, combat: 4, boss: 5, dawn: 6, win: 7 };

/** 싸움의 조: 장단(곧 경)마다 본청과 조가 다르다 */
const COMBAT_KEY: readonly { mode: Mode; tonic: number }[] = [
  { mode: GYEMYEON, tonic: 45 }, // 굿거리 · 초경
  { mode: MENARI, tonic: 52 }, // 자진모리 · 이경
  { mode: GYEMYEON, tonic: 50 }, // 휘모리 · 오경
  { mode: MENARI, tonic: 47 }, // 엇모리 · 삼경
  { mode: GYEMYEON, tonic: 43 }, // 세마치 · 사경
];

/** 우두머리 변주: 조·본청·피리의 높이가 바뀐다 */
const BOSS_THEME: readonly { mode: Mode; tonic: number; octave: number }[] = [
  { mode: GYEMYEON, tonic: 45, octave: 2 },
  { mode: MENARI, tonic: 52, octave: 1 },
  { mode: GYEMYEON, tonic: 50, octave: 2 },
  { mode: PYEONG, tonic: 43, octave: 2 },
];

/** 장면 → 노래의 뼈대. 음악이 없는 장면(silence, dawn)은 null */
export function specFor(state: MusicState): SongSpec | null {
  const scene = state.scene;
  const theme = Math.max(0, Math.min(3, Math.floor(state.theme ?? 0)));
  switch (scene) {
    case 'silence':
    case 'dawn':
      return null;
    case 'title': {
      const j = jangdanOf(0);
      return {
        scene,
        key: 'title',
        jangdan: j,
        ppm: [150, 150],
        mode: GYEMYEON,
        tonic: 69,
        seed: mix3(SCENE_ID.title, 0, 0),
        janggu: null,
        buk: null,
        kkwaeng: null,
        ostinato: null,
        jing: { every: 2, soft: true, from: 0, vel: 1.4 },
        melody: { inst: 'flute', table: FLUTE_LONE, span: 1, density: 0.62, vel: 1.15, octave: 0 },
      };
    }
    case 'hub': {
      const j = jangdanOf(0);
      return {
        scene,
        key: 'hub',
        jangdan: j,
        ppm: [162, 162],
        mode: PYEONG,
        tonic: 55,
        seed: mix3(SCENE_ID.hub, 0, 0),
        janggu: { vel: 0.5, vary: 0, fills: false },
        buk: null,
        kkwaeng: null,
        ostinato: null,
        jing: null,
        melody: { inst: 'zither', table: ZITHER_DEN, span: 1, density: 0.8, vel: 1.25, octave: 0 },
      };
    }
    case 'map': {
      const j = jangdanOf(state.jangdan, 3);
      const slow = Math.round(j.ppm[0] * 0.86);
      return {
        scene,
        key: `map:${j.id}`,
        jangdan: j,
        ppm: [slow, slow],
        mode: GYEMYEON,
        tonic: 45,
        seed: mix3(SCENE_ID.map, j.id, 0),
        janggu: { vel: 1.1, vary: 0.5, fills: true },
        buk: null,
        kkwaeng: null,
        ostinato: null,
        jing: null,
        melody: null,
      };
    }
    case 'combat': {
      const j = jangdanOf(state.jangdan, 1);
      const k = COMBAT_KEY[j.id]!;
      return {
        scene,
        key: `combat:${j.id}`,
        jangdan: j,
        ppm: j.ppm,
        mode: k.mode,
        tonic: k.tonic,
        seed: mix3(SCENE_ID.combat, j.id, 0),
        janggu: { vel: 0.95, vary: 0.8, fills: true },
        buk: 0.25,
        kkwaeng: 0.5,
        ostinato: 0.75,
        jing: { every: j.jingEvery, soft: false, from: 0.5 },
        melody: null,
      };
    }
    case 'boss': {
      const j = jangdanOf(2);
      const t = BOSS_THEME[theme]!;
      return {
        scene,
        key: `boss:${theme}`,
        jangdan: j,
        ppm: [400, 452],
        mode: t.mode,
        tonic: t.tonic,
        seed: mix3(SCENE_ID.boss, j.id, theme + 1),
        janggu: { vel: 0.85, vary: 0.9, fills: true },
        buk: 0,
        kkwaeng: 0,
        ostinato: 0,
        jing: { every: 2, soft: false, from: 0 },
        melody: { inst: 'flute', table: FLUTE_BOSS, span: 2, density: 0.85, vel: 0.62, octave: t.octave },
      };
    }
    case 'win': {
      const j = jangdanOf(4);
      return {
        scene,
        key: 'win',
        jangdan: j,
        ppm: [288, 288],
        mode: PYEONG,
        tonic: 55,
        seed: mix3(SCENE_ID.win, 0, 0),
        janggu: { vel: 0.8, vary: 0.6, fills: true },
        buk: 0,
        kkwaeng: 0,
        ostinato: null,
        jing: { every: 2, soft: false, from: 0 },
        melody: { inst: 'zither', table: ZITHER_FEAST, span: 1, density: 1, vel: 0.75, octave: 1 },
        cycles: 4,
        next: 'hub',
      };
    }
  }
}

/** 가락의 짜임(여덟 토막): 0 이상은 여는 토막의 자리, 음수는 맺는 토막 */
const FORM = [0, 1, 0, -1, 2, 1, 0, -2];

/** 굴림채: 채가 튀며 점점 잦아진다. [자리(0..1), 세기] */
const BOUNCE: readonly (readonly [number, number])[] = [
  [0, 1],
  [0.3, 0.8],
  [0.52, 0.65],
  [0.7, 0.52],
  [0.84, 0.42],
];

const STROKE_VEL: Record<Hit['s'], number> = { deong: 1, kung: 0.85, deok: 0.8, gideok: 0.75, deo: 0.45, roll: 0.6 };

/** 겹채의 '기'가 '덕'보다 앞서는 시간(초) */
const GRACE = 0.055;

export class Song {
  readonly spec: SongSpec;
  private readonly acc: number[];
  /** 가락이 여는 토막을 고르는 순서(씨앗으로 섞는다) */
  private readonly order: number[];

  constructor(spec: SongSpec) {
    this.spec = spec;
    this.acc = accents(spec.jangdan);
    const n = spec.melody ? spec.melody.table.open.length : 0;
    this.order = Array.from({ length: n }, (_, i) => i);
    const rnd = makeRand(mix3(spec.seed, 0x5eed, 1));
    for (let i = n - 1; i > 0; i--) {
      const k = Math.floor(rnd() * (i + 1));
      const t = this.order[i]!;
      this.order[i] = this.order[k]!;
      this.order[k] = t;
    }
  }

  /** 이 거셈에서의 빠르기(분당 박 자리 수) */
  ppm(intensity: number): number {
    const [a, b] = this.spec.ppm;
    return a + (b - a) * clamp01(intensity);
  }

  /** index 번째 장단에 칠 것들. 자리 순서로 돌려준다 */
  cycle(index: number, intensity: number): NoteEvent[] {
    const s = this.spec;
    const j = s.jangdan;
    const i = clamp01(intensity);
    const rnd = makeRand(mix3(s.seed, index, 0x51));
    const ev: NoteEvent[] = [];
    const human = (): number => (rnd() - 0.5) * 0.008;
    const loose = (v: number): number => v * (0.94 + 0.12 * rnd());
    const drum = (p: number, sound: string, vel: number, pan: number, shift = 0): void => {
      ev.push({ p, shift: shift + human(), sound, midi: 0, len: 0, orn: 'plain', vel: loose(vel), pan, group: 'drum' });
    };

    // ── 장구 ──
    if (s.janggu) {
      const jg = s.janggu;
      let pat: readonly Hit[] = j.janggu[0]!;
      // 첫 장단은 반드시 기본형: 무슨 장단인지 먼저 들려준다
      if (index > 0) {
        if (jg.fills && (index & 3) === 3) pat = j.fill;
        else if (j.janggu.length > 1 && rnd() < jg.vary * (0.35 + 0.65 * i)) {
          pat = j.janggu[1 + Math.floor(rnd() * (j.janggu.length - 1))]!;
        }
      }
      const g = jg.vel * (0.82 + 0.18 * i);
      for (const h of pat) {
        const v = (h.v ?? STROKE_VEL[h.s]) * g;
        switch (h.s) {
          case 'deong':
            drum(h.p, 'jg_kung', v, -0.28);
            drum(h.p, 'jg_deok', v * 0.9, 0.28);
            break;
          case 'kung':
            drum(h.p, 'jg_kung', v, -0.28);
            break;
          case 'deok':
            drum(h.p, 'jg_deok', v, 0.28);
            break;
          case 'gideok':
            drum(h.p, 'jg_deo', v * 0.6, 0.28, -GRACE);
            drum(h.p, 'jg_deok', v, 0.28);
            break;
          case 'deo':
            drum(h.p, 'jg_deo', v, 0.28);
            break;
          case 'roll': {
            const span = h.span ?? 1;
            for (const [at, bv] of BOUNCE) drum(h.p + at * span, 'jg_deo', v * bv, 0.28);
            break;
          }
        }
      }
    }

    // ── 북 ──
    const bukAmt = layerAmount(s.buk, i);
    if (bukAmt > 0.02) {
      for (const h of j.buk) {
        if (h.s === 'dung') drum(h.p, 'buk_dung', (h.v ?? 1) * 0.72 * bukAmt, 0);
        else drum(h.p, 'buk_tak', (h.v ?? 0.6) * 0.8 * bukAmt, 0.1);
      }
    }

    // ── 꽹과리 ──
    const kkAmt = layerAmount(s.kkwaeng, i);
    if (kkAmt > 0.02) {
      const pat = j.kkwaeng[(index >> 1) % j.kkwaeng.length]!;
      for (const h of pat) {
        if (h.s === 'gaeng') drum(h.p, 'kk_gaeng', (h.v ?? 1) * 0.85 * kkAmt, 0.4);
        else if (h.s === 'gae') drum(h.p, 'kk_gaeng', (h.v ?? 1) * 0.45 * kkAmt, 0.4);
        else drum(h.p, 'kk_gaet', (h.v ?? 1) * 0.8 * kkAmt, 0.4);
      }
    }

    // ── 징 ──
    if (s.jing && index % s.jing.every === 0) {
      const amt = layerAmount(s.jing.from, i);
      if (amt > 0.02) {
        for (const p of j.jing) {
          ev.push({ p, shift: 0, sound: s.jing.soft ? 'jing_soft' : 'jing', midi: 0, len: 0, orn: 'plain', vel: (s.jing.vel ?? 0.6) * amt, pan: -0.4, group: 'drum' });
        }
      }
    }

    // ── 줄: 싸움의 되풀이 가락 ──
    const ostAmt = layerAmount(s.ostinato, i);
    if (ostAmt > 0.02) {
      const low = OSTINATO_LOW[s.seed % OSTINATO_LOW.length]!;
      const high = OSTINATO_HIGH[(s.seed >>> 3) % OSTINATO_HIGH.length]!;
      const at: number[] = [];
      for (let p = 0; p < j.pulses; p++) if (this.acc[p]! >= 0.55) at.push(p);
      for (let n = 0; n < at.length; n++) {
        const p = at[n]!;
        const k = (index & 1) * at.length + n;
        const strong = this.acc[p]! >= 0.75;
        const deg = strong ? low[k % low.length]! : high[k % high.length]!;
        const { midi, orn } = pitchOf(s.mode, s.tonic, deg);
        const len = (n + 1 < at.length ? at[n + 1]! : j.pulses) - p;
        ev.push({
          p,
          shift: human(),
          sound: 'zither',
          midi,
          len,
          // 짧은 음은 시김새를 넣을 틈이 없다
          orn: len >= 3 ? orn : 'plain',
          vel: loose((strong ? 0.55 : 0.41) * ostAmt),
          pan: 0.2,
          group: 'pluck',
        });
      }
    }

    // ── 가락 ──
    if (s.melody) {
      const m = s.melody;
      const unit = Math.floor(index / m.span);
      const inUnit = index - unit * m.span;
      const slot = FORM[unit % FORM.length]!;
      const closing = slot < 0;
      // 쉬는 토막: 첫 토막과 맺는 토막은 쉬지 않는다(노래가 시작하자마자 가락이 들려야 한다)
      const play = closing || unit === 0 || makeRand(mix3(s.seed, unit, 0x7e57))() < m.density;
      if (play) {
        const motif = closing
          ? m.table.close[(-slot - 1) % m.table.close.length]!
          : m.table.open[this.order[slot % this.order.length]!]!;
        const nb = j.groups.length;
        const perBeat = j.pulses / nb;
        for (const [beat, deg, lenBeats] of motif) {
          if (Math.floor(beat / nb) !== inUnit) continue;
          const { midi, orn } = pitchOf(s.mode, s.tonic + 12 * m.octave, deg);
          ev.push({
            p: beatToPulse(j, beat - inUnit * nb),
            shift: 0,
            sound: m.inst,
            midi,
            len: lenBeats * perBeat,
            orn: lenBeats >= 1 ? orn : 'plain',
            vel: m.vel,
            pan: m.inst === 'flute' ? -0.12 : 0.2,
            group: m.inst === 'flute' ? 'wind' : 'pluck',
          });
        }
      }
    }

    ev.sort((a, b) => a.p - b.p);
    return ev;
  }
}
