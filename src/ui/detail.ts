/**
 * "더 보기" — 누르고 있는 동안만 자세한 줄이 보인다 (DESIGN 5장의 2단).
 * 키보드는 설정의 detail 키(기본 Tab), 패드는 입력 관리자의 신호(provideDetailSignal), 터치는 길게 누르기.
 *
 * Tab 은 두 가지 일을 한다: 누르고 있으면 "더 보기", 짧게 눌렀다 떼면 다음 자리로 초점을 옮긴다(Shift 는 앞으로).
 * 그래서 키와 패드의 "더 보기"는 TAP_MS 동안 눌려 있어야 켜진다(짧은 Tab 에 2단이 번쩍이지 않게).
 * 다만 마우스가 풍선 달린 것 위에 있으면 Tab 은 "더 보기"만 한다: 바로 켜지고, 초점은 옮기지 않는다
 * (초점이 옮겨 가면 그 자리의 풍선이 마우스로 가리킨 것의 풍선을 밀어낸다).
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
/** 마우스가 가리키는 것 위에서 누른 "더 보기" (TAP_MS 를 기다리지 않는다) */
const hoverHeld = signal(false);
/** 지금 마우스가 올라가 있는, 풍선이나 더 보기가 달린 것 */
let hovered: Element | null = null;

/**
 * 마우스가 정말 움직였는가. 덧판이 가만히 있는 마우스 밑에 새로 깔리면 브라우저는 그 자리의 것에 "올라왔다"를
 * 알리는데(가짜 움직임), 그때는 풍선을 띄우지 않는다. 손이 움직인 뒤에만 띄운다.
 */
let prevX = Number.NaN;
let prevY = Number.NaN;
let lastX = Number.NaN;
let lastY = Number.NaN;
if (typeof window !== 'undefined') {
  window.addEventListener(
    'pointermove',
    (ev) => {
      prevX = lastX;
      prevY = lastY;
      lastX = ev.clientX;
      lastY = ev.clientY;
    },
    true,
  );
}

/** 요소의 pointermove 안에서 부른다: 바로 앞 움직임과 자리가 다르면 손이 움직인 것이다 */
export function pointerMoved(ev: PointerEvent): boolean {
  if (ev.pointerType === 'touch') return false;
  return ev.clientX !== prevX || ev.clientY !== prevY;
}

/** 풍선·고르기 패가 마우스가 올라오고 떠날 때 알린다 (on = false 면 그 요소가 지금 것일 때만 비운다) */
export function noteHover(el: Element, on: boolean): void {
  if (on) hovered = el;
  else if (hovered === el) hovered = null;
}

/** 마우스가 풍선 달린 것 위에 머물러 있는가 */
function hoveringTip(): boolean {
  if (hovered === null) return false;
  if (!hovered.isConnected || !hovered.matches(':hover')) {
    hovered = null;
    return false;
  }
  return true;
}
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
export const detailHeld = computed(() => touchHeld.value || hoverHeld.value || pressedLong.value);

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
  /** 이번 누름은 마우스로 가리킨 것의 "더 보기"다 (초점을 옮기지 않는다) */
  let onHover = false;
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
      onHover = !typing && hoveringTip();
    }
    if (onHover) hoverHeld.value = true;
    else keyHeld.value = true;
  };
  const up = (ev: KeyboardEvent): void => {
    if (!isDetailKey(ev.code)) return;
    const tap = !onHover && ev.code === 'Tab' && downAt >= 0 && performance.now() - downAt < TAP_MS;
    downAt = -1;
    onHover = false;
    keyHeld.value = false;
    hoverHeld.value = false;
    // 싸움 중에는 입력 관리자가 이 키를 먼저 받아 막는다(defaultPrevented). 그때는 초점을 옮기지 않는다
    if (tap && !ev.defaultPrevented && !ev.altKey && !ev.ctrlKey && !ev.metaKey) stepFocus(back ? -1 : 1);
  };
  const release = (): void => {
    downAt = -1;
    onHover = false;
    keyHeld.value = false;
    hoverHeld.value = false;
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
