/**
 * 누르개 보정·끝막이·울림방의 셈, 그리고 구운 소리 창고.
 */
import { describe, expect, it } from 'vitest';
import { Bank, noteKey, soundSeed } from '@/audio/bank';
import { compressorMakeup, roomImpulse, softClip, softClipCurve } from '@/audio/dynamics';
import { CLIP, LIMITER, SFX_COMP } from '@/audio/engine';
import { allSounds, findSound } from '@/audio/registry';
import '@/audio/sounds';

describe('누르개가 스스로 얹는 이득', () => {
  it('브라우저에서 잰 값과 맞는다', () => {
    // 크로미움의 OfflineAudioContext 에 작은 사인(0.001)을 넣어, 자리 잡은 뒤 나온 크기를 잰 배수
    const measured: [number, number, number, number][] = [
      [-15, 10, 4, 1.7135],
      [-5, 3, 14, 1.2954],
      [-6, 3, 18, 1.3929],
      [-24, 30, 12, 1.5241],
      [-10, 0, 20, 1.9275],
      [-30, 40, 2, 1.1138],
    ];
    for (const [threshold, knee, ratio, gain] of measured) {
      expect(compressorMakeup(threshold, knee, ratio), `${threshold}/${knee}/${ratio}`).toBeCloseTo(gain, 3);
    }
  });

  it('엔진이 쓰는 두 누르개의 설정은 위에서 잰 것이다', () => {
    expect([SFX_COMP.threshold, SFX_COMP.knee, SFX_COMP.ratio]).toEqual([-15, 10, 4]);
    expect([LIMITER.threshold, LIMITER.knee, LIMITER.ratio]).toEqual([-6, 3, 18]);
  });

  it('누르지 않는 설정이면 얹지도 않는다', () => {
    expect(compressorMakeup(0, 0, 1)).toBeCloseTo(1, 3);
  });

  it('세게 누를수록 많이 얹는다', () => {
    expect(compressorMakeup(-24, 30, 12)).toBeGreaterThan(compressorMakeup(-12, 30, 12));
    expect(compressorMakeup(-24, 10, 12)).toBeGreaterThan(compressorMakeup(-24, 10, 3));
    expect(compressorMakeup(-24, 30, 12)).toBeGreaterThan(1.5);
  });
});

describe('끝막이', () => {
  it('무릎 아래는 그대로, 위는 천장을 넘지 않는다', () => {
    for (const x of [0, 0.1, -0.4, CLIP.knee]) expect(softClip(x, CLIP.knee, CLIP.ceiling)).toBe(x);
    for (const x of [0.9, 1, 2, 10, 1000]) {
      const y = softClip(x, CLIP.knee, CLIP.ceiling);
      expect(y).toBeGreaterThan(CLIP.knee);
      expect(y).toBeLessThanOrEqual(CLIP.ceiling);
      expect(softClip(-x, CLIP.knee, CLIP.ceiling)).toBeCloseTo(-y, 12);
    }
    expect(CLIP.ceiling).toBeLessThan(0.98);
  });

  it('꺾이는 자리 없이 이어진다', () => {
    let prev = softClip(0, CLIP.knee, CLIP.ceiling);
    for (let x = 0.001; x < 3; x += 0.001) {
      const y = softClip(x, CLIP.knee, CLIP.ceiling);
      expect(y).toBeGreaterThanOrEqual(prev);
      expect(y - prev).toBeLessThanOrEqual(0.001 + 1e-9);
      prev = y;
    }
  });

  it('곡선 표: 가운데가 0, 끝은 천장 가까이, 무릎 아래는 곧은 선', () => {
    const n = 8193;
    const curve = softClipCurve(CLIP.range, CLIP.knee, CLIP.ceiling, n);
    expect(curve).toHaveLength(n);
    expect(curve[(n - 1) / 2]).toBe(0);
    expect(curve[n - 1]).toBeGreaterThan(CLIP.ceiling - 0.01);
    expect(curve[0]).toBeCloseTo(-curve[n - 1]!, 6);
    const at = (x: number): number => curve[Math.round(((x / CLIP.range + 1) / 2) * (n - 1))]!;
    expect(at(0.5)).toBeCloseTo(0.5, 3);
    expect(at(-0.25)).toBeCloseTo(-0.25, 3);
  });
});

