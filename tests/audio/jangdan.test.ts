/**
 * 장단 표. 구음이 제자리에 있는지, 표끼리 어긋나지 않는지 본다.
 */
import { describe, expect, it } from 'vitest';
import { JANGDAN, accents, beatStarts, beatToPulse, jangdanOf, spell } from '@/audio/music/jangdan';

describe('장단 표', () => {
  it('다섯 장단이 MusicState.jangdan 번호 순서로 있다', () => {
    expect(JANGDAN.map((j) => j.name)).toEqual(['굿거리', '자진모리', '휘모리', '엇모리', '세마치']);
    JANGDAN.forEach((j, i) => expect(j.id).toBe(i));
  });

  it('박 자리 수와 큰 박 묶음', () => {
    const shape = JANGDAN.map((j) => [j.pulses, j.groups.join('+')]);
    expect(shape).toEqual([
      [12, '3+3+3+3'],
      [12, '3+3+3+3'],
      [8, '2+2+2+2'],
      [10, '3+2+3+2'],
      [9, '3+3+3'],
    ]);
    for (const j of JANGDAN) expect(j.groups.reduce((a, b) => a + b, 0)).toBe(j.pulses);
  });

  it('기본형의 구음', () => {
    const base = (id: number): string => spell(JANGDAN[id]!.janggu[0]!, JANGDAN[id]!.pulses);
    expect(base(0)).toBe('덩 – 기덕 쿵 더러러러 쿵 – 기덕 쿵 더러러러');
    expect(base(1)).toBe('덩 – – 쿵 – – 쿵 – 덕 쿵 – –');
    expect(base(2)).toBe('덩 – 덕 덕 쿵 덕 쿵 –');
    expect(base(3)).toBe('덩 – 덕 쿵 – 쿵 – 덕 쿵 –');
    expect(base(4)).toBe('덩 – – 덩 – 덕 쿵 덕 –');
  });

  it('모든 가락은 덩으로 시작하고, 자리가 장단 안에 있다', () => {
    for (const j of JANGDAN) {
      for (const pat of [...j.janggu, j.fill]) {
        expect(pat[0], j.name).toMatchObject({ p: 0, s: 'deong' });
        for (const h of pat) {
          expect(h.p, `${j.name} ${h.s}`).toBeGreaterThanOrEqual(0);
          expect(h.p + (h.s === 'roll' ? (h.span ?? 1) : 0), `${j.name} ${h.s}`).toBeLessThanOrEqual(j.pulses);
          if (h.s !== 'roll') expect(h.p).toBeLessThan(j.pulses);
          if (h.v !== undefined) {
            expect(h.v).toBeGreaterThan(0);
            expect(h.v).toBeLessThanOrEqual(1);
          }
        }
        // 자리 순서대로 적혀 있다
        for (let i = 1; i < pat.length; i++) expect(pat[i]!.p).toBeGreaterThanOrEqual(pat[i - 1]!.p);
      }
      expect(j.janggu.length, `${j.name} 변형`).toBeGreaterThanOrEqual(2);
    }
  });

  it('북·꽹과리·징도 장단 안에서 친다', () => {
    for (const j of JANGDAN) {
      expect(j.buk.length).toBeGreaterThan(0);
      expect(j.kkwaeng.length).toBeGreaterThan(0);
      expect(j.jing.length).toBeGreaterThan(0);
      expect(j.jingEvery).toBeGreaterThanOrEqual(1);
      for (const h of [...j.buk, ...j.kkwaeng.flat()]) {
        expect(h.p).toBeGreaterThanOrEqual(0);
        expect(h.p).toBeLessThan(j.pulses);
      }
      for (const p of j.jing) expect(p).toBeLessThan(j.pulses);
      // 북은 장단 머리를 함께 짚는다
      expect(j.buk[0]).toMatchObject({ p: 0, s: 'dung' });
      // 징은 머리에서 운다
      expect(j.jing[0]).toBe(0);
    }
  });

  it('빠르기: 싸움이 거세지면 빨라지고, 휘모리가 가장 빠르다', () => {
    for (const j of JANGDAN) expect(j.ppm[1]).toBeGreaterThan(j.ppm[0]);
    // 큰 박의 빠르기로 견준다(박 자리 수 ÷ 묶음의 평균)
    const beatsPerMin = (id: number, k: 0 | 1): number => {
      const j = JANGDAN[id]!;
      return j.ppm[k] / (j.pulses / j.groups.length);
    };
    for (const id of [0, 1, 3, 4]) expect(beatsPerMin(2, 0)).toBeGreaterThan(beatsPerMin(id, 1));
    expect(beatsPerMin(0, 1)).toBeLessThan(beatsPerMin(1, 0));
  });

  it('무게: 머리가 가장 무겁고, 치지 않는 자리는 0', () => {
    for (const j of JANGDAN) {
      const a = accents(j);
      expect(a).toHaveLength(j.pulses);
      expect(a[0]).toBe(1);
      const struck = new Set(j.janggu[0]!.map((h) => Math.floor(h.p)));
      a.forEach((v, p) => expect(v > 0, `${j.name} ${p}`).toBe(struck.has(p)));
    }
  });

  it('큰 박의 자리', () => {
    expect(beatStarts(JANGDAN[0]!)).toEqual([0, 3, 6, 9]);
    expect(beatStarts(JANGDAN[2]!)).toEqual([0, 2, 4, 6]);
    expect(beatStarts(JANGDAN[3]!)).toEqual([0, 3, 5, 8]);
    expect(beatStarts(JANGDAN[4]!)).toEqual([0, 3, 6]);
    const eon = JANGDAN[3]!;
    expect(beatToPulse(eon, 0)).toBe(0);
    expect(beatToPulse(eon, 1)).toBe(3);
    expect(beatToPulse(eon, 1.5)).toBe(4);
    expect(beatToPulse(eon, 2.5)).toBeCloseTo(6.5, 9);
    expect(beatToPulse(eon, 3)).toBe(8);
    // 장단을 넘어가면 다음 장단으로 이어진다
    expect(beatToPulse(eon, 4)).toBe(10);
    expect(beatToPulse(eon, 5.5)).toBe(14);
  });

  it('모르는 번호는 정해 둔 장단으로', () => {
    expect(jangdanOf(undefined).key).toBe('jajinmori');
    expect(jangdanOf(9).key).toBe('jajinmori');
    expect(jangdanOf(-1, 3).key).toBe('eonmori');
    expect(jangdanOf(4).key).toBe('semachi');
  });
});
