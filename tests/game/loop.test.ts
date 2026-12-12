/**
 * 고정 간격 루프: 한 프레임에 많아야 다섯 틱, 밀린 것은 버리기, 세움(held), 느린 화면, 빨리 감기, 던짐 가두기.
 * 시계 없이(clock = null) advance(초) 를 직접 부른다.
 */
import { describe, expect, it } from 'vitest';
import { FixedLoop, MAX_FRAME, MAX_STEPS, type LoopHooks } from '@/game/loop';
import { DT } from '@/sim/types';

function rig(over: Partial<LoopHooks> = {}) {
  const log = { ticks: 0, draws: [] as Array<{ alpha: number; dt: number }>, errors: [] as Array<{ err: unknown; where: string }> };
  let held = false;
  const hooks: LoopHooks = {
    tick: () => {
      log.ticks++;
    },
    draw: (alpha, dt) => {
      log.draws.push({ alpha, dt });
    },
    held: () => held,
    onError: (err, where) => {
      log.errors.push({ err, where });
    },
    ...over,
  };
  const loop = new FixedLoop(hooks, null);
  return {
    loop,
    log,
    hold(v: boolean) {
      held = v;
    },
  };
}

describe('고정 간격 루프', () => {
  it('흐른 시간만큼 1/60초씩 민다', () => {
    const { loop, log } = rig();
    let steps = 0;
    for (let i = 0; i < 60; i++) steps += loop.advance(1 / 60);
    expect(steps).toBeGreaterThanOrEqual(59);
    expect(steps).toBeLessThanOrEqual(60);
    expect(log.ticks).toBe(steps);
    expect(log.draws).toHaveLength(60);
  });

  it('한 프레임에 다섯 틱까지만 밀고 나머지는 버린다', () => {
    const { loop, log } = rig();
    const n = loop.advance(0.2);
    expect(n).toBe(MAX_STEPS);
    expect(log.ticks).toBe(MAX_STEPS);
    expect(loop.dropped).toBeGreaterThan(0);
    // 버린 뒤에는 한 틱보다 적게 남는다: 다음 프레임에 한꺼번에 밀려 나가지 않는다
    expect(loop.alpha).toBeLessThan(1);
    expect(loop.advance(DT * 0.5)).toBeLessThanOrEqual(1);
  });

  it('아주 긴 프레임(탭을 돌아옴)은 MAX_FRAME 으로 친다', () => {
    const { loop, log } = rig();
    loop.advance(30);
    expect(log.draws[0]!.dt).toBe(MAX_FRAME);
    expect(log.ticks).toBe(MAX_STEPS);
    loop.advance(Number.NaN);
    expect(log.draws[1]!.dt).toBe(0);
  });

  it('보간값은 남은 시간 / 한 틱이다', () => {
    const { loop, log } = rig();
    loop.advance(DT * 1.5);
    expect(log.ticks).toBe(1);
    expect(log.draws[0]!.alpha).toBeCloseTo(0.5, 5);
  });

  it('세워 둔 동안 시간을 모으지 않고, 그림은 계속 그린다', () => {
    const r = rig();
    r.hold(true);
    for (let i = 0; i < 10; i++) r.loop.advance(1 / 60);
    expect(r.log.ticks).toBe(0);
    expect(r.log.draws).toHaveLength(10);
    r.hold(false);
    expect(r.loop.advance(1 / 60)).toBeLessThanOrEqual(1);
  });

  it('틱 안에서 세우면 그 프레임의 남은 틱을 버린다', () => {
    let held = false;
    let ticks = 0;
    const loop = new FixedLoop(
      {
        tick: () => {
          ticks++;
          if (ticks === 2) held = true;
        },
        draw: () => {},
        held: () => held,
        onError: () => {},
      },
      null,
    );
    loop.advance(DT * 4.5);
    expect(ticks).toBe(2);
    expect(loop.alpha).toBe(0);
  });

  it('느린 화면: 0.35배로 0.8초(실제 시간) 동안', () => {
    const { loop, log } = rig();
    loop.slow(0.35, 0.8);
    for (let i = 0; i < 48; i++) loop.advance(1 / 60);
    // 0.8초 동안 0.35배 → 약 0.28초 = 17틱 남짓
    expect(log.ticks).toBeGreaterThanOrEqual(15);
    expect(log.ticks).toBeLessThanOrEqual(18);
    const before = log.ticks;
    for (let i = 0; i < 60; i++) loop.advance(1 / 60);
    expect(log.ticks - before).toBeGreaterThanOrEqual(59);
  });

  it('빨리 감기는 한 프레임 한도도 함께 늘린다', () => {
    const { loop, log } = rig();
    loop.speed = 4;
    let total = 0;
    for (let i = 0; i < 30; i++) total += loop.advance(1 / 60);
    expect(total).toBeGreaterThanOrEqual(118);
    expect(log.ticks).toBe(total);
    expect(loop.advance(0.25)).toBe(MAX_STEPS * 4);
  });

  it('틱이 던지면 루프를 세우고 한 번만 알린다', () => {
    const { loop, log } = rig({
      tick: () => {
        throw new Error('틱에서 던짐');
      },
    });
    expect(loop.advance(1 / 30)).toBe(-1);
    expect(log.errors).toEqual([{ err: expect.any(Error), where: 'tick' }]);
    expect(loop.active).toBe(false);
    expect(log.draws).toHaveLength(0);
  });

  it('그림이 던지면 where = draw', () => {
    const { loop, log } = rig({
      draw: () => {
        throw new Error('그림에서 던짐');
      },
    });
    expect(loop.advance(1 / 60)).toBe(-1);
    expect(log.errors[0]!.where).toBe('draw');
  });

  it('시계를 받으면 requestAnimationFrame 처럼 돌고, stop 으로 선다', () => {
    let now = 0;
    const queue: Array<(t: number) => void> = [];
    const clock = {
      now: () => now,
      request: (fn: (t: number) => void) => queue.push(fn),
      cancel: () => {
        queue.length = 0;
      },
    };
    let ticks = 0;
    const loop = new FixedLoop({ tick: () => void ticks++, draw: () => {}, onError: () => {} }, clock);
    loop.start();
    expect(loop.active).toBe(true);
    for (let i = 0; i < 30; i++) {
      now += 1000 / 60;
      queue.shift()!(now);
    }
    expect(ticks).toBeGreaterThanOrEqual(29);
    loop.stop();
    expect(loop.active).toBe(false);
    expect(queue).toHaveLength(0);
  });
});
