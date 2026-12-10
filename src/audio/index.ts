/**
 * 소리. 전부 합성한다(파일 없음).
 *
 *   import { audio } from '@/audio';
 *   audio.unlock();                       // 첫 클릭·키 입력에서
 *   audio.playFx(ev);                     // world.fx 의 이벤트마다
 *   audio.music({ scene: 'combat', intensity: 0.6, jangdan: 1 });
 *
 * 소리를 낼 수 없는 환경(브라우저가 막았거나 Node)에서는 모든 부름이 조용히 지나간다.
 * 새 소리는 src/audio/sounds/ 에 파일을 두고 defineSound 를 부르면 들어간다.
 */
import type { FxEvent } from '@/sim/types';
import type { AudioApi, MusicState, PlayOpts } from './api';
import { Engine } from './engine';
import { soundNames } from './registry';
import './sounds';

/** 음악 예약을 미는 간격(ms) */
const TICK = 40;
/** 가려진 탭에서는 타이머가 1초에 한 번만 돈다. 그동안 끊기지 않게 멀리까지 걸어 둔다(초) */
const HIDDEN_AHEAD = 1.6;
/** 미리 굽기: 한 번에 이만큼(ms)만 굽고 쉰다 — 화면이 끊기지 않게 */
const BAKE_SLICE = 5;
const BAKE_REST = 12;

type ContextCtor = new (options?: AudioContextOptions) => AudioContext;

class Speaker implements AudioApi {
  private engine: Engine | null = null;
  private ctx: AudioContext | null = null;
  /** 소리를 낼 수 없는 환경 */
  private dead = false;
  private paused = false;
  private volumes: [number, number, number] = [0.8, 0.6, 0.8];
  private lx = 0;
  private ly = 0;
  private wanted: MusicState = { scene: 'silence' };
  private timer: ReturnType<typeof setInterval> | null = null;
  private baking = false;
  private warned = false;

  get unlocked(): boolean {
    return this.ctx !== null && (this.paused || this.ctx.state === 'running');
  }

  unlock(): void {
    if (this.dead) return;
    try {
      if (!this.engine) this.open();
      this.wake();
    } catch (err) {
      this.dead = true;
      this.close();
      this.note(err);
    }
  }

  private open(): void {
    const g = globalThis as { AudioContext?: ContextCtor; webkitAudioContext?: ContextCtor };
    const Ctor = g.AudioContext ?? g.webkitAudioContext;
    if (!Ctor) {
      this.dead = true;
      return;
    }
    const ctx = new Ctor({ latencyHint: 'interactive' });
    const engine = new Engine(ctx);
    engine.setVolumes(this.volumes[0], this.volumes[1], this.volumes[2], 0);
    engine.setListener(this.lx, this.ly);
    engine.music(this.wanted);
    engine.bank.warmAll();
    this.ctx = ctx;
    this.engine = engine;
    this.startClock();
  }

  /** 브라우저가 재워 둔 소리 시계를 깨운다 */
  private wake(): void {
    const ctx = this.ctx;
    if (!ctx || this.paused || ctx.state === 'running') return;
    void ctx.resume().catch(() => undefined);
  }

  private close(): void {
    this.stopClock();
    try {
      this.engine?.dispose();
      void this.ctx?.close().catch(() => undefined);
    } catch {
      // 닫다가 난 일은 더 할 것이 없다
    }
    this.engine = null;
    this.ctx = null;
  }

  private startClock(): void {
    if (this.timer !== null) return;
    this.timer = setInterval(() => this.tick(), TICK);
    this.tick();
  }

  private stopClock(): void {
    if (this.timer === null) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  private tick(): void {
    const engine = this.engine;
    if (!engine) return;
    try {
      const hidden = typeof document !== 'undefined' && document.hidden;
      engine.pump(hidden ? engine.now() + HIDDEN_AHEAD : undefined);
      if (!this.baking && engine.bank.pending > 0) this.bake();
    } catch (err) {
      this.note(err);
    }
  }

  private bake(): void {
    this.baking = true;
    const step = (): void => {
      const engine = this.engine;
      let more = false;
      try {
        more = engine !== null && !this.paused && engine.bank.step(BAKE_SLICE);
      } catch (err) {
        this.note(err);
      }
      if (more) setTimeout(step, BAKE_REST);
      else this.baking = false;
    };
    setTimeout(step, BAKE_REST);
  }

  /** 소리 때문에 게임이 멈추면 안 된다. 개발 중에만 한 번 알린다 */
  private note(err: unknown): void {
    if (this.warned || !import.meta.env?.DEV) return;
    this.warned = true;
    console.warn('[소리]', err);
  }

  /** 소리를 낼 수 있는 상태면 엔진을 돌려준다 */
  private live(): Engine | null {
    return this.engine && !this.paused && this.ctx?.state === 'running' ? this.engine : null;
  }

  setVolumes(master: number, music: number, sfx: number): void {
    this.volumes = [master, music, sfx];
    try {
      this.engine?.setVolumes(master, music, sfx);
    } catch (err) {
      this.note(err);
    }
  }

  play(name: string, opts?: PlayOpts): void {
    try {
      void this.live()?.play(name, opts);
    } catch (err) {
      this.note(err);
    }
  }

  playFx(ev: FxEvent): void {
    try {
      this.live()?.playFx(ev);
    } catch (err) {
      this.note(err);
    }
  }

  setListener(x: number, y: number): void {
    this.lx = x;
    this.ly = y;
    this.engine?.setListener(x, y);
  }

  music(state: MusicState): void {
    this.wanted = { ...state };
    try {
      this.engine?.music(state);
    } catch (err) {
      this.note(err);
    }
  }

  duck(amount: number, seconds: number): void {
    try {
      this.engine?.duck(amount, seconds);
    } catch (err) {
      this.note(err);
    }
  }

  suspend(): void {
    this.paused = true;
    this.stopClock();
    try {
      if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => undefined);
    } catch (err) {
      this.note(err);
    }
  }

  resume(): void {
    if (!this.paused) {
      this.wake();
      return;
    }
    this.paused = false;
    if (!this.engine) return;
    try {
      this.wake();
      this.startClock();
    } catch (err) {
      this.note(err);
    }
  }

  names(): string[] {
    return soundNames();
  }
}

export const audio: AudioApi = new Speaker();

export type { AudioApi, MusicScene, MusicState, PlayOpts } from './api';
export { FX_SOUND, ITEM_SOUND, UI_SOUND } from './fx';
export { defineInstrument, defineSound } from './registry';
export type { InstrumentDef, Layer, NoteSpec, Recipe, SoundDef, SoundOpts } from './recipe';
