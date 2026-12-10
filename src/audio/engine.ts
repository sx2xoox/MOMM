/**
 * 소리 엔진. 구운 소리를 길에 실어 내보낸다.
 *
 *   효과음 ──┬──────────────► 누르개 ─┐
 *            └► 방(짧은 울림) ─┘        ├─► 효과음 크기 ─┐
 *   큰 사건(prio 3) ───────────────────┘                ├─► 으뜸 크기 ─► 끝누르개 ─► 끝막이 ─► 스피커
 *   음악 ────┬──────────────► 여닫이 ─► 음악 크기 ─► 낮춤 ─┘
 *  (타악·줄·바람) └► 마당(긴 울림) ─┘
 *
 * 큰 사건(울음, 우두머리, 쓰러짐 …)은 누르개를 건너뛴다 — 싸움 소리에 묻히지 않고,
 * 끝누르개가 그 순간 나머지를 살짝 눌러 자리를 내준다.
 *
 * 실제 스피커(AudioContext)와 검사용(OfflineAudioContext) 어느 쪽에도 물릴 수 있다.
 * 닭 200마리가 한꺼번에 맞아도 찢어지지 않게 세 겹으로 막는다: 목소리 장부(같은 소리는 뭉친다) →
 * 누르개 → 끝막이(0.96 을 넘지 않는다).
 */
import type { FxEvent } from '@/sim/types';
import type { MusicState, PlayOpts } from './api';
import { Bank } from './bank';
import { compressorMakeup, roomImpulse, softClipCurve } from './dynamics';
import type { Room } from './dynamics';
import { FxMemory, fxToPlay, spawnVoice } from './fx';
import { Conductor } from './music/conductor';
import type { MusicOut } from './music/conductor';
import type { Group } from './music/song';
import type { Ornament } from './recipe';
import { findSound } from './registry';
import { VoiceBook, place, volumeToGain } from './voices';

/** 효과음 누르개: 하나씩 날 때는 거의 건드리지 않고, 여럿이 겹칠 때 눌러 준다 */
export const SFX_COMP = { threshold: -15, knee: 10, ratio: 4, attack: 0.004, release: 0.14 };
/** 끝누르개: 음악과 효과음을 더한 것이 넘칠 때만. 빨리 잡아야 북 머리가 끝막이까지 가지 않는다 */
export const LIMITER = { threshold: -6, knee: 3, ratio: 18, attack: 0.001, release: 0.1 };
/** 끝막이: KNEE 까지는 그대로, 그 위는 눕혀서 CEILING 을 넘지 않는다. RANGE 는 받아 낼 수 있는 가장 큰 입력 */
export const CLIP = { range: 4, knee: 0.8, ceiling: 0.96 };

/**
 * 길마다의 기본 크기. 음량 손잡이의 기본값(으뜸 0.8 · 음악 0.6 · 효과음 0.8)에서
 * 한창 싸울 때의 효과음이 -20dB(RMS)쯤, 음악이 그보다 6~8dB 아래에 오도록 잡았다.
 * 손잡이를 끝까지 올리면 끝누르개가 일을 한다.
 */
export const MASTER_TRIM = 1.6;
export const SFX_TRIM = 1.2;
export const MUSIC_TRIM = 1.2;
/**
 * 누르개는 켜진 직후 0.15초쯤 소리를 삼킨다(안의 저울이 0 에서 출발한다).
 * 그동안은 누르개를 건너뛰는 길로 내보낸다 — 첫 누름 소리가 묻히지 않게.
 */
const WARMUP = 0.2;
const WARMUP_FADE = 0.03;
/** 마당 울림으로 보내는 양 — 타악은 조금, 줄은 더, 바람은 넉넉히 */
const MUSIC_SEND: Record<Group, number> = { drum: 0.1, pluck: 0.22, wind: 0.4 };
const SFX_SEND = 0.055;
/** 이 순서(prio)부터는 큰 사건이다: 누르개를 건너뛴다 */
const FORE_PRIO = 3;
const YARD: Room = { time: 1.7, pre: 0.018, damp: 0.6 };
const ROOM: Room = { time: 0.8, pre: 0.008, damp: 0.75 };

