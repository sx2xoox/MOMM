/**
 * 화면 소리. 화면은 소리꾼을 모른다 — 이름만 부르고, 게임 쪽이 실제 소리에 잇는다(provideSound).
 *  tap 누름 · stamp 도장 · page 장 넘김 · toggle 켜고 끔 · deny 안 됨 · focus 초점 옮김
 */
export type UiSound = 'tap' | 'stamp' | 'page' | 'toggle' | 'deny' | 'focus';

let player: ((name: UiSound) => void) | null = null;

/** 게임 쪽이 부른다: 화면 소리 이름을 실제 소리로 잇는다 */
export function provideSound(fn: ((name: UiSound) => void) | null): void {
  player = fn;
}

export function uiSound(name: UiSound): void {
  player?.(name);
}
