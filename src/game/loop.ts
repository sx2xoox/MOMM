/**
 * 고정 간격 루프. 실제로 흐른 시간을 모아 두었다가 시뮬레이션을 1/60초씩 민다.
 *
 *  - 한 프레임에 많아야 maxSteps 번만 민다. 그보다 밀렸으면 나머지는 버린다(따라잡으려다 더 밀리지 않게).
 *  - 그림은 프레임마다 한 번, 직전 틱과 지금 틱 사이의 보간값(alpha)으로 그린다.
 *  - held() 가 true 인 동안(멈춤, 히트스톱) 시간을 모으지 않는다. 그림은 계속 그린다.
 *  - slow(배율, 초): 큰 순간을 느리게 (우두머리가 쓰러질 때 0.35배로 0.8초). 초는 실제 시간이다.
 *  - speed: 개발용 빨리 감기 (봇 시험). 빨리 감을 때는 한 프레임 한도도 그만큼 늘린다.
 *  - pace(): 판의 규칙이 정하는 빠르기 (빠른 밤 quickNight: 싸움 동안 1.5). speed 와 곱한다. 한도도 그만큼 는다.
 *  - tick 이나 draw 가 던지면 루프를 세우고 onError 로 넘긴다. 같은 오류를 프레임마다 쏟지 않는다.
 *
 * 브라우저 밖(시험)에서는 start() 대신 advance(초) 를 직접 부른다.
 */
import { DT } from '@/sim/types';

export const MAX_STEPS = 5;
/** 이보다 긴 프레임 사이(탭을 돌아왔을 때 등)는 이만큼으로 친다 */
export const MAX_FRAME = 0.25;

export interface LoopHooks {
  /** 시뮬레이션 한 틱 (DT 초) */
  tick(): void;
  /** 그림 한 장. alpha = 보간값 0..1, dt = 지난 프레임 뒤 흐른 실제 시간(초) */
  draw(alpha: number, dt: number): void;
  /** true 인 동안 시뮬레이션을 세운다 (멈춤, 고르기, 히트스톱) */
  held?(): boolean;
  /** 판의 규칙이 정하는 빠르기 배율 (빠른 밤: 싸움 동안 1.5). 없으면 1 */
  pace?(): number;
  onError(err: unknown, where: 'tick' | 'draw'): void;
}

export interface FrameClock {
  now(): number;
  request(fn: (t: number) => void): number;
  cancel(id: number): void;
}

const browserClock = (): FrameClock => ({
  now: () => performance.now(),
  request: (fn) => requestAnimationFrame(fn),
  cancel: (id) => cancelAnimationFrame(id),
});

export class FixedLoop {
  /** 빨리 감기 배율 (개발용) */
  speed = 1;
  /** 이번 프레임에 민 틱 수 (재기용) */
  lastSteps = 0;
  /** 버린 틱 수 누계 */
  dropped = 0;
  /** 마지막 프레임 안에서 tick+draw 에 든 시간(ms) */
  lastWorkMs = 0;

  private acc = 0;
  private slowFactor = 1;
  private slowLeft = 0;
  private running = false;
  private handle = 0;
  private last = 0;
  private readonly clock: FrameClock | null;

  constructor(
    private readonly hooks: LoopHooks,
    clock?: FrameClock | null,
  ) {
    this.clock = clock === undefined ? (typeof requestAnimationFrame === 'function' ? browserClock() : null) : clock;
  }

  get active(): boolean {
    return this.running;
  }

  /** 보간값: 쌓인 시간 / 한 틱 */
  get alpha(): number {
    return Math.min(1, this.acc / DT);
  }

  start(): void {
    if (this.running || !this.clock) return;
    this.running = true;
    this.last = this.clock.now();
    const frame = (t: number): void => {
      if (!this.running) return;
      const dt = (t - this.last) / 1000;
      this.last = t;
      this.advance(dt);
      if (this.running) this.handle = this.clock!.request(frame);
    };
    this.handle = this.clock.request(frame);
  }

  stop(): void {
    this.running = false;
    if (this.clock && this.handle) this.clock.cancel(this.handle);
    this.handle = 0;
  }

  /** 모아 둔 시간을 버린다 (새 길목, 멈춤을 풀 때) */
  resetTime(): void {
    this.acc = 0;
    if (this.clock) this.last = this.clock.now();
  }

  /** 느린 화면: factor 배로 seconds 초(실제 시간) 동안 */
  slow(factor: number, seconds: number): void {
    this.slowFactor = Math.max(0.05, Math.min(1, factor));
    this.slowLeft = Math.max(this.slowLeft, seconds);
  }

  /**
   * 한 프레임. realDt = 지난 프레임 뒤 흐른 실제 시간(초). 민 틱 수를 돌려준다.
   * 던지면 루프를 세우고 onError 를 부른 뒤 -1 을 돌려준다.
   */
  advance(realDt: number): number {
    const t0 = this.clock ? this.clock.now() : 0;
    const dt = Number.isFinite(realDt) ? Math.max(0, Math.min(MAX_FRAME, realDt)) : 0;
    const paceRaw = this.hooks.pace?.() ?? 1;
    const pace = Number.isFinite(paceRaw) && paceRaw > 0 ? paceRaw : 1;
    let scale = this.speed * pace;
    if (this.slowLeft > 0) {
      scale *= this.slowFactor;
      this.slowLeft = Math.max(0, this.slowLeft - dt);
    }
    let steps = 0;
    try {
      if (this.hooks.held?.()) {
        this.acc = 0;
      } else {
        this.acc += dt * scale;
        const limit = MAX_STEPS * Math.max(1, Math.ceil(this.speed * pace));
        while (this.acc >= DT && steps < limit) {
          this.hooks.tick();
          this.acc -= DT;
          steps++;
          // 틱 안에서 멈춤·고르기가 열렸으면 남은 시간은 버린다 (고른 뒤 한꺼번에 밀려 나가지 않게)
          if (this.hooks.held?.()) {
            this.acc = 0;
            break;
          }
        }
        if (this.acc >= DT) {
          this.dropped += Math.floor(this.acc / DT);
          this.acc %= DT;
        }
      }
    } catch (err) {
      this.fail(err, 'tick');
      return -1;
    }
    this.lastSteps = steps;
    try {
      this.hooks.draw(this.alpha, dt);
    } catch (err) {
      this.fail(err, 'draw');
      return -1;
    }
    if (this.clock) this.lastWorkMs = this.clock.now() - t0;
    return steps;
  }

  private fail(err: unknown, where: 'tick' | 'draw'): void {
    this.stop();
    this.acc = 0;
    this.hooks.onError(err, where);
  }
}
