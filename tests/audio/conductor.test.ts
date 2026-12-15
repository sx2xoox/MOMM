/**
 * 지휘: 박을 소리 시계의 시각으로 바꿔 조금 앞서 거는 셈.
 * 가짜 통로(시계를 손으로 돌린다)를 끼워서 본다.
 */
import { describe, expect, it } from 'vitest';
import type { MusicState } from '@/audio/api';
import { Conductor, LOOKAHEAD, MAX_WAIT, quantizeDur } from '@/audio/music/conductor';
import type { MusicOut } from '@/audio/music/conductor';
import { beatStarts } from '@/audio/music/jangdan';
import type { Group } from '@/audio/music/song';
import type { Ornament } from '@/audio/recipe';

interface Sent {
  sound: string;
  midi: number;
  when: number;
  /** 걸던 순간의 시계 */
  at: number;
  vel: number;
}

class FakeOut implements MusicOut {
  t = 0;
  sent: Sent[] = [];
  fades: { to: number; seconds: number; at: number }[] = [];
  cancels: number[] = [];
  stings: string[] = [];
  prepared = new Set<string>();
  unprepared: string[] = [];

  now(): number {
    return this.t;
  }
  hit(sound: string, when: number, vel: number, _pan: number, _group: Group): void {
    this.sent.push({ sound, midi: 0, when, at: this.t, vel });
  }
  note(inst: string, midi: number, dur: number, orn: Ornament, when: number, vel: number, _pan: number, _group: Group): void {
    const key = `${inst}:${midi}:${dur}:${orn}`;
    if (!this.prepared.has(key)) this.unprepared.push(key);
    this.sent.push({ sound: inst, midi, when, at: this.t, vel });
  }
  prepare(inst: string, midi: number, dur: number, orn: Ornament): void {
    this.prepared.add(`${inst}:${midi}:${dur}:${orn}`);
  }
  fade(to: number, seconds: number): void {
    this.fades.push({ to, seconds, at: this.t });
  }
  cancel(when: number): void {
    this.cancels.push(when);
    this.sent = this.sent.filter((s) => s.when < when);
  }
  sting(name: string): void {
    this.stings.push(name);
  }
}

/** 시계를 step 초씩 until 까지 돌리며 예약을 민다 */
function run(out: FakeOut, c: Conductor, until: number, step = 0.04): void {
  while (out.t < until - 1e-9) {
    out.t = Math.min(until, out.t + step);
    c.pump();
  }
}

function start(state: MusicState): { out: FakeOut; c: Conductor } {
  const out = new FakeOut();
  const c = new Conductor(out);
  c.set(state);
  c.pump();
  return { out, c };
}

const COMBAT: MusicState = { scene: 'combat', jangdan: 1, intensity: 0.4 };