describe('울림방', () => {
  it('에너지 합이 1 이고, 앞은 비어 있고, 끝으로 갈수록 잦아든다', () => {
    const sr = 48000;
    const [l, r] = roomImpulse(sr, { time: 1.2, pre: 0.02, damp: 0.6 }, 5);
    const energy = (x: Float32Array, a = 0, b = x.length): number => {
      let e = 0;
      for (let i = a; i < b; i++) e += x[i]! * x[i]!;
      return e;
    };
    expect(l).toHaveLength(Math.round(1.22 * sr));
    expect(energy(l)).toBeCloseTo(1, 4);
    expect(energy(r)).toBeCloseTo(1, 4);
    expect(energy(l, 0, Math.round(0.02 * sr))).toBe(0);
    const early = energy(l, Math.round(0.02 * sr), Math.round(0.32 * sr));
    const late = energy(l, Math.round(0.92 * sr), l.length);
    expect(early).toBeGreaterThan(late * 100);
    // 좌우가 달라야 넓게 들린다
    let same = 0;
    for (let i = 0; i < l.length; i++) same += l[i]! * r[i]!;
    expect(Math.abs(same)).toBeLessThan(0.2);
  });

  it('같은 씨앗이면 같은 방', () => {
    const a = roomImpulse(8000, { time: 0.3, pre: 0, damp: 0.5 }, 3);
    const b = roomImpulse(8000, { time: 0.3, pre: 0, damp: 0.5 }, 3);
    expect(Array.from(a[0])).toEqual(Array.from(b[0]));
  });
});

/** AudioBuffer 를 흉내 낸 것 — 창고는 createBuffer 만 쓴다 */
function fakeContext(): { ctx: BaseAudioContext; made: () => number } {
  let made = 0;
  const ctx = {
    createBuffer(channels: number, length: number, sampleRate: number) {
      made++;
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { length, numberOfChannels: channels, sampleRate, duration: length / sampleRate, getChannelData: (i: number) => data[i]! };
    },
  };
  return { ctx: ctx as unknown as BaseAudioContext, made: () => made };
}

describe('구운 소리 창고', () => {
  it('한 번 구운 소리는 다시 굽지 않는다', () => {
    const { ctx, made } = fakeContext();
    const bank = new Bank(ctx);
    const def = findSound('hit_soft')!;
    const a = bank.sound(def, 0);
    expect(bank.sound(def, 0)).toBe(a);
    expect(made()).toBe(1);
    expect(bank.sound(def, 1)).not.toBe(a);
    expect(made()).toBe(2);
    expect(a.length).toBeGreaterThan(1000);
  });

  it('판마다 씨앗이 다르다', () => {
    expect(soundSeed('hit_soft', 0)).not.toBe(soundSeed('hit_soft', 1));
    expect(soundSeed('hit_soft', 0)).toBe(soundSeed('hit_soft', 0));
    expect(soundSeed('hit_soft', 0)).not.toBe(soundSeed('hit_hard', 0));
  });

  it('가락 음: 같은 음은 한 번만, 모르는 악기는 null', () => {
    const { ctx, made } = fakeContext();
    const bank = new Bank(ctx);
    const a = bank.note('zither', 57, 0.5, 'plain');
    expect(a).not.toBeNull();
    expect(bank.note('zither', 57, 0.5, 'plain')).toBe(a);
    expect(bank.note('zither', 57, 0.5, 'vib')).not.toBe(a);
    expect(made()).toBe(2);
    expect(bank.note('kazoo', 57, 0.5, 'plain')).toBeNull();
    expect(noteKey('zither', 57, 0.5, 'plain')).not.toBe(noteKey('zither', 57, 0.75, 'plain'));
  });

  it('미리 굽기: 화면 소리가 먼저, 곧 쓸 가락 음은 새치기한다', () => {
    const { ctx, made } = fakeContext();
    const bank = new Bank(ctx);
    bank.warmAll();
    const total = allSounds().reduce((n, d) => n + (d.variants ?? 1), 0);
    expect(bank.pending).toBe(total);
    bank.wantNote('flute', 69, 0.5, 'plain');
    bank.wantNote('flute', 69, 0.5, 'plain');
    expect(bank.pending).toBe(total + 1);
    // 예산 0: 하나만 굽고 돌아온다 — 가락 음이 먼저다
    expect(bank.step(0)).toBe(true);
    expect(made()).toBe(1);
    expect(bank.pending).toBe(total);
    const before = made();
    expect(bank.note('flute', 69, 0.5, 'plain')).not.toBeNull();
    expect(made()).toBe(before);
    // 그다음은 화면 소리
    bank.step(0);
    const ui = allSounds().filter((d) => d.name.startsWith('ui_')).map((d) => d.name).sort();
    const got = bank.sound(findSound(ui[0]!)!, 0);
    expect(got).toBeDefined();
    expect(made()).toBe(2);
  });

  it('끝까지 구우면 줄이 빈다', () => {
    const { ctx } = fakeContext();
    const bank = new Bank(ctx);
    bank.warmAll();
    let guard = 0;
    while (bank.step(50) && guard++ < 1000);
    expect(bank.pending).toBe(0);
    expect(bank.baked).toBe(allSounds().reduce((n, d) => n + (d.variants ?? 1), 0));
    // 이미 구운 것은 다시 줄 세우지 않는다
    bank.warmAll();
    expect(bank.pending).toBe(0);
  });
});
