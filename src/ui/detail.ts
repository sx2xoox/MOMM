/**
 * "더 보기" — 누르고 있는 동안만 자세한 줄이 보인다 (DESIGN 5장의 2단).
 * 키보드는 설정의 detail 키(기본 Tab), 패드는 입력 관리자의 신호(provideDetailSignal), 터치는 길게 누르기.
 */
import { computed, signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import { meta } from './meta';

const keyHeld = signal(false);
const touchHeld = signal(false);
const external = signal<ReadonlySignal<boolean> | null>(null);

/** 지금 "더 보기"가 눌려 있는가 */
export const detailHeld = computed(() => keyHeld.value || touchHeld.value || !!external.value?.value);

/** 입력 관리자의 detailHeld(패드 Y 등)를 잇는다 */
export function provideDetailSignal(sig: ReadonlySignal<boolean> | null): void {
  external.value = sig;
}

export function setTouchDetail(on: boolean): void {
  touchHeld.value = on;
}

/** 지금 배정된 "더 보기" 키 (풍선의 키 표시에 쓴다) */
export const detailKey = computed(() => meta.save.value.settings.keys.detail[0] ?? 'Tab');

const isDetailKey = (code: string): boolean => meta.save.value.settings.keys.detail.includes(code);

/** 화면 뿌리에서 한 번 부른다. 돌려받은 함수를 부르면 뗀다. */
export function installDetailKey(): () => void {
  const down = (ev: KeyboardEvent): void => {
    if (!isDetailKey(ev.code)) return;
    // 글을 치는 칸 안에서는 글자 키를 가로채지 않는다 (Tab 은 예외: 초점은 화살표로 옮긴다)
    const el = ev.target;
    const typing = el instanceof HTMLInputElement ? el.type === 'text' : el instanceof HTMLTextAreaElement;
    if (typing && ev.code !== 'Tab') return;
    ev.preventDefault();
    keyHeld.value = true;
  };
  const up = (ev: KeyboardEvent): void => {
    if (isDetailKey(ev.code)) keyHeld.value = false;
  };
  const release = (): void => {
    keyHeld.value = false;
    touchHeld.value = false;
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', release);
  document.addEventListener('visibilitychange', release);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', release);
    document.removeEventListener('visibilitychange', release);
  };
}