describe('예약', () => {
  it('조금 앞서 건다: 지금보다 뒤, 내다보는 폭 안', () => {
    const { out, c } = start(COMBAT);
    run(out, c, 12);
    expect(out.sent.length).toBeGreaterThan(50);
    for (const s of out.sent) {
      expect(s.when).toBeGreaterThanOrEqual(s.at);
      expect(s.when - s.at).toBeLessThanOrEqual(LOOKAHEAD + 1e-6);
    }
  });

  it('조금씩 밀어도, 한꺼번에 밀어도 같은 박에 같은 소리가 걸린다', () => {
    const a = start(COMBAT);
    run(a.out, a.c, 12, 0.04);
    const b = start(COMBAT);
    run(b.out, b.c, 12, 0.11);
    const c = start(COMBAT);
    c.c.pump(12 + LOOKAHEAD);
    const list = (o: FakeOut): string[] =>
      o.sent.filter((s) => s.when < 12).map((s) => `${s.sound}@${s.when.toFixed(4)}`).sort();
    expect(list(b.out)).toEqual(list(a.out));
    expect(list(c.out)).toEqual(list(a.out));
  });

  it('첫 박은 덩: 궁편과 채편이 함께, 곧바로', () => {
    const { out } = start({ scene: 'combat', jangdan: 1, intensity: 0 });
    const first = out.sent.filter((s) => s.when < 0.1).map((s) => s.sound).sort();
    expect(first).toEqual(['jg_deok', 'jg_kung']);
    expect(out.fades[0]).toMatchObject({ to: 1 });
  });

  it('장단의 길이는 빠르기에서 나온다', () => {
    const { out, c } = start({ scene: 'combat', jangdan: 1, intensity: 0 });
    run(out, c, 10);
    // 자진모리, 거셈 0: 분당 300 박 자리 → 12 자리에 2.4초
    const p = c.position;
    expect(p.ppm).toBeCloseTo(300, 6);
    expect(p.pulse).toBeCloseTo(0.2, 9);
    expect((p.start - 0.08) / 2.4).toBeCloseTo(p.cycle, 6);
    // 장단 머리마다 덩(채편)이 제자리에 있다
    for (let k = 0; k < p.cycle; k++) {
      const head = 0.08 + k * 2.4;
      expect(out.sent.some((s) => s.sound === 'jg_deok' && Math.abs(s.when - head) < 0.006), `머리 ${k}`).toBe(true);
    }
  });

  it('가락 음은 걸기 전에 미리 구우라고 알린다', () => {
    const { out, c } = start({ scene: 'boss', theme: 1, intensity: 1 });
    run(out, c, 20);
    expect(out.sent.some((s) => s.midi > 0)).toBe(true);
    expect(out.unprepared).toEqual([]);
  });

  it('오래 멈췄다 돌아오면 지나간 박을 몰아 치지 않는다', () => {
    const { out, c } = start(COMBAT);
    run(out, c, 3);
    const before = out.sent.length;
    out.t = 40;
    c.pump();
    const burst = out.sent.slice(before);
    expect(burst.length).toBeLessThan(12);
    for (const s of burst) expect(s.when).toBeGreaterThanOrEqual(40);
    // 그 뒤로는 다시 제 박으로 간다
    run(out, c, 46);
    expect(out.sent.filter((s) => s.when > 41).length).toBeGreaterThan(20);
  });

  it('길이를 몇 가지로 묶는다', () => {
    expect(quantizeDur('zither', 0.6)).toBe(0.5);
    expect(quantizeDur('zither', 0.05)).toBe(0.25);
    expect(quantizeDur('flute', 0.87)).toBeCloseTo(0.9, 9);
    expect(quantizeDur('flute', 0.01)).toBeCloseTo(0.1, 9);
  });
});

describe('거셈', () => {
  it('같은 장면을 다시 청하면 노래를 처음부터 다시 하지 않는다', () => {
    const { out, c } = start(COMBAT);
    run(out, c, 7);
    const cycle = c.position.cycle;
    expect(cycle).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < 20; i++) c.set({ ...COMBAT, intensity: 0.4 + i * 0.01 });
    run(out, c, 7.5);
    expect(c.position.cycle).toBeGreaterThanOrEqual(cycle);
    expect(out.cancels).toEqual([]);
  });

  it('장단마다 조금씩 따라간다: 빨라지고 층이 쌓인다', () => {
    const { out, c } = start({ scene: 'combat', jangdan: 1, intensity: 0 });
    run(out, c, 5);
    const slow = c.position.ppm;
    expect(out.sent.some((s) => s.sound.startsWith('buk_'))).toBe(false);
    c.set({ scene: 'combat', jangdan: 1, intensity: 1 });
    const levels: number[] = [];
    let last = c.position.cycle;
    while (out.t < 30) {
      run(out, c, out.t + 0.04);
      if (c.position.cycle !== last) {
        last = c.position.cycle;
        levels.push(c.position.level);
      }
    }
    for (let i = 1; i < levels.length; i++) expect(levels[i]).toBeGreaterThanOrEqual(levels[i - 1]!);
    expect(levels[0]).toBeLessThan(0.7);
    expect(levels[levels.length - 1]).toBeGreaterThan(0.98);
    expect(c.position.ppm).toBeGreaterThan(slow + 60);
    const late = new Set(out.sent.filter((s) => s.when > 22).map((s) => s.sound));
    for (const name of ['buk_dung', 'kk_gaeng', 'zither', 'jing']) expect(late.has(name), name).toBe(true);
  });
});

