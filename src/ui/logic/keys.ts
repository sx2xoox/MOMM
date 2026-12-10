/**
 * 키 이름과 키 배정.
 * 배정은 KeyboardEvent.code('KeyW', 'Space') 또는 'Mouse0' 꼴이다(src/meta/types.ts 의 Settings.keys).
 */
import type { GameAction, Settings } from '@/meta/types';

export const ACTIONS: readonly GameAction[] = ['up', 'down', 'left', 'right', 'fire', 'dash', 'skill', 'interact', 'pause', 'detail'];

/** 한 동작에 걸 수 있는 키 수 */
export const MAX_KEYS_PER_ACTION = 3;

export type KeyGlyph = { kind: 'text'; text: string } | { kind: 'arrow'; dir: 'up' | 'down' | 'left' | 'right' } | { kind: 'named'; name: string; arg?: string };

/**
 * 키 코드 → 키 위에 적을 것.
 *  text  그대로 적는다(W, 7, F5) · arrow 화살표를 그린다 · named 사전(key.*)에서 이름을 찾는다
 */
export function keyGlyph(code: string): KeyGlyph {
  let m: RegExpExecArray | null;
  if ((m = /^Key([A-Z])$/.exec(code))) return { kind: 'text', text: m[1]! };
  if ((m = /^Digit(\d)$/.exec(code))) return { kind: 'text', text: m[1]! };
  if ((m = /^F(\d{1,2})$/.exec(code))) return { kind: 'text', text: code };
  if ((m = /^Arrow(Up|Down|Left|Right)$/.exec(code))) return { kind: 'arrow', dir: m[1]!.toLowerCase() as 'up' };
  if ((m = /^Numpad(\d)$/.exec(code))) return { kind: 'named', name: 'numpad', arg: m[1]! };
  const sym: Record<string, string> = {
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backslash: '\\',
    Backquote: '`',
  };
  if (sym[code]) return { kind: 'text', text: sym[code]! };
  const named = ['Space', 'Enter', 'Escape', 'Tab', 'Backspace', 'ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'Mouse0', 'Mouse1', 'Mouse2', 'Mouse3', 'Mouse4'];
  if (named.includes(code)) return { kind: 'named', name: code };
  return { kind: 'text', text: code };
}

type Keys = Settings['keys'];

/**
 * action 에 code 를 건다. 같은 키가 다른 동작에 걸려 있으면 거기서는 뗀다(한 키는 한 동작).
 * replaceIndex 를 주면 그 자리의 키를 바꾸고, 없으면 뒤에 더한다(가득 찼으면 맨 뒤를 바꾼다).
 * 다른 동작의 마지막 키를 빼앗게 되면 아무것도 바꾸지 않고 null 을 돌려준다.
 */
export function bindKey(keys: Keys, action: GameAction, code: string, replaceIndex?: number): Keys | null {
  const next = Object.fromEntries(ACTIONS.map((a) => [a, [...(keys[a] ?? [])]])) as Keys;
  for (const a of ACTIONS) {
    if (a === action) continue;
    const i = next[a].indexOf(code);
    if (i < 0) continue;
    if (next[a].length <= 1) return null;
    next[a].splice(i, 1);
  }
  const before = next[action];
  if (replaceIndex != null && replaceIndex >= 0 && replaceIndex < before.length) {
    // 그 자리의 키를 바꾼다. 같은 키가 이 동작의 다른 자리에 있었다면 그쪽을 지운다
    next[action] = before.map((k, i) => (i === replaceIndex ? code : k)).filter((k, i) => k !== code || i === replaceIndex);
    return next;
  }
  const mine = before.filter((k) => k !== code);
  if (mine.length >= MAX_KEYS_PER_ACTION) mine[mine.length - 1] = code;
  else mine.push(code);
  next[action] = mine;
  return next;
}

/** action 에서 index 번째 키를 뗀다. 마지막 하나는 남긴다(null). */
export function unbindKey(keys: Keys, action: GameAction, index: number): Keys | null {
  const mine = keys[action] ?? [];
  if (mine.length <= 1 || index < 0 || index >= mine.length) return null;
  return { ...keys, [action]: mine.filter((_, i) => i !== index) };
}

/** 마우스 누름을 키 코드 꼴로 */
export const mouseCode = (button: number): string => `Mouse${button}`;
