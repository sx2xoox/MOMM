import { describe, expect, it } from 'vitest';
import { LORE_BOSS, LORE_KILLS, comma, loreProgress, parseWhen } from '@/ui/logic/codex';

describe('도감의 셈', () => {
  it('뒷이야기는 잡은 수를 따라 한 줄씩 열린다', () => {
    const steps = LORE_KILLS.grunt;
    expect(loreProgress(3, 0, steps).map((l) => l.open)).toEqual([false, false, false]);
    expect(loreProgress(3, steps[0], steps).map((l) => l.open)).toEqual([true, false, false]);
    expect(loreProgress(3, steps[1], steps).map((l) => l.open)).toEqual([true, true, false]);
    expect(loreProgress(3, steps[2], steps).map((l) => l.open)).toEqual([true, true, true]);
  });

  it('닫힌 줄은 얼마나 남았는지 알려 준다', () => {
    const lines = loreProgress(3, 10, [25, 150, 600]);
    expect(lines[0]).toEqual({ open: false, left: 15 });
    expect(lines[1]).toEqual({ open: false, left: 140 });
    expect(loreProgress(1, 999, [25])[0]).toEqual({ open: true, left: 0 });
  });

  it('줄이 문턱보다 많으면 뒤의 줄은 더 많이 잡아야 열린다', () => {
    const lines = loreProgress(5, 0, [1, 3, 10]);
    const needs = lines.map((l) => l.left);
    expect(needs).toEqual([1, 3, 10, 20, 30]);
    for (let i = 1; i < needs.length; i++) expect(needs[i]!).toBeGreaterThan(needs[i - 1]!);
  });

  it('문턱은 뒤로 갈수록 높고, 귀한 닭일수록 낮다', () => {
    for (const steps of [...Object.values(LORE_KILLS), LORE_BOSS]) {
      expect(steps[0]).toBeGreaterThan(0);
      expect(steps[1]).toBeGreaterThan(steps[0]);
      expect(steps[2]).toBeGreaterThan(steps[1]);
    }
    for (let i = 0; i < 3; i++) {
      expect(LORE_KILLS.fodder[i]!).toBeGreaterThan(LORE_KILLS.grunt[i]!);
      expect(LORE_KILLS.grunt[i]!).toBeGreaterThan(LORE_KILLS.heavy[i]!);
      expect(LORE_KILLS.heavy[i]!).toBeGreaterThan(LORE_KILLS.elite[i]!);
    }
  });

  it('이야기 토막이 열리는 때를 읽는다', () => {
    expect(parseWhen('intro')).toEqual({ kind: 'intro' });
    expect(parseWhen('act:2')).toEqual({ kind: 'act', act: 2 });
    expect(parseWhen('dawn:3')).toEqual({ kind: 'dawn', n: 3 });
    expect(parseWhen('win:1')).toEqual({ kind: 'win', n: 1 });
    expect(parseWhen('boss:saebyeokjabi')).toEqual({ kind: 'boss', id: 'saebyeokjabi' });
    expect(parseWhen('char:jokjebi')).toEqual({ kind: 'char', id: 'jokjebi' });
  });

  it('모르는 꼴은 그 밖의 이야기로 묶는다', () => {
    for (const bad of ['', 'act', 'act:0', 'act:x', 'dawn:-1', 'win:1.5', 'boss:', 'whatever:3']) {
      expect(parseWhen(bad), bad).toEqual({ kind: 'other' });
    }
  });

  it('큰 수에는 쉼표를 찍는다', () => {
    expect(comma(0)).toBe('0');
    expect(comma(999)).toBe('999');
    expect(comma(1280)).toBe('1,280');
    expect(comma(18422.4)).toBe('18,422');
    expect(comma(1234567)).toBe('1,234,567');
  });
});