export interface EngineOpts {
  /** 검사용: 목소리 장부(뭉치기·한도)를 끈다. 길의 누르개만 따로 재려고 쓴다 */
  raw?: boolean;
}

interface Voice {
  src: AudioBufferSourceNode;
  gain: GainNode;
  /** 장부의 배수를 곱하기 전 크기 */
  base: number;
  end: number;
}

interface MusicVoice {
  src: AudioBufferSourceNode;
  start: number;
  end: number;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** 지금 값에서 멈춰 세우고 그 뒤의 예약을 지운다 */
function hold(p: AudioParam, t: number): void {
  if (typeof p.cancelAndHoldAtTime === 'function') {
    p.cancelAndHoldAtTime(t);
  } else {
    const v = p.value;
    p.cancelScheduledValues(t);
    p.setValueAtTime(v, t);
  }
}

export class Engine implements MusicOut {
  readonly ctx: BaseAudioContext;
  readonly bank: Bank;
  readonly conductor: Conductor;

  private readonly raw: boolean;
  private readonly book = new VoiceBook();
  private readonly memory = new FxMemory();
  /** 울음을 모으는 닭(엔티티 id) → 그 소리의 목소리 번호. 끊기거나 울면 그 소리를 멈춘다 */
  private readonly charging = new Map<number, number>();
  private readonly voices = new Map<number, Voice>();
  private musicVoices: MusicVoice[] = [];
  private readonly turn = new Map<string, number>();
  private readonly warned = new Set<string>();
  private rawId = 0;
  private plays = 0;
  private musicNotes = 0;
  private seed = 0x2f6e2b1;
  private lx = 0;
  private ly = 0;

  private readonly master: GainNode;
  private readonly sfxIn: GainNode;
  private readonly foreIn: GainNode;
  private readonly sfxVol: GainNode;
  private readonly groups: Record<Group, GainNode>;
  private readonly musicFade: GainNode;
  private readonly musicVol: GainNode;
  private readonly duckGain: GainNode;

