/**
 * 지휘. 노래(Song)가 내놓는 "몇째 박에 무엇"을 소리 시계의 시각으로 바꿔 조금 앞서 예약한다.
 *
 * 화면이 버벅여도 박이 밀리지 않도록, 늘 지금보다 LOOKAHEAD 초 앞까지 미리 걸어 둔다.
 * 장면이 바뀌면 장단 머리(너무 멀면 다음 큰 박)에서 갈아탄다. 거셈은 장단마다 조금씩 따라간다.
 */
import type { MusicScene, MusicState } from '../api';
import type { Ornament } from '../recipe';
import { beatStarts } from './jangdan';
import { Song, specFor } from './song';
import type { Group, NoteEvent, SongSpec } from './song';

/** 얼마나 앞까지 예약하나(초) */
export const LOOKAHEAD = 0.3;
/** 장단 머리가 이보다 멀면 다음 큰 박에서 갈아탄다(초) */
export const MAX_WAIT = 1.6;

/** 지휘가 소리를 내는 통로. 엔진이 구현한다(테스트는 가짜를 끼운다) */
export interface MusicOut {
  /** 소리 시계(초) */
  now(): number;
  /** 구운 타악 소리 하나 */
  hit(sound: string, when: number, vel: number, pan: number, group: Group): void;
  /** 가락 음 하나 */
  note(inst: string, midi: number, dur: number, orn: Ornament, when: number, vel: number, pan: number, group: Group): void;
  /** 곧 쓸 음이니 미리 구워 두라고 알린다 */
  prepare(inst: string, midi: number, dur: number, orn: Ornament): void;
  /** 음악 전체의 크기를 seconds 초에 걸쳐 to 로 */
  fade(to: number, seconds: number): void;
  /** when 뒤에 울리도록 예약해 둔 소리를 물린다 */
  cancel(when: number): void;
  /** 효과음 하나 */
  sting(name: string): void;
}

interface Timed {
  t: number;
  e: NoteEvent;
}

/** 가락 음의 길이를 몇 가지로 묶는다(같은 음을 다시 굽지 않게) */
export function quantizeDur(inst: string, seconds: number): number {
  const step = inst === 'flute' ? 0.1 : 0.25;
  return Math.max(step, Math.round(seconds / step) * step);
}

const DEFAULT_INTENSITY: Partial<Record<MusicScene, number>> = { combat: 0.4, boss: 0.6 };

export class Conductor {
  private readonly out: MusicOut;
  private song: Song | null = null;
  /** 지금 들리고 있거나 곧 들릴 장면 */
  private scene: MusicScene = 'silence';
  private lastKey = '';
  private pending: SongSpec | null = null;
  private switchAt = 0;
  private target = 0;
  private level = 0;
  private ppm = 0;
  private index = 0;
  private start = 0;
  private pulse = 0.2;
  private queue: Timed[] = [];
  private qi = 0;

  constructor(out: MusicOut) {
    this.out = out;
  }

  /** 지금 장단 번호, 장단 머리 시각, 박 자리 길이 — 검사 도구가 읽는다 */
  get position(): { scene: MusicScene; cycle: number; start: number; pulse: number; ppm: number; level: number } {
    return { scene: this.scene, cycle: this.index, start: this.start, pulse: this.pulse, ppm: this.ppm, level: this.level };
  }

  set(state: MusicState): void {
    const scene = state.scene;
    this.target = Math.max(0, Math.min(1, state.intensity ?? DEFAULT_INTENSITY[scene] ?? 0));
    const key = `${scene}:${state.jangdan ?? -1}:${state.theme ?? 0}`;
    if (key === this.lastKey) return;
    this.lastKey = key;

    if (scene === 'dawn' || scene === 'silence') {
      const was = this.scene;
      this.halt(scene === 'dawn' ? 0.3 : 0.7);
      this.scene = scene;
      // 날이 밝는 소리는 음악이 꺼지는 자리에 한 번만
      if (scene === 'dawn' && was !== 'dawn') this.out.sting('dawn');
      return;
    }
    const spec = specFor(state);
    if (!spec) return;
    this.scene = scene;
    if (!this.song) {
      this.out.fade(1, 0.04);
      this.begin(spec, this.out.now() + 0.08);
      return;
    }
    if (this.song.spec.key === spec.key) {
      this.pending = null;
      return;
    }
    this.pending = spec;
    this.switchAt = this.pickSwitch();
  }

