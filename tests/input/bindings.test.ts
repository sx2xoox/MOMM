import { describe, expect, it } from 'vitest';
import { actionsOf, diffMouseMask, isAction, isBound, isHeld, isPageKey, isShortcut, mouseCode } from '@/input/bindings';
import type { Keys } from '@/input/bindings';
import { defaultKeys } from '@/meta/defaults';

const keys = defaultKeys();

describe('키 배정 읽기', () => {
  it('기본 배정: 키 하나가 어느 동작인지', () => {
    expect(isAction(keys, 'up', 'KeyW')).toBe(true);
    expect(isAction(keys, 'up', 'ArrowUp')).toBe(true);
    expect(isAction(keys, 'up', 'KeyS')).toBe(false);
    expect(isAction(keys, 'fire', 'Mouse0')).toBe(true);
    expect(isAction(keys, 'dash', 'Mouse2')).toBe(true);
    expect(isAction(keys, 'detail', 'Tab')).toBe(true);
    expect(actionsOf(keys, 'Space')).toEqual(['dash']);
    expect(actionsOf(keys, 'KeyZ')).toEqual([]);
  });

  it('걸려 있는 키인가', () => {
    expect(isBound(keys, 'KeyQ')).toBe(true);
    expect(isBound(keys, 'Escape')).toBe(true);
    expect(isBound(keys, 'F5')).toBe(false);
    expect(isBound(keys, 'KeyR')).toBe(false);
  });

  it('한 키가 두 동작에 걸려 있으면 둘 다 따른다', () => {
    const both: Keys = { ...keys, skill: ['KeyE'], interact: ['KeyE', 'KeyF'] };
    expect(actionsOf(both, 'KeyE')).toEqual(['skill', 'interact']);
  });

  it('눌려 있는 키로 동작을 본다: 배정된 키 가운데 하나만 눌려도 된다', () => {
    expect(isHeld(keys, 'left', new Set(['ArrowLeft']))).toBe(true);
    expect(isHeld(keys, 'left', new Set(['KeyA', 'KeyD']))).toBe(true);
    expect(isHeld(keys, 'left', new Set(['KeyD']))).toBe(false);
    expect(isHeld(keys, 'left', new Set())).toBe(false);
    expect(isHeld(keys, 'fire', new Set(['Mouse0']))).toBe(true);
  });

  it('배정을 바꾸면 바로 따라간다', () => {
    const mine: Keys = { ...keys, dash: ['KeyK'], fire: ['Mouse2'] };
    expect(isAction(mine, 'dash', 'Space')).toBe(false);
    expect(isAction(mine, 'dash', 'KeyK')).toBe(true);
    expect(isAction(mine, 'fire', 'Mouse0')).toBe(false);
    expect(isBound(mine, 'Mouse0')).toBe(false);
    expect(isHeld(mine, 'fire', new Set(['Mouse2']))).toBe(true);
  });

  it('동작이 빠진 저장도 견딘다', () => {
    const broken = { up: ['KeyW'] } as unknown as Keys;
    expect(isAction(broken, 'dash', 'Space')).toBe(false);
    expect(isBound(broken, 'KeyW')).toBe(true);
    expect(isBound(broken, 'Space')).toBe(false);
    expect(isHeld(broken, 'fire', new Set(['Mouse0']))).toBe(false);
    expect(actionsOf(broken, 'KeyW')).toEqual(['up']);
  });
});

describe('마우스 단추', () => {
  it('button 번호가 그대로 이름이 된다', () => {
    expect(mouseCode(0)).toBe('Mouse0');
    expect(mouseCode(2)).toBe('Mouse2');
  });

  it('buttons 비트를 단추 이름으로: 비트 1 은 오른쪽(2), 비트 2 는 가운데(1)', () => {
    const down: string[] = [];
    const up: string[] = [];
    const run = (a: number, b: number): void => diffMouseMask(a, b, (c) => down.push(c), (c) => up.push(c));

    run(0, 1);
    expect(down).toEqual(['Mouse0']);
    run(1, 3);
    expect(down).toEqual(['Mouse0', 'Mouse2']);
    run(3, 2);
    expect(up).toEqual(['Mouse0']);
    run(2, 4);
    expect(down).toEqual(['Mouse0', 'Mouse2', 'Mouse1']);
    expect(up).toEqual(['Mouse0', 'Mouse2']);
    run(4, 4 | 8 | 16);
    expect(down.slice(-2)).toEqual(['Mouse3', 'Mouse4']);
  });

  it('바뀐 것이 없으면 부르지 않는다', () => {
    let calls = 0;
    diffMouseMask(5, 5, () => calls++, () => calls++);
    expect(calls).toBe(0);
  });
});

describe('화면이 스스로 받는 키와 단축키', () => {
  it('화살표·Enter·Space·Esc·Tab 은 화면의 것', () => {
    for (const c of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'NumpadEnter', 'Space', 'Escape', 'Tab']) expect(isPageKey(c)).toBe(true);
    for (const c of ['KeyW', 'KeyP', 'KeyF', 'ShiftLeft']) expect(isPageKey(c)).toBe(false);
  });

  it('Ctrl·Cmd 를 낀 누름은 브라우저 단축키로 본다', () => {
    expect(isShortcut(keys, true, false)).toBe(true);
    expect(isShortcut(keys, false, true)).toBe(true);
    expect(isShortcut(keys, false, false)).toBe(false);
  });

  it('Ctrl 을 동작에 걸어 둔 사람은 Ctrl 을 누른 채로도 조작이다', () => {
    const mine: Keys = { ...keys, dash: ['ControlLeft'] };
    expect(isShortcut(mine, true, false)).toBe(false);
    expect(isShortcut(mine, false, true)).toBe(true);
  });
});
