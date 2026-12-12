/**
 * 화면 소리. 화면은 소리꾼을 모른다 — 이름만 부르고, 문(src/main.ts)이 실제 소리에 잇는다(wireUi → provideSound).
 *  focus 초점 옮김 · tap 누름 · back 물림 · stamp 도장 · page 장 넘김 · toggle 켜고 끔 · deny 안 됨
 */
export type UiSound = 'focus' | 'tap' | 'back' | 'stamp' | 'page' | 'toggle' | 'deny';

/** 화면 소리 → 소리꾼이 아는 이름 (src/audio/sounds/ui.ts 의 목탁·죽비·도장·종이) */
export const UI_SOUND: Readonly<Record<UiSound, string>> = {
  focus: 'ui_move',
  tap: 'ui_ok',
  back: 'ui_back',
  stamp: 'ui_stamp',
  page: 'ui_page',
  toggle: 'ui_toggle',
  deny: 'ui_deny',
};

let player: ((name: UiSound) => void) | null = null;

/** 화면 소리 이름을 실제 소리로 잇는다. null 이면 끊는다 */
export function provideSound(fn: ((name: UiSound) => void) | null): void {
  player = fn;
}

export function uiSound(name: UiSound): void {
  player?.(name);
}
