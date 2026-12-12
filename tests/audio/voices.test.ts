/**
 * 목소리 장부와 자리 셈: 같은 소리가 몰릴 때 줄이고, 멀수록 작게, 옆이면 옆에서.
 */
import { describe, expect, it } from 'vitest';
import { MAX_VOICES, VoiceBook, place, volumeToGain } from '@/audio/voices';
import type { VoiceRule } from '@/audio/voices';

const RULE: VoiceRule = { voices: 3, gap: 0.025, prio: 1 };

describe('뭉치기', () => {
  it('간격 안에 또 부르면 새로 내지 않고, 방금 낸 목소리를 조금 키운다', () => {
    const book = new VoiceBook();
    const first = book.admit('hit', RULE, 1, 0.2);
    expect(first).toMatchObject({ ok: true, gain: 1, steal: [] });
    const again = book.admit('hit', RULE, 1.01, 0.2);
    expect(again.ok).toBe(false);
    expect(again.id).toBe(first.id);
    expect(again.gain).toBeGreaterThan(1);
    expect(book.active(1.02)).toBe(1);
  });

  it('한 프레임에 200번 불러도 목소리는 하나, 키우는 폭에는 끝이 있다', () => {
    const book = new VoiceBook();
    let made = 0;
    let top = 0;
    for (let i = 0; i < 200; i++) {
      const a = book.admit('hit', RULE, 5, 0.1);
      if (a.ok) made++;
      top = Math.max(top, a.gain);
    }
    expect(made).toBe(1);
    expect(top).toBeCloseTo(1.5, 6);
  });

  it('다른 소리끼리는 뭉치지 않는다', () => {
    const book = new VoiceBook();
    expect(book.admit('hit', RULE, 1, 0.2).ok).toBe(true);
    expect(book.admit('kill', RULE, 1, 0.2).ok).toBe(true);
    expect(book.active(1.05)).toBe(2);
  });

  it('간격이 지나면 다시 낸다', () => {
    const book = new VoiceBook();
    book.admit('hit', RULE, 1, 0.2);
    expect(book.admit('hit', RULE, 1.03, 0.2).ok).toBe(true);
  });

  it('1초에 600번 불리면 40번쯤만 난다', () => {
    const book = new VoiceBook();
    let made = 0;
    for (let i = 0; i < 600; i++) if (book.admit('hit', RULE, i / 600, 0.08).ok) made++;
    expect(made).toBeGreaterThan(30);
    expect(made).toBeLessThanOrEqual(41);
  });

  it('방금 낸 목소리가 이미 끝났으면 키울 것이 없다', () => {
    const book = new VoiceBook();
    book.admit('tick', { voices: 2, gap: 0.2, prio: 1 }, 1, 0.05);
    const again = book.admit('tick', { voices: 2, gap: 0.2, prio: 1 }, 1.1, 0.05);
    expect(again).toMatchObject({ ok: false, id: -1 });
  });
});

describe('귀가 지치지 않게', () => {
  it('연달아 낼수록 조금씩 작아지고, 쉬면 돌아온다', () => {
    const book = new VoiceBook();
    const gains: number[] = [];
    for (let i = 0; i < 12; i++) gains.push(book.admit('hit', RULE, 1 + i * 0.05, 0.04).gain);
    for (let i = 1; i < gains.length; i++) expect(gains[i]).toBeLessThan(gains[i - 1]!);
    expect(gains[11]).toBeGreaterThan(0.45);
    expect(gains[11]).toBeLessThan(0.8);
    expect(book.admit('hit', RULE, 10, 0.04).gain).toBeCloseTo(1, 3);
  });
});