describe('장면 바꾸기', () => {
  it('장단 머리가 가까우면 머리에서 갈아탄다', () => {
    const { out, c } = start(COMBAT);
    run(out, c, 1.0);
    const p = c.position;
    const end = p.start + 12 * p.pulse;
    expect(end - out.t).toBeLessThanOrEqual(MAX_WAIT);
    c.set({ scene: 'boss', theme: 0, intensity: 0.6 });
    run(out, c, end + 0.5);
    expect(c.position.scene).toBe('boss');
    expect(c.position.cycle).toBe(0);
    expect(c.position.start).toBeCloseTo(end, 6);
    // 갈아타기 전까지는 앞 노래가 제 박을 다 친다
    expect(out.cancels).toEqual([]);
  });

  it('머리가 멀면 다음 큰 박에서 갈아탄다', () => {
    const { out, c } = start({ scene: 'hub' });
    run(out, c, 0.3);
    const p = c.position;
    const spec = { pulses: 12, groups: [3, 3, 3, 3] };
    const end = p.start + spec.pulses * p.pulse;
    expect(end - out.t).toBeGreaterThan(MAX_WAIT);
    c.set(COMBAT);
    run(out, c, end);
    expect(c.position.scene).toBe('combat');
    const beats = beatStarts({ groups: spec.groups } as never).map((b) => p.start + b * p.pulse);
    const began = c.position.start - c.position.cycle * 12 * c.position.pulse;
    const first = beats.find((b) => b >= 0.3 + 0.12)!;
    expect(began).toBeLessThan(end - 0.5);
    expect(Math.abs(began - first)).toBeLessThan(0.02);
  });

  it('날이 밝으면 음악이 꺼지고 울음이 한 번 난다', () => {
    const { out, c } = start(COMBAT);
    run(out, c, 4);
    c.set({ scene: 'dawn' });
    c.set({ scene: 'dawn' });
    c.set({ scene: 'dawn', intensity: 1 });
    expect(out.stings).toEqual(['dawn']);
    expect(out.fades[out.fades.length - 1]).toMatchObject({ to: 0 });
    expect(out.cancels).toHaveLength(1);
    const n = out.sent.length;
    run(out, c, 10);
    expect(out.sent.length).toBe(n);
    expect(c.position.scene).toBe('dawn');
  });

  it('고요는 울음 없이 꺼진다, 다시 청하면 처음부터 켜진다', () => {
    const { out, c } = start(COMBAT);
    run(out, c, 4);
    c.set({ scene: 'silence' });
    expect(out.stings).toEqual([]);
    const n = out.sent.length;
    run(out, c, 6);
    expect(out.sent.length).toBe(n);
    c.set({ scene: 'hub' });
    run(out, c, 9);
    expect(c.position.scene).toBe('hub');
    expect(out.sent.length).toBeGreaterThan(n);
    expect(out.fades[out.fades.length - 1]).toMatchObject({ to: 1 });
  });

  it('밤을 지킨 노래는 네 장단 뒤 굴 노래로 넘어가고, 다시 청하면 다시 한다', () => {
    const { out, c } = start({ scene: 'win' });
    expect(c.position.scene).toBe('win');
    // 세마치 9 자리, 분당 288 → 한 장단 1.875초, 네 장단 7.5초
    run(out, c, 7.0);
    expect(c.position.scene).toBe('win');
    c.set({ scene: 'win' });
    run(out, c, 8.2);
    expect(c.position.scene).toBe('hub');
    expect(c.position.start - c.position.cycle * 12 * c.position.pulse).toBeCloseTo(0.08 + 7.5, 4);
    c.set({ scene: 'win' });
    run(out, c, 16);
    expect(['win', 'hub']).toContain(c.position.scene);
    expect(out.sent.filter((s) => s.when > 9).some((s) => s.sound === 'kk_gaeng')).toBe(true);
  });
});