  constructor(ctx: BaseAudioContext, opts: EngineOpts = {}) {
    this.ctx = ctx;
    this.raw = opts.raw === true;
    this.bank = new Bank(ctx);

    const gain = (v: number): GainNode => {
      const g = ctx.createGain();
      g.gain.value = v;
      return g;
    };
    const t0 = ctx.currentTime;
    /** 누르개 하나: from → 누르개 → to. 켜진 직후에는 from → to 로 곧장 보낸다. trim 은 나가는 크기 */
    const squeeze = (c: typeof SFX_COMP, from: AudioNode, to: AudioNode, trim: number): DynamicsCompressorNode => {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = c.threshold;
      comp.knee.value = c.knee;
      comp.ratio.value = c.ratio;
      comp.attack.value = c.attack;
      comp.release.value = c.release;
      // 누르개가 스스로 얹는 이득을 되돌린다 — 작은 소리는 들어온 크기 그대로 나간다
      const warm = gain(0);
      warm.gain.setValueAtTime(0, t0 + WARMUP);
      warm.gain.linearRampToValueAtTime(trim / compressorMakeup(c.threshold, c.knee, c.ratio), t0 + WARMUP + WARMUP_FADE);
      const cold = gain(trim);
      cold.gain.setValueAtTime(trim, t0 + WARMUP);
      cold.gain.linearRampToValueAtTime(0, t0 + WARMUP + WARMUP_FADE);
      from.connect(comp);
      comp.connect(warm);
      warm.connect(to);
      from.connect(cold);
      cold.connect(to);
      return comp;
    };
    const room = (r: Room, seed: number): ConvolverNode => {
      const [l, rr] = roomImpulse(ctx.sampleRate, r, seed);
      const buffer = ctx.createBuffer(2, l.length, ctx.sampleRate);
      buffer.getChannelData(0).set(l);
      buffer.getChannelData(1).set(rr);
      const conv = ctx.createConvolver();
      conv.normalize = false;
      conv.buffer = buffer;
      return conv;
    };

    // 끝: 으뜸 크기 → 끝누르개 → 끝막이 → 스피커
    this.master = gain(1);
    const clipIn = gain(1 / CLIP.range);
    const clip = ctx.createWaveShaper();
    clip.curve = softClipCurve(CLIP.range, CLIP.knee, CLIP.ceiling);
    const boost = gain(MASTER_TRIM);
    this.master.connect(boost);
    squeeze(LIMITER, boost, clipIn, 1);
    clipIn.connect(clip);
    clip.connect(ctx.destination);

    // 효과음
    this.sfxIn = gain(1);
    this.sfxVol = gain(1);
    const sfxComp = squeeze(SFX_COMP, this.sfxIn, this.sfxVol, SFX_TRIM);
    const sfxSend = gain(SFX_SEND);
    const sfxRoom = room(ROOM, 11);
    this.sfxIn.connect(sfxSend);
    sfxSend.connect(sfxRoom);
    sfxRoom.connect(sfxComp);
    this.foreIn = gain(SFX_TRIM);
    this.foreIn.connect(this.sfxVol);
    this.sfxVol.connect(this.master);

    // 음악
    const sum = gain(MUSIC_TRIM);
    const yard = room(YARD, 23);
    yard.connect(sum);
    const group = (send: number): GainNode => {
      const g = gain(1);
      g.connect(sum);
      const s = gain(send);
      g.connect(s);
      s.connect(yard);
      return g;
    };
    this.groups = { drum: group(MUSIC_SEND.drum), pluck: group(MUSIC_SEND.pluck), wind: group(MUSIC_SEND.wind) };
    this.musicFade = gain(1);
    this.musicVol = gain(1);
    this.duckGain = gain(1);
    sum.connect(this.musicFade);
    this.musicFade.connect(this.musicVol);
    this.musicVol.connect(this.duckGain);
    this.duckGain.connect(this.master);

    this.conductor = new Conductor(this);
  }