describe('자리 내주기', () => {
  it('제 몫이 차면 가장 오래된 제 목소리를 내보낸다', () => {
    const book = new VoiceBook();
    const ids = [0, 0.1, 0.2].map((t) => book.admit('boom', RULE, t, 5).id);
    const next = book.admit('boom', RULE, 0.3, 5);
    expect(next.ok).toBe(true);
    expect(next.steal).toEqual([ids[0]]);
    expect(book.active(0.31)).toBe(3);
  });

  it('끝난 목소리는 자리를 차지하지 않는다', () => {
    const book = new VoiceBook();
    for (const t of [0, 0.1, 0.2]) book.admit('boom', RULE, t, 0.05);
    expect(book.admit('boom', RULE, 1, 0.05).steal).toEqual([]);
    expect(book.active(1.01)).toBe(1);
    expect(book.active(2)).toBe(0);
  });

  it('방이 차면 가장 덜 중요한, 가장 오래된 목소리가 나간다', () => {
    const book = new VoiceBook(4);
    const low = book.admit('a', { voices: 9, gap: 0, prio: 0 }, 0, 5).id;
    book.admit('b', { voices: 9, gap: 0, prio: 2 }, 0.1, 5);
    const low2 = book.admit('c', { voices: 9, gap: 0, prio: 0 }, 0.2, 5).id;
    book.admit('d', { voices: 9, gap: 0, prio: 3 }, 0.3, 5);
    expect(book.admit('e', { voices: 9, gap: 0, prio: 1 }, 0.4, 5).steal).toEqual([low]);
    expect(book.admit('f', { voices: 9, gap: 0, prio: 1 }, 0.5, 5).steal).toEqual([low2]);
    expect(book.active(0.6)).toBe(4);
  });

  it('나보다 중요한 것뿐이면 내가 빠진다', () => {
    const book = new VoiceBook(2);
    book.admit('boss', { voices: 1, gap: 0, prio: 3 }, 0, 5);
    book.admit('crow', { voices: 1, gap: 0, prio: 3 }, 0, 5);
    expect(book.admit('hit', RULE, 0.1, 0.1)).toMatchObject({ ok: false, id: -1, gain: 0 });
    // 같은 순서라면 오래된 쪽이 자리를 내준다
    expect(book.admit('win', { voices: 1, gap: 0, prio: 3 }, 0.2, 5).ok).toBe(true);
  });

  it('기본 한도', () => {
    const book = new VoiceBook();
    for (let i = 0; i < MAX_VOICES + 25; i++) book.admit(`s${i}`, RULE, 0, 5);
    expect(book.active(0.1)).toBe(MAX_VOICES);
  });

  it('clear 는 장부를 비운다', () => {
    const book = new VoiceBook();
    book.admit('hit', RULE, 1, 5);
    book.clear();
    expect(book.active(1.1)).toBe(0);
    expect(book.admit('hit', RULE, 1.001, 5)).toMatchObject({ ok: true, gain: 1 });
  });
});

describe('자리', () => {
  it('가까우면 줄지 않고 가운데서 난다', () => {
    expect(place(100, 100, 100, 100, 1)).toEqual({ gain: 1, pan: 0 });
    expect(place(0, 0, 150, 100, 1)!.gain).toBe(1);
  });

  it('멀수록 작아지고, 아주 멀면 내지 않는다', () => {
    const g = (d: number): number => place(0, 0, 0, d, 1)?.gain ?? 0;
    let prev = 1;
    for (let d = 0; d <= 4000; d += 100) {
      expect(g(d)).toBeLessThanOrEqual(prev);
      prev = g(d);
    }
    expect(g(740)).toBeCloseTo(0.5, 6);
    expect(place(0, 0, 0, 5000, 1)).toBeNull();
  });

  it('멀리 가는 소리(carry)는 같은 거리에서 더 크다', () => {
    const near = place(0, 0, 1500, 0, 1)!.gain;
    const far = place(0, 0, 1500, 0, 4)!.gain;
    expect(far).toBeGreaterThan(near * 3);
    expect(place(0, 0, 5000, 0, 6)).not.toBeNull();
  });

  it('오른쪽 것은 오른쪽에서, 왼쪽 것은 왼쪽에서 — 한쪽으로 다 쏠리지는 않는다', () => {
    expect(place(0, 0, 300, 0, 1)!.pan).toBeGreaterThan(0.2);
    expect(place(0, 0, -300, 0, 1)!.pan).toBeCloseTo(-place(0, 0, 300, 0, 1)!.pan, 9);
    expect(place(0, 0, 3000, 0, 6)!.pan).toBeCloseTo(0.8, 9);
    expect(place(0, 0, 0, 300, 1)!.pan).toBe(0);
    // 듣는 이가 움직이면 따라 바뀐다
    expect(place(500, 0, 300, 0, 1)!.pan).toBeLessThan(0);
  });
});

describe('음량 손잡이', () => {
  it('0 은 꺼짐, 1 은 그대로, 사이는 제곱', () => {
    expect(volumeToGain(0)).toBe(0);
    expect(volumeToGain(1)).toBe(1);
    expect(volumeToGain(0.5)).toBeCloseTo(0.25, 9);
    expect(volumeToGain(-3)).toBe(0);
    expect(volumeToGain(7)).toBe(1);
  });
});
