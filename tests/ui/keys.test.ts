import { describe, expect, it } from 'vitest';
import { GAME_ACTIONS, defaultKeys } from '@/meta';
import type { Settings } from '@/meta';
import { ko } from '@/i18n/ko';
import { MAX_KEYS_PER_ACTION, bindKey, keyGlyph, mouseCode, unbindKey } from '@/ui/logic/keys';

type Keys = Settings['keys'];

describe('keyGlyph: 키 위에 적을 것', () => {
  it('글자·숫자·기능 키는 그대로 적는다', () => {
    expect(keyGlyph('KeyW')).toEqual({ kind: 'text', text: 'W' });
    expect(keyGlyph('Digit7')).toEqual({ kind: 'text', text: '7' });
    expect(keyGlyph('F5')).toEqual({ kind: 'text', text: 'F5' });
    expect(keyGlyph('F12')).toEqual({ kind: 'text', text: 'F12' });
    expect(keyGlyph('Slash')).toEqual({ kind: 'text', text: '/' });
    expect(keyGlyph('Backquote')).toEqual({ kind: 'text', text: '`' });
  });

  it('화살표는 그린다', () => {
    expect(keyGlyph('ArrowUp')).toEqual({ kind: 'arrow', dir: 'up' });
    expect(keyGlyph('ArrowLeft')).toEqual({ kind: 'arrow', dir: 'left' });
  });

  it('이름 있는 키는 사전에서 찾는다', () => {
    expect(keyGlyph('Space')).toEqual({ kind: 'named', name: 'Space' });
    expect(keyGlyph('Mouse2')).toEqual({ kind: 'named', name: 'Mouse2' });
    expect(keyGlyph('Numpad4')).toEqual({ kind: 'named', name: 'numpad', arg: '4' });
    expect(mouseCode(0)).toBe('Mouse0');
  });

  it('모르는 키는 코드를 그대로 보여 준다', () => {
    expect(keyGlyph('IntlBackslash')).toEqual({ kind: 'text', text: 'IntlBackslash' });
  });

  it('이름 있는 키와 처음 배정의 키는 전부 사전에 이름이 있다', () => {
    const names = ko.key as Record<string, string>;
    const codes = ['Space', 'Enter', 'Escape', 'Tab', 'Backspace', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight'];
    for (let b = 0; b <= 4; b++) codes.push(mouseCode(b));
    for (const list of Object.values(defaultKeys())) codes.push(...list);
    for (const code of codes) {
      const g = keyGlyph(code);
      if (g.kind === 'named') expect(names[g.name], code).toBeTruthy();
      if (g.kind === 'arrow') expect((ko.action as Record<string, string>)[g.dir], code).toBeTruthy();
    }
    expect(names.numpad).toContain('{k}');
  });
});

describe('bindKey / unbindKey: 키 배정', () => {
  const base = (): Keys => defaultKeys();
  const snapshot = (k: Keys): string => JSON.stringify(k);

  it('처음 배정은 동작마다 키가 있고, 한 키는 한 동작에만 걸려 있다', () => {
    const keys = base();
    const seen = new Map<string, string>();
    for (const a of GAME_ACTIONS) {
      expect(keys[a].length, a).toBeGreaterThanOrEqual(1);
      expect(keys[a].length, a).toBeLessThanOrEqual(MAX_KEYS_PER_ACTION);
      for (const code of keys[a]) {
        expect(seen.get(code), `${code}: ${seen.get(code)} / ${a}`).toBeUndefined();
        seen.set(code, a);
      }
    }
  });

  it('빈 자리가 있으면 뒤에 더한다', () => {
    const keys = base();
    const before = snapshot(keys);
    const free = GAME_ACTIONS.find((a) => keys[a].length < MAX_KEYS_PER_ACTION)!;
    const next = bindKey(keys, free, 'KeyZ')!;
    expect(next[free]).toEqual([...keys[free], 'KeyZ']);
    // 받은 것을 고치지 않는다
    expect(snapshot(keys)).toBe(before);
  });

  it('가득 찬 동작은 맨 뒤 키를 바꾼다', () => {
    let keys = base();
    const a = GAME_ACTIONS[0]!;
    for (const code of ['KeyZ', 'KeyX', 'KeyC', 'KeyV']) keys = bindKey(keys, a, code)!;
    expect(keys[a].length).toBe(MAX_KEYS_PER_ACTION);
    expect(keys[a][MAX_KEYS_PER_ACTION - 1]).toBe('KeyV');
  });

  it('이미 걸려 있는 키를 다시 걸어도 겹치지 않는다', () => {
    const keys = base();
    const a = GAME_ACTIONS[0]!;
    const own = keys[a][0]!;
    const next = bindKey(keys, a, own)!;
    expect(next[a].filter((k) => k === own).length).toBe(1);
  });

  it('다른 동작에 걸린 키를 가져오면 그쪽에서는 떨어진다', () => {
    let keys = base();
    const [a, b] = [GAME_ACTIONS[0]!, GAME_ACTIONS[1]!];
    keys = bindKey(keys, b, 'KeyZ')!;
    const next = bindKey(keys, a, 'KeyZ')!;
    expect(next[a]).toContain('KeyZ');
    expect(next[b]).not.toContain('KeyZ');
  });

  it('다른 동작의 마지막 키는 빼앗지 않는다', () => {
    const keys = base();
    const [a, b] = [GAME_ACTIONS[0]!, GAME_ACTIONS[1]!];
    const only: Keys = { ...keys, [b]: ['KeyZ'] };
    expect(bindKey(only, a, 'KeyZ')).toBeNull();
  });

  it('자리를 짚으면 그 자리의 키를 바꾼다', () => {
    const keys: Keys = { ...base(), [GAME_ACTIONS[0]!]: ['KeyQ', 'KeyW'] };
    const a = GAME_ACTIONS[0]!;
    expect(bindKey(keys, a, 'KeyZ', 0)![a]).toEqual(['KeyZ', 'KeyW']);
    // 같은 키가 다른 자리에 있었다면 한 번만 남는다
    expect(bindKey(keys, a, 'KeyW', 0)![a]).toEqual(['KeyW']);
  });

  it('떼기: 마지막 하나는 남긴다', () => {
    const a = GAME_ACTIONS[0]!;
    const keys: Keys = { ...base(), [a]: ['KeyQ', 'KeyW'] };
    expect(unbindKey(keys, a, 0)![a]).toEqual(['KeyW']);
    expect(unbindKey(keys, a, 5)).toBeNull();
    expect(unbindKey(keys, a, -1)).toBeNull();
    expect(unbindKey({ ...keys, [a]: ['KeyQ'] }, a, 0)).toBeNull();
  });

  it('어떻게 바꿔도 키가 없는 동작은 생기지 않는다', () => {
    let keys = base();
    const codes = ['KeyZ', 'Space', 'Mouse0', 'KeyW', 'Tab', 'Escape', 'KeyQ', 'ArrowUp', 'KeyF'];
    let n = 0;
    for (let round = 0; round < 6; round++) {
      for (const a of GAME_ACTIONS) {
        const next = bindKey(keys, a, codes[n++ % codes.length]!);
        if (next) keys = next;
        for (const b of GAME_ACTIONS) expect(keys[b].length, b).toBeGreaterThanOrEqual(1);
      }
    }
  });
});