  /** 작은 난수(LCG). 높이를 흩뜨리는 데만 쓴다 */
  private rand(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private nextVariant(name: string, variants: number): number {
    const v = ((this.turn.get(name) ?? -1) + 1) % variants;
    this.turn.set(name, v);
    return v;
  }

  private warn(what: string): void {
    if (!import.meta.env?.DEV || this.warned.has(what)) return;
    this.warned.add(what);
    console.warn(`[소리] ${what}`);
  }

  readonly known = (name: string): boolean => findSound(name) !== undefined;

  /**
   * 지금 울리는 효과음 수 · 지금 울리는 음악 음 수 · 지금까지 낸 효과음 수 · 지금까지 건 음악 음 수 ·
   * 구운 소리 수 · 굽기를 기다리는 수
   */
  get stats(): { voices: number; music: number; played: number; notes: number; baked: number; pending: number } {
    const now = this.ctx.currentTime;
    return {
      voices: this.raw ? this.voices.size : this.book.active(now),
      music: this.musicVoices.reduce((n, v) => n + (v.start <= now && v.end > now ? 1 : 0), 0),
      played: this.plays,
      notes: this.musicNotes,
      baked: this.bank.baked,
      pending: this.bank.pending,
    };
  }

  /** 음량 손잡이 0..1. ramp 초에 걸쳐 옮긴다(0 이면 곧바로) */
  setVolumes(master: number, music: number, sfx: number, ramp = 0.03): void {
    const now = this.ctx.currentTime;
    const move = (p: AudioParam, v: number): void => {
      const g = volumeToGain(v);
      if (ramp <= 0) {
        p.cancelScheduledValues(now);
        p.value = g;
        p.setValueAtTime(g, now);
      } else {
        p.setTargetAtTime(g, now, ramp);
      }
    };
    move(this.master.gain, master);
    move(this.musicVol.gain, music);
    move(this.sfxVol.gain, sfx);
  }

  setListener(x: number, y: number): void {
    this.lx = x;
    this.ly = y;
  }

  /** 이름으로 소리 하나. when 을 주면 그 시각(소리 시계)에 낸다. 새 목소리를 냈으면 그 번호, 아니면 0 */
  play(name: string, opts?: PlayOpts, when?: number): number {
    const def = findSound(name);
    if (!def) {
      this.warn(`"${name}" 이라는 소리는 없다`);
      return 0;
    }
    const now = this.ctx.currentTime;
    const t = when !== undefined && when > now ? when : now;
    let level = clamp(opts?.vol ?? 1, 0, 1.5);
    if (level < 0.002) return 0;
    let pan = 0;
    const carry = def.carry ?? 1;
    if (carry > 0 && opts && opts.x !== undefined && opts.y !== undefined) {
      const at = place(this.lx, this.ly, opts.x, opts.y, carry);
      if (!at) return 0;
      level *= at.gain;
      pan = at.pan;
    }
    const vary = def.vary ?? 0.03;
    const rate = clamp((opts?.pitch ?? 1) * (1 + (this.rand() * 2 - 1) * vary), 0.25, 4);
    const variants = def.variants ?? 1;
    const buffer = this.bank.sound(def, variants > 1 ? this.nextVariant(name, variants) : 0);
    const dur = buffer.duration / rate;

    let id: number;
    let mult = 1;
    if (this.raw) {
      id = --this.rawId;
    } else {
      const a = this.book.admit(name, { voices: def.voices ?? 3, gap: (def.gap ?? 25) / 1000, prio: def.prio ?? 1 }, t, dur);
      if (!a.ok) {
        // 방금 난 같은 소리에 얹는다: 더 가까운 쪽의 크기를 따르고 조금 키운다
        const v = a.id >= 0 ? this.voices.get(a.id) : undefined;
        if (v) {
          v.base = Math.max(v.base, level);
          v.gain.gain.setTargetAtTime(v.base * a.gain, t, 0.004);
        }
        return 0;
      }
      for (const s of a.steal) this.drop(s, t);
      id = a.id;
      mult = a.gain;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = level * mult;
    src.connect(g);
    let tail: AudioNode = g;
    if (Math.abs(pan) > 0.02) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      tail = p;
    }
    tail.connect((def.prio ?? 1) >= FORE_PRIO ? this.foreIn : this.sfxIn);
    this.voices.set(id, { src, gain: g, base: level, end: t + dur });
    src.onended = (): void => {
      this.voices.delete(id);
      tail.disconnect();
    };
    src.start(t);
    if ((++this.plays & 127) === 0) this.sweep(now);
    return id;
  }

  /** 목소리 하나를 짧게 줄여 끈다(자리를 내줄 때, 울음이 끊길 때). fade 는 줄어드는 빠르기(초) */
  private drop(id: number, t: number, fade = 0.004): void {
    const v = this.voices.get(id);
    if (!v) return;
    v.gain.gain.setTargetAtTime(0, t, fade);
    try {
      v.src.stop(t + fade * 7);
    } catch {
      // 이미 끝난 소리
    }
  }

  /** 끝났는데 장부에 남은 목소리를 치운다(끝남 알림이 오지 않는 환경 대비) */
  private sweep(now: number): void {
    for (const [id, v] of this.voices) {
      if (v.end < now - 1) {
        this.voices.delete(id);
        v.gain.disconnect();
      }
    }
  }

  /** 연출 이벤트를 소리로 */
  playFx(ev: FxEvent): void {
    const now = this.ctx.currentTime;
    const p = fxToPlay(ev, this.known, this.memory, now);
    if (!p) {
      if (ev.kind === 'sfx' && ev.str) this.warn(`sfx 가 부른 "${ev.str}" 이라는 소리는 없다`);
      return;
    }
    const kind = ev.kind;
    // 울음이 끊기거나 터지면, 모으던 소리는 거기서 멎는다
    if ((kind === 'crowCut' || kind === 'crowRelease') && ev.id !== undefined) {
      const charge = this.charging.get(ev.id);
      if (charge !== undefined) {
        this.charging.delete(ev.id);
        this.drop(charge, now, 0.02);
      }
    }
    const id = this.play(p.name, { x: ev.x, y: ev.y, vol: p.vol, pitch: p.pitch });
    if (kind === 'crowCharge' && ev.id !== undefined && id !== 0) {
      if (this.charging.size > 64) this.charging.clear();
      this.charging.set(ev.id, id);
    } else if (kind === 'spawnPoof' && ev.id !== undefined && this.rand() < 0.3) {
      // 닭은 나타나면서 운다(셋에 하나쯤). 크기에 따라 삐약·꼬꼬·꼬꼬댁
      this.play(spawnVoice(ev.s ?? 1), { x: ev.x, y: ev.y, vol: 0.85 });
    }
  }

  music(state: MusicState): void {
    this.conductor.set(state);
  }

  /** 음악 예약을 민다. 실제 스피커에서는 수십 ms 마다 부른다 */
  pump(horizon?: number): void {
    this.conductor.pump(horizon);
  }

  /** 음악을 amount(0..1) 만큼 낮췄다가 seconds 초 뒤 되돌린다 */
  duck(amount: number, seconds: number): void {
    const p = this.duckGain.gain;
    const now = this.ctx.currentTime;
    hold(p, now);
    p.setTargetAtTime(1 - clamp(amount, 0, 1), now, 0.04);
    p.setTargetAtTime(1, now + Math.max(0.05, seconds), 0.25);
  }

  /** 스피커에서 떼어 낸다 */
  dispose(): void {
    this.master.disconnect();
    this.voices.clear();
    this.musicVoices = [];
    this.book.clear();
  }

  // ── 지휘(Conductor)가 쓰는 통로 ──────────────────────────────

  now(): number {
    return this.ctx.currentTime;
  }

  hit(sound: string, when: number, vel: number, pan: number, group: Group): void {
    const def = findSound(sound);
    if (!def) return;
    const variants = def.variants ?? 1;
    const buffer = this.bank.sound(def, variants > 1 ? this.nextVariant(sound, variants) : 0);
    // 사람 손은 칠 때마다 조금씩 다르다
    const vary = def.vary ?? 0;
    this.musicVoice(buffer, when, vel, pan, group, 1 + (this.rand() * 2 - 1) * vary);
  }

  note(inst: string, midi: number, dur: number, orn: Ornament, when: number, vel: number, pan: number, group: Group): void {
    const buffer = this.bank.note(inst, midi, dur, orn);
    if (buffer) this.musicVoice(buffer, when, vel, pan, group, 1);
  }

  private musicVoice(buffer: AudioBuffer, when: number, vel: number, pan: number, group: Group, rate: number): void {
    const now = this.ctx.currentTime;
    const t = when > now ? when : now;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = clamp(vel, 0, 1.5);
    src.connect(g);
    let tail: AudioNode = g;
    if (Math.abs(pan) > 0.02) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      g.connect(p);
      tail = p;
    }
    tail.connect(this.groups[group]);
    src.onended = (): void => tail.disconnect();
    src.start(t);
    this.musicNotes++;
    if (this.musicVoices.length > 96) this.musicVoices = this.musicVoices.filter((v) => v.end > now);
    this.musicVoices.push({ src, start: t, end: t + buffer.duration / rate });
  }

  prepare(inst: string, midi: number, dur: number, orn: Ornament): void {
    this.bank.wantNote(inst, midi, dur, orn);
  }

  fade(to: number, seconds: number): void {
    const p = this.musicFade.gain;
    const now = this.ctx.currentTime;
    hold(p, now);
    p.linearRampToValueAtTime(clamp(to, 0, 1), now + Math.max(0.005, seconds));
  }

  /** when 뒤로는 음악이 울리지 않게 한다: 아직 안 난 음은 물리고, 울리던 음은 when 에 끈다 */
  cancel(when: number): void {
    for (const v of this.musicVoices) {
      try {
        v.src.stop(v.start >= when ? 0 : when);
      } catch {
        // 이미 끝난 소리
      }
    }
    this.musicVoices = [];
  }

  sting(name: string): void {
    this.play(name);
  }
}
