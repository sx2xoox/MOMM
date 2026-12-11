/**
 * 덧판 등록소: 순서대로 쌓이고, 같은 이름은 갈아 끼우고, 바뀌면 알린다.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { defineOverlay, onOverlaysChange, ORDER, overlays, removeOverlay } from '@/ui/screens/run/overlay';

const Empty = () => null;
const made: string[] = [];

function def(id: string, order: number, when = () => true) {
  made.push(id);
  return defineOverlay({ id, order, when, Component: Empty });
}

afterEach(() => {
  for (const id of made.splice(0)) removeOverlay(id);
});

describe('덧판 등록소', () => {
  it('order 가 작은 것부터(아래부터) 쌓는다', () => {
    def('t-pause', ORDER.pause);
    def('t-map', ORDER.map);
    def('t-table', ORDER.table);
    const ids = overlays()
      .map((o) => o.id)
      .filter((id) => id.startsWith('t-'));
    expect(ids).toEqual(['t-map', 't-table', 't-pause']);
  });

  it('같은 id 는 갈아 끼운다', () => {
    def('t-a', ORDER.table);
    def('t-a', ORDER.story);
    const mine = overlays().filter((o) => o.id === 't-a');
    expect(mine).toHaveLength(1);
    expect(mine[0]!.order).toBe(ORDER.story);
  });

  it('바뀌면 알리고, 지우면 빠진다', () => {
    let n = 0;
    const off = onOverlaysChange(() => void n++);
    def('t-b', ORDER.guide);
    removeOverlay('t-b');
    removeOverlay('t-b');
    off();
    def('t-c', ORDER.guide);
    expect(n).toBe(2);
    expect(overlays().some((o) => o.id === 't-b')).toBe(false);
  });

  it('이름 없는 덧판, 수가 아닌 순서는 받지 않는다', () => {
    expect(() => defineOverlay({ id: '', order: 1, when: () => true, Component: Empty })).toThrow();
    expect(() => defineOverlay({ id: 't-x', order: Number.NaN, when: () => true, Component: Empty })).toThrow();
  });

  it('순서 표: 결과 위에 이야기, 그 위에 멈춤 창', () => {
    expect(ORDER.map).toBeLessThan(ORDER.table);
    expect(ORDER.table).toBeLessThan(ORDER.bossIntro);
    expect(ORDER.results).toBeLessThan(ORDER.story);
    expect(ORDER.story).toBeLessThan(ORDER.pause);
  });
});
