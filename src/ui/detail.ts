/**
 * "더 보기" — 누르고 있는 동안만 자세한 줄이 보인다 (DESIGN 5장의 2단).
 * 키보드는 설정의 detail 키(기본 Tab), 패드는 입력 관리자의 신호(provideDetailSignal), 터치는 길게 누르기.
 *
 * Tab 은 두 가지 일을 한다: 누르고 있으면 "더 보기", 짧게 눌렀다 떼면 다음 자리로 초점을 옮긴다(Shift 는 앞으로).
 * 그래서 키와 패드의 "더 보기"는 TAP_MS 동안 눌려 있어야 켜진다(짧은 Tab 에 2단이 번쩍이지 않게).
 */
import { computed, effect, signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import type { InputDevice } from '@/input/types';
import { meta } from './meta';
import { stepFocus } from './nav';

/** 이보다 짧게 눌렀다 떼면 "더 보기"가 아니라 초점 옮기기다(ms) */
export const TAP_MS = 180;

const keyHeld = signal(false);
const touchHeld = signal(false);
const external = signal<ReadonlySignal<boolean> | null>(null);

/** 키나 패드로 누르고 있다 (아직 TAP_MS 가 지나지 않았을 수도 있다) */
const pressed = computed(() => keyHeld.value || !!external.value?.value);
/** TAP_MS 넘게 눌려 있다 */
const pressedLong = signal(false);
let longTimer: ReturnType<typeof setTimeout> | null = null;
effect(() => {
  const on = pressed.value;
  if (longTimer !== null) clearTimeout(longTimer);
  longTimer = null;
  if (!on) pressedLong.value = false;
  else if (typeof window === 'undefined') pressedLong.value = true;
  else longTimer = setTimeout(() => (pressedLong.value = true), TAP_MS);
});

/** 지금 "더 보기"가 켜져 있는가. 터치의 길게 누르기는 이미 기다린 뒤라 바로 켠다 */
export const detailHeld = computed(() => touchHeld.value || pressedLong.value);

/** 입력 관리자의 detailHeld(패드 Y 등)를 잇는다 */
export function provideDetailSignal(sig: ReadonlySignal<boolean> | null): void {
  external.value = sig;
}

export function setTouchDetail(on: boolean): void {
  touchHeld.value = on;
}

/** 마지막으로 쓴 장치와 패드의 "더 보기" 단추 이름. 입력 관리자가 없으면 키보드로 본다 */
const device = signal<ReadonlySignal<InputDevice> | null>(null);
let padKey = 'Y';

/** 입력 관리자의 device 신호를 잇는다. 풍선의 키 표시가 패드를 쥐면 패드 단추로 바뀐다 */
export function provideInputDevice(sig: ReadonlySignal<InputDevice> | null, padDetailLabel = 'Y'): void {
  padKey = padDetailLabel;
  device.value = sig;
}

/** 마지막으로 쓴 장치 (키보드·패드·터치). 입력 관리자가 없으면 키보드 */
export const inputDevice = computed((): InputDevice => device.value?.value ?? 'keyboard');

/**
 * 풍선에 적을 "더 보기" 키. 키보드는 배정된 키, 패드는 그 단추 이름.
 * 터치는 길게 눌러야 풍선이 뜨고 그때 이미 다 보이므로 적지 않는다(null).
 */
export const detailKey = computed((): string | null => {
  const d = device.value?.value ?? 'keyboard';
  if (d === 'touch') return null;
  if (d === 'gamepad') return padKey;
  return meta.save.value.settings.keys.detail[0] ?? 'Tab';
});

const isDetailKey = (code: string): boolean => meta.save.value.settings.keys.detail.includes(code);

/** 화면 뿌리에서 한 번 부른다. 돌려받은 함수를 부르면 뗀다. */
export function installDetailKey(): () => void {
  /** Tab 을 누른 때(짧게 눌렀는지 재려고)와 Shift 를 같이 눌렀는가 */
  let downAt = -1;
  let back = false;
  const down = (ev: KeyboardEvent): void => {
    if (!isDetailKey(ev.code)) return;
    // 글을 치는 칸 안에서는 글자 키를 가로채지 않는다 (Tab 은 예외: 짧게 누르면 칸 밖으로 나간다)
    const el = ev.target;
    const typing = el instanceof HTMLInputElement ? el.type === 'text' : el instanceof HTMLTextAreaElement;
    if (typing && ev.code !== 'Tab') return;
    ev.preventDefault();
    if (!ev.repeat) {
      downAt = performance.now();
      back = ev.shiftKey;
    }
    keyHeld.value = true;
  };
  const up = (ev: KeyboardEvent): void => {
    if (!isDetailKey(ev.code)) return;
    const tap = ev.code === 'Tab' && downAt >= 0 && performance.now() - downAt < TAP_MS;
    downAt = -1;
    keyHeld.value = false;
    // 싸움 중에는 입력 관리자가 이 키를 먼저 받아 막는다(defaultPrevented). 그때는 초점을 옮기지 않는다
    if (tap && !ev.defaultPrevented && !ev.altKey && !ev.ctrlKey && !ev.metaKey) stepFocus(back ? -1 : 1);
  };
  const release = (): void => {
    downAt = -1;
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
