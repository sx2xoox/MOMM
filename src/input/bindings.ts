/**
 * 키 배정 읽기. 배정은 설정(Settings.keys)에 있다: 동작 → KeyboardEvent.code 또는 'Mouse0' 꼴.
 * 한 동작에 키가 여럿일 수 있고, 한 키가 여러 동작에 걸려 있어도 그대로 따른다.
 */
import type { GameAction, Settings } from '@/meta/types';

export type Keys = Settings['keys'];

const ACTIONS: readonly GameAction[] = ['up', 'down', 'left', 'right', 'fire', 'dash', 'skill', 'interact', 'pause', 'detail'];

/** MouseEvent.button → 배정에 쓰는 이름 */
export const mouseCode = (button: number): string => `Mouse${button}`;

/**
 * PointerEvent.buttons 의 비트 순서는 button 번호와 다르다:
 * 비트 0 = 왼쪽(0), 비트 1 = 오른쪽(2), 비트 2 = 가운데(1), 비트 3 = 뒤로(3), 비트 4 = 앞으로(4)
 */
const MASK_BUTTONS: readonly number[] = [0, 2, 1, 3, 4];

/** buttons 비트가 before 에서 after 로 바뀔 때 눌린 것과 떼어진 것 */
export function diffMouseMask(before: number, after: number, onDown: (code: string) => void, onUp: (code: string) => void): void {
  const changed = before ^ after;
  if (!changed) return;
  for (let bit = 0; bit < MASK_BUTTONS.length; bit++) {
    const flag = 1 << bit;
    if (!(changed & flag)) continue;
    const code = mouseCode(MASK_BUTTONS[bit]!);
    if (after & flag) onDown(code);
    else onUp(code);
  }
}

/** code 가 action 에 걸려 있는가 */
export function isAction(keys: Keys, action: GameAction, code: string): boolean {
  const list = keys[action];
  if (!list) return false;
  for (let i = 0; i < list.length; i++) if (list[i] === code) return true;
  return false;
}

/** code 가 어떤 동작에든 걸려 있는가 */
export function isBound(keys: Keys, code: string): boolean {
  for (let i = 0; i < ACTIONS.length; i++) if (isAction(keys, ACTIONS[i]!, code)) return true;
  return false;
}

/** code 에 걸린 동작 전부 */
export function actionsOf(keys: Keys, code: string): GameAction[] {
  return ACTIONS.filter((a) => isAction(keys, a, code));
}

/** action 에 걸린 키 가운데 하나라도 눌려 있는가 */
export function isHeld(keys: Keys, action: GameAction, held: ReadonlySet<string>): boolean {
  const list = keys[action];
  if (!list || held.size === 0) return false;
  for (let i = 0; i < list.length; i++) if (held.has(list[i]!)) return true;
  return false;
}

/** 메뉴에서 화면이 스스로 받는 키. 입력 관리자는 이 키로 메뉴 신호를 내지 않는다(두 번 움직이지 않게) */
const PAGE_KEYS: ReadonlySet<string> = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'NumpadEnter', 'Space', 'Escape', 'Tab']);

export const isPageKey = (code: string): boolean => PAGE_KEYS.has(code);

const CTRL_CODES = ['ControlLeft', 'ControlRight'] as const;
const META_CODES = ['MetaLeft', 'MetaRight', 'OSLeft', 'OSRight'] as const;

/**
 * 브라우저 단축키로 보이는 누름인가 (Ctrl+R, Cmd+L 같은).
 * Ctrl 이나 Cmd 자체를 동작에 걸어 둔 사람은 그 키를 누른 채 다른 키를 눌러도 조작으로 친다.
 */
export function isShortcut(keys: Keys, ctrl: boolean, meta: boolean): boolean {
  if (ctrl && !CTRL_CODES.some((c) => isBound(keys, c))) return true;
  if (meta && !META_CODES.some((c) => isBound(keys, c))) return true;
  return false;
}
