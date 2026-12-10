/**
 * 구운 소리 창고.
 * 조리법을 한 번 구워 AudioBuffer 로 두고 돌려 쓴다. 문이 열리면(unlock) 틈틈이 미리 굽고,
 * 아직 굽지 않은 소리를 부르면 그 자리에서 굽는다(소리가 빠지는 것보다 한 번 더딘 편이 낫다).
 */
import { RENDER_SR } from './dsp/curve';
import { renderRecipe, renderSteps } from './dsp/render';
import type { Rendered } from './dsp/render';
import { midiToHz } from './music/modes';
import type { Ornament, SoundDef } from './recipe';
import { allSounds, findInstrument } from './registry';

/** 가락 음을 담아 두는 한도(바이트). 넘치면 오래 안 쓴 것부터 버린다 */
const NOTE_BUDGET = 28 * 1024 * 1024;

function hashName(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** 소리 이름과 판 번호로 정해지는 씨앗. 같은 소리는 어디서 구워도 같다 */
export const soundSeed = (name: string, variant: number): number => (hashName(name) + variant * 7919) >>> 0 || 1;

export const noteKey = (inst: string, midi: number, dur: number, orn: Ornament): string =>
  `${inst}:${midi}:${Math.round(dur * 100)}:${orn}`;

interface NoteWant {
  key: string;
  inst: string;
  midi: number;
  dur: number;
  orn: Ornament;
}

interface Kept {
  buffer: AudioBuffer;
  bytes: number;
}

/** 굽다가 쉬고 있는 소리 하나 */
interface Baking {
  key: string;
  steps: Generator<void, Rendered, void>;
}

const clock = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);

export class Bank {
  private readonly ctx: BaseAudioContext;
  private readonly sounds = new Map<string, AudioBuffer>();
  private readonly notes = new Map<string, Kept>();
  private noteBytes = 0;
  private soundQueue: { def: SoundDef; variant: number }[] = [];
  private noteQueue: NoteWant[] = [];
  private readonly wanted = new Set<string>();
  private baking: Baking | null = null;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
  }

  private toBuffer(r: Rendered): AudioBuffer {
    const buffer = this.ctx.createBuffer(r.r ? 2 : 1, r.l.length, r.sr);
    buffer.getChannelData(0).set(r.l);
    if (r.r) buffer.getChannelData(1).set(r.r);
    return buffer;
  }

  /** 소리의 variant 번째 판 */
  sound(def: SoundDef, variant: number): AudioBuffer {
    const key = `${def.name}#${variant}`;
    let buffer = this.sounds.get(key);
    if (!buffer) {
      // 마침 틈틈이 굽던 소리라면 남은 토막만 마저 굽는다
      const half = this.baking?.key === key ? this.baking.steps : null;
      if (half) this.baking = null;
      buffer = this.toBuffer(half ? finish(half) : renderRecipe(def.recipe, soundSeed(def.name, variant), RENDER_SR));
      this.sounds.set(key, buffer);
    }
    return buffer;
  }

  /** 악기의 음 하나. 모르는 악기면 null */
  note(inst: string, midi: number, dur: number, orn: Ornament): AudioBuffer | null {
    const key = noteKey(inst, midi, dur, orn);
    const kept = this.notes.get(key);
    if (kept) {
      // 방금 쓴 것을 맨 뒤로(가장 늦게 버려진다)
      this.notes.delete(key);
      this.notes.set(key, kept);
      return kept.buffer;
    }
    const def = findInstrument(inst);
    if (!def) return null;
    const recipe = def.note({ freq: midiToHz(midi), dur, orn });
    const buffer = this.toBuffer(renderRecipe(recipe, (hashName(inst) + midi * 131 + Math.round(dur * 100)) >>> 0 || 1, RENDER_SR));
    const bytes = buffer.length * buffer.numberOfChannels * 4;
    this.notes.set(key, { buffer, bytes });
    this.noteBytes += bytes;
    this.wanted.delete(key);
    if (this.noteBytes > NOTE_BUDGET) {
      for (const [k, v] of this.notes) {
        if (this.noteBytes <= NOTE_BUDGET * 0.8 || k === key) break;
        this.notes.delete(k);
        this.noteBytes -= v.bytes;
      }
    }
    return buffer;
  }

  /** 곧 쓸 음. 틈날 때 굽는다 */
  wantNote(inst: string, midi: number, dur: number, orn: Ornament): void {
    const key = noteKey(inst, midi, dur, orn);
    if (this.notes.has(key) || this.wanted.has(key)) return;
    this.wanted.add(key);
    this.noteQueue.push({ key, inst, midi, dur, orn });
  }

  /**
   * 등록된 소리를 모두 굽기 줄에 세운다.
   * 화면 소리와 장단 악기가 먼저(곧바로 쓰인다), 그다음 자주 나는 짧은 소리, 길고 드문 소리는 맨 뒤.
   */
  warmAll(): void {
    const rank = (d: SoundDef): number => {
      if (d.name.startsWith('ui_')) return 0;
      if (d.carry === 0 && (d.gap ?? 25) <= 120 && (d.voices ?? 3) >= 2) return 1;
      return 2 + (d.prio ?? 1);
    };
    const defs = allSounds().slice().sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    this.soundQueue = [];
    // 첫 판을 모두 구운 뒤에 나머지 판을 굽는다
    for (const def of defs) if (!this.sounds.has(`${def.name}#0`)) this.soundQueue.push({ def, variant: 0 });
    for (const def of defs) {
      for (let v = 1; v < (def.variants ?? 1); v++) if (!this.sounds.has(`${def.name}#${v}`)) this.soundQueue.push({ def, variant: v });
    }
  }

  /** 아직 줄에 남은 수 */
  get pending(): number {
    return this.soundQueue.length + this.noteQueue.length + (this.baking ? 1 : 0);
  }

  get baked(): number {
    return this.sounds.size + this.notes.size;
  }

  /**
   * budget(ms) 만큼만 굽는다. 더 남았으면 true. 곧 쓸 가락 음이 먼저다.
   * 긴 소리는 겹 하나씩 토막 내어 굽는다 — 한 번에 수백 ms 씩 화면을 세우지 않으려고.
   */
  step(budget: number): boolean {
    const t0 = clock();
    do {
      const n = this.noteQueue.shift();
      if (n) {
        this.note(n.inst, n.midi, n.dur, n.orn);
        continue;
      }
      if (!this.baking) {
        const s = this.soundQueue.shift();
        if (!s) return false;
        const key = `${s.def.name}#${s.variant}`;
        if (this.sounds.has(key)) continue;
        this.baking = { key, steps: renderSteps(s.def.recipe, soundSeed(s.def.name, s.variant), RENDER_SR) };
      }
      const r = this.baking.steps.next();
      if (r.done) {
        this.sounds.set(this.baking.key, this.toBuffer(r.value));
        this.baking = null;
      }
    } while (clock() - t0 < budget);
    return this.pending > 0;
  }
}

function finish(steps: Generator<void, Rendered, void>): Rendered {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}
