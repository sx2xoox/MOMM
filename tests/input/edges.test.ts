import { describe, expect, it } from 'vitest';
import { Latch, MENU_REPEAT_DELAY_MS, MENU_REPEAT_EVERY_MS, MenuRepeat, Press } from '@/input/edges';

describe('걸쇠', () => {
  it('한 번 걸리면 한 번만 나간다', () => {
    const l = new Latch();
    expect(l.take()).toBe(false);
    l.set();
    expect(l.take()).toBe(true);
    expect(l.take()).toBe(false);
  });

  it('틱 사이에 여러 번 눌러도 한 번이다', () => {
    const l = new Latch();
    l.set();
    l.set();
    l.set();
    expect(l.take()).toBe(true);
    expect(l.take()).toBe(false);
  });

  it('치우면 나가지 않는다', () => {
    const l = new Latch();
    l.set();
    l.clear();
    expect(l.take()).toBe(false);
  });
});

describe('막 눌렀다', () => {
  it('누른 순간에만 true', () => {
    const p = new Press();
    expect(p.update(false)).toBe(false);
    expect(p.update(true)).toBe(true);
    expect(p.update(true)).toBe(false);
    expect(p.update(true)).toBe(false);
    expect(p.held).toBe(true);
    expect(p.update(false)).toBe(false);
    expect(p.held).toBe(false);
    expect(p.update(true)).toBe(true);
  });

  it('reset 뒤에는 누르고 있던 것도 새 누름이다', () => {
    const p = new Press();
    p.update(true);
    p.reset();
    expect(p.update(true)).toBe(true);
  });
});

describe('메뉴 방향 되풀이', () => {
  it('처음 한 번, 쉬었다가, 일정하게', () => {
    const r = new MenuRepeat();
    const out: Array<[number, string]> = [];
    for (let t = 0; t <= 1000; t += 10) {
      const d = r.update('down', t);
      if (d) out.push([t, d]);
    }
    expect(out[0]).toEqual([0, 'down']);
    expect(out[1]![0]).toBe(MENU_REPEAT_DELAY_MS);
    expect(out[2]![0] - out[1]![0]).toBe(MENU_REPEAT_EVERY_MS);
    expect(out[3]![0] - out[2]![0]).toBe(MENU_REPEAT_EVERY_MS);
    expect(out.every(([, d]) => d === 'down')).toBe(true);
  });

  it('놓으면 멈추고, 다시 누르면 바로 나간다', () => {
    const r = new MenuRepeat();
    expect(r.update('left', 0)).toBe('left');
    expect(r.update('left', 100)).toBeNull();
    expect(r.update(null, 110)).toBeNull();
    expect(r.update('left', 120)).toBe('left');
  });

  it('방향을 바꾸면 바로 나가고 쉬는 시간도 다시 센다', () => {
    const r = new MenuRepeat();
    r.update('left', 0);
    expect(r.update('up', 50)).toBe('up');
    expect(r.update('up', 50 + MENU_REPEAT_DELAY_MS - 1)).toBeNull();
    expect(r.update('up', 50 + MENU_REPEAT_DELAY_MS)).toBe('up');
  });

  it('프레임이 밀려도 한꺼번에 쏟아지지 않는다', () => {
    const r = new MenuRepeat();
    r.update('right', 0);
    // 2초 동안 한 번도 못 불렸다가 돌아왔다
    expect(r.update('right', 2000)).toBe('right');
    expect(r.update('right', 2001)).toBeNull();
    expect(r.update('right', 2000 + MENU_REPEAT_EVERY_MS)).toBe('right');
  });
});