  /** 예약: horizon(기본: 지금 + LOOKAHEAD) 앞의 것을 전부 건다 */
  pump(horizon?: number): void {
    if (!this.song) return;
    const now = this.out.now();
    const until = horizon ?? now + LOOKAHEAD;
    // 오래 멈춰 있었다면(가려진 탭) 지나간 박을 몰아 치지 않고 지금부터 다시 센다
    const len = this.song.spec.jangdan.pulses * this.pulse;
    if (this.start + len < now - 0.5) {
      this.start = now + 0.05;
      this.open();
    }
    for (let guard = 0; guard < 4096; guard++) {
      const song: Song = this.song;
      const end = this.start + song.spec.jangdan.pulses * this.pulse;
      const sw = this.pending ? this.switchAt : Infinity;
      const limit = Math.min(until, sw, end);
      while (this.qi < this.queue.length && this.queue[this.qi]!.t < limit) this.emit(this.queue[this.qi++]!, now);
      if (this.pending && sw <= until && sw <= end) {
        const spec = this.pending;
        this.pending = null;
        this.begin(spec, sw);
        continue;
      }
      if (end <= until) {
        this.advance(end);
        continue;
      }
      break;
    }
  }

  /** 다시 이어 갈 때(탭이 돌아왔을 때) 박을 지금부터 다시 센다 */
  resync(): void {
    if (!this.song) return;
    this.start = this.out.now() + 0.06;
    this.open();
  }

  private halt(fade: number): void {
    this.out.fade(0, fade);
    this.out.cancel(this.out.now() + fade);
    this.song = null;
    this.pending = null;
    this.queue = [];
    this.qi = 0;
  }

  private begin(spec: SongSpec, at: number): void {
    this.song = new Song(spec);
    this.scene = spec.scene;
    this.index = 0;
    this.start = at;
    this.level = this.target;
    this.ppm = this.song.ppm(this.level);
    this.open();
  }

  private advance(end: number): void {
    const song = this.song!;
    this.index++;
    this.start = end;
    const spec = song.spec;
    if (spec.cycles !== undefined && spec.next !== undefined && this.index >= spec.cycles) {
      const next = specFor({ scene: spec.next });
      if (next) {
        // 스스로 넘어간 것이니, 같은 장면을 다시 청하면 처음부터 다시 하도록 기억을 고쳐 둔다
        this.lastKey = `${spec.next}:-1:0`;
        this.begin(next, end);
        return;
      }
    }
    this.open();
  }

  /** 장단 하나를 연다: 거셈과 빠르기를 조금 따라가고, 칠 것을 시각으로 바꿔 줄 세운다 */
  private open(): void {
    const song = this.song!;
    this.level += (this.target - this.level) * 0.6;
    this.ppm += (song.ppm(this.level) - this.ppm) * 0.5;
    this.pulse = 60 / this.ppm;
    const events = song.cycle(this.index, this.level);
    this.queue = events.map((e) => ({ t: this.start + e.p * this.pulse + e.shift, e }));
    this.queue.sort((a, b) => a.t - b.t);
    this.qi = 0;
    for (const e of events) this.ready(e);
    // 다음 장단의 음도 미리 구워 두게 한다
    for (const e of song.cycle(this.index + 1, this.level)) this.ready(e);
  }

  private ready(e: NoteEvent): void {
    if (e.midi > 0) this.out.prepare(e.sound, e.midi, quantizeDur(e.sound, e.len * this.pulse), e.orn);
  }

  private emit(q: Timed, now: number): void {
    const e = q.e;
    const when = Math.max(q.t, now);
    if (e.midi > 0) {
      this.out.note(e.sound, e.midi, quantizeDur(e.sound, e.len * this.pulse), e.orn, when, e.vel, e.pan, e.group);
    } else {
      this.out.hit(e.sound, when, e.vel, e.pan, e.group);
    }
  }

  /** 갈아탈 시각: 장단 머리가 가까우면 거기, 멀면 다음 큰 박 */
  private pickSwitch(): number {
    const song = this.song!;
    const j = song.spec.jangdan;
    const now = this.out.now();
    const end = this.start + j.pulses * this.pulse;
    if (end - now <= MAX_WAIT) return Math.max(end, now + 0.02);
    for (const p of beatStarts(j)) {
      const t = this.start + p * this.pulse;
      if (t >= now + 0.12) return t;
    }
    return end;
  }
}
