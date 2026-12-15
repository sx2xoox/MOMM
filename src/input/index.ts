/**
 * 입력 관리자. 키보드·마우스·패드·터치를 듣고 틱마다 InputFrame 하나를 내놓는다.
 *
 *   const input = createInput(stage, { keys: () => s.keys, autoAim: () => s.autoAim, autoFire: () => s.autoFire });
 *   input.setEnabled(false);                       // 굴·메뉴에서 시작한다면. 싸움이 시작될 때 true
 *   input.onMenu((e) => (e === 'pause' ? togglePause() : menuEvent(e)));
 *   provideDetailSignal(input.detailHeld);         // 풍선의 "더 보기"
 *   const frame = input.sample({ playerScreenX, playerScreenY, unitsPerPixel, autoAimAngle, autoAimDist, hasTarget });
 *
 * target 은 싸움 화면을 감싼 요소다. 화면 막대 층을 그 안에 얹는다(캔버스를 넘기면 캔버스의 부모에 얹는다).
 * target 안에 따로 얹은 단추는 조작으로 치지 않는다(button·a·input, 또는 data-input-skip 을 단 것).
 * 셈은 core.ts 와 그 아래 파일들에 있고(DOM 없이 돈다), 여기서는 브라우저 이벤트를 옮기기만 한다.
 */
import { signal } from '@preact/signals';
import { isShortcut } from './bindings';
import { InputCore } from './core';
import { emptyPadState, pickPad } from './pad';
import { TouchView } from './touch-view';
import type { AimContext, InputDevice, InputFrame, InputManager, InputOptions, MenuEvent, TouchHints } from './types';

export { EMPTY_INPUT } from './types';
export type { AimContext, InputDevice, InputFrame, InputManager, InputOptions, MenuDir, MenuEvent, TouchHints } from './types';
export { PAD_AXIS, PAD_BUTTON, PAD_LABEL, PAD_MAP } from './pad';

/** 글을 치는 칸 안에서는 키를 조작으로 치지 않는다 */
const TEXT_INPUTS = new Set(['text', 'search', 'password', 'email', 'number', 'url', 'tel']);

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLInputElement && TEXT_INPUTS.has(target.type);
}

/** 게임 요소 안에 있어도 누름을 조작으로 치지 않는 것들 (화면 위에 얹은 단추 등) */
const NOT_GAME = 'button, a, input, select, textarea, [role="button"], [data-input-skip]';

const onWidget = (target: EventTarget | null, surface: HTMLElement): boolean => target instanceof Element && target !== surface && target.closest(NOT_GAME) !== null;

/**
 * 게임 요소를 눌렀을 때 초점을 게임으로 가져온다. 누름의 기본 동작을 막기 때문에 직접 해야 한다:
 * 글 칸이나 메뉴 단추에 남은 초점이 키를 삼키지 않게 거두고, 틀(iframe) 안이라면 창의 초점도 받아 온다.
 */
function takeFocus(surface: HTMLElement): void {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && focused !== document.body && focused !== surface) focused.blur();
  if (!document.hasFocus()) window.focus();
}

/** 손가락으로만 쓰는 기기에서는 처음부터 화면 막대를 보인다 */
function firstDevice(): InputDevice {
  if (typeof window.matchMedia !== 'function') return 'keyboard';
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const fine = window.matchMedia('(any-pointer: fine)').matches;
  return coarse && !fine ? 'touch' : 'keyboard';
}

const META_CODES = new Set(['MetaLeft', 'MetaRight', 'OSLeft', 'OSRight']);

type Rumble = {
  playEffect?: (type: string, params: { startDelay: number; duration: number; weakMagnitude: number; strongMagnitude: number }) => Promise<unknown>;
  pulse?: (value: number, duration: number) => Promise<unknown>;
};

export function createInput(target: HTMLElement, opts: InputOptions): InputManager {
  const device = signal<InputDevice>(firstDevice());
  const detailHeld = signal(false);
  const listeners = new Set<(e: MenuEvent, from: InputDevice) => void>();
  let destroyed = false;

  const core = new InputCore(
    opts,
    {
      onDevice(d) {
        device.value = d;
        syncTouch();
      },
      onDetail(held) {
        detailHeld.value = held;
      },
      onMenu(e, from) {
        for (const fn of Array.from(listeners)) fn(e, from);
      },
    },
    device.peek(),
  );

  const touch = new TouchView(target, {
    began: () => core.touchBegan(),
    move: (x, y) => core.touchMove(x, y),
    aim: (x, y, mag, held) => core.touchAim(x, y, mag, held),
    press: (action) => core.press(action, 'touch'),
    pause: () => core.pause('touch'),
    detail: (on) => core.setTouchDetail(on),
    focus: () => takeFocus(target),
  });

  function syncTouch(): void {
    touch.setActive(core.enabled);
    touch.setShown(core.enabled && core.device === 'touch');
  }
  syncTouch();

  // ── 키보드 ───────────────────────────────────────────────────────────────

  /** 싸움 단계에서 이미 받은 누름. 그 누름이 메뉴를 열었더라도 같은 누름을 메뉴 신호로 또 받지 않는다 */
  let taken: Event | null = null;

  const usable = (ev: KeyboardEvent): boolean => !!ev.code && !isTyping(ev.target) && !isShortcut(opts.keys(), ev.ctrlKey, ev.metaKey);

  /**
   * 싸움 중의 키는 맨 먼저(capture) 받고 기본 동작을 막는다.
   * 화면의 길잡이는 막힌 키를 건너뛰므로, 멈춤으로 쓴 Esc 가 "뒤로"로 한 번 더 먹히지 않는다.
   */
  const onKeyDownFirst = (ev: KeyboardEvent): void => {
    if (!core.enabled || !usable(ev)) return;
    taken = ev;
    if (core.keyDown(ev.code, ev.repeat)) ev.preventDefault();
  };

  /** 메뉴 중의 키는 맨 나중에 받는다: 화면이 먼저 쓰고(키 배정 받기 등), 남은 것만 메뉴 신호가 된다 */
  const onKeyDown = (ev: KeyboardEvent): void => {
    if (ev === taken) {
      taken = null;
      return;
    }
    if (core.enabled || ev.defaultPrevented || !usable(ev)) return;
    if (core.keyDown(ev.code, ev.repeat)) ev.preventDefault();
  };

  const onKeyUp = (ev: KeyboardEvent): void => {
    if (!ev.code) return;
    // macOS 는 Cmd 를 누른 동안 다른 키의 keyup 을 보내지 않는다. Cmd 를 떼면 전부 뗀 것으로 친다
    if (META_CODES.has(ev.code)) core.releaseKeys();
    // 떼는 쪽도 막는다: 초점이 남아 있던 단추가 Space 를 떼는 순간 눌리지 않게
    if (core.keyUp(ev.code) && !isTyping(ev.target)) ev.preventDefault();
  };

  // ── 마우스 ───────────────────────────────────────────────────────────────

  const trackCursor = (ev: PointerEvent): void => {
    const r = target.getBoundingClientRect();
    core.mouseMove(ev.clientX - r.left, ev.clientY - r.top, performance.now());
  };

  const onPointerDown = (ev: PointerEvent): void => {
    if (ev.pointerType === 'touch') return;
    trackCursor(ev);
    if (!core.enabled || onWidget(ev.target, target)) return;
    takeFocus(target);
    core.mouseButtons(ev.buttons);
    try {
      // 단추를 누른 채 요소 밖으로 나가도 떼는 순간을 놓치지 않는다
      target.setPointerCapture(ev.pointerId);
    } catch {
      // 잡지 못해도 window 의 pointerup 이 받는다
    }
  };

  const onPointerMove = (ev: PointerEvent): void => {
    if (ev.pointerType === 'touch') return;
    trackCursor(ev);
    // 누른 채 다른 단추를 더 누르거나, 창 밖에서 떼고 돌아온 경우
    if (core.mouseDown) core.mouseButtons(ev.buttons);
  };

  const onPointerUp = (ev: PointerEvent): void => {
    if (ev.pointerType === 'touch') return;
    if (core.mouseDown) core.mouseButtons(ev.type === 'pointercancel' ? 0 : ev.buttons);
  };

  /** 가운데 단추의 자동 스크롤, 옆 단추의 뒤로 가기, 끌어서 고르기를 막는다 */
  const onMouseButton = (ev: MouseEvent): void => {
    if (core.enabled && !onWidget(ev.target, target)) ev.preventDefault();
  };

  /** 글 칸 안에서는 브라우저의 메뉴(붙여넣기)와 끌기를 그대로 둔다 — 게임 요소가 화면 틀까지 감쌀 때 */
  const suppress = (ev: Event): void => {
    if (!isTyping(ev.target)) ev.preventDefault();
  };

  // ── 패드 ─────────────────────────────────────────────────────────────────

  let padOk = typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function';
  let padIndex = -1;
  let raf = 0;
  const padScratch = emptyPadState();

  function pollPad(now: number): boolean {
    if (!padOk) return false;
    let pads: ReturnType<Navigator['getGamepads']>;
    try {
      pads = navigator.getGamepads();
    } catch {
      // 틀 안(iframe)에서 패드가 막혀 있을 수 있다. 그러면 패드 없이 간다
      padOk = false;
      padIndex = -1;
      core.padUpdate(null, now);
      return false;
    }
    const picked = pickPad(pads, padIndex, padScratch);
    padIndex = picked ? picked.index : -1;
    core.padUpdate(picked ? picked.pad : null, now);
    return picked !== null;
  }

  // 패드는 이벤트가 없어서 물어봐야 한다. 꽂혀 있는 동안만 프레임마다 묻는다(메뉴 신호 때문에 sample 과 따로 돈다)
  const padLoop = (): void => {
    raf = 0;
    if (destroyed) return;
    if (pollPad(performance.now())) raf = requestAnimationFrame(padLoop);
  };

  const wakePad = (): void => {
    if (!raf && !destroyed && padOk) raf = requestAnimationFrame(padLoop);
  };

  // ── 창 ───────────────────────────────────────────────────────────────────

  const releaseAll = (): void => {
    core.releaseAll();
    touch.release();
  };

  const onVisibility = (): void => {
    if (document.hidden) releaseAll();
    else wakePad();
  };

  window.addEventListener('keydown', onKeyDownFirst, true);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp, true);
  target.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  target.addEventListener('mousedown', onMouseButton);
  target.addEventListener('mouseup', onMouseButton);
  target.addEventListener('auxclick', onMouseButton);
  target.addEventListener('contextmenu', suppress);
  target.addEventListener('dragstart', suppress);
  window.addEventListener('blur', releaseAll);
  window.addEventListener('pagehide', releaseAll);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('gamepadconnected', wakePad);
  window.addEventListener('gamepaddisconnected', wakePad);
  wakePad();

  return {
    device,
    detailHeld,

    sample(ctx: AimContext): InputFrame {
      const now = performance.now();
      if (padIndex !== -1) pollPad(now);
      return core.sample(ctx, now);
    },

    onMenu(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },

    setEnabled(on: boolean): void {
      core.setEnabled(on);
      syncTouch();
    },

    vibrate(strength: number, ms: number): void {
      if (core.device !== 'gamepad' || padIndex < 0 || !padOk) return;
      const s = Math.min(1, Math.max(0, strength));
      const duration = Math.min(1500, Math.max(0, ms));
      if (!(s > 0) || !(duration > 0)) return;
      try {
        const pad = navigator.getGamepads()[padIndex] as (Gamepad & { hapticActuators?: readonly Rumble[] }) | null;
        if (!pad) return;
        const motor = pad.vibrationActuator as unknown as Rumble | null | undefined;
        // 약한 떨림은 가벼운 모터로, 센 떨림일수록 무거운 모터가 따라붙는다
        const done = motor?.playEffect
          ? motor.playEffect('dual-rumble', { startDelay: 0, duration, weakMagnitude: s, strongMagnitude: s * s })
          : pad.hapticActuators?.[0]?.pulse?.(s, duration);
        done?.catch(() => undefined);
      } catch {
        // 떨지 못하는 패드
      }
    },

    setTouchHints(hints: TouchHints): void {
      touch.setHints(hints);
    },

    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      window.removeEventListener('keydown', onKeyDownFirst, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp, true);
      target.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      target.removeEventListener('mousedown', onMouseButton);
      target.removeEventListener('mouseup', onMouseButton);
      target.removeEventListener('auxclick', onMouseButton);
      target.removeEventListener('contextmenu', suppress);
      target.removeEventListener('dragstart', suppress);
      window.removeEventListener('blur', releaseAll);
      window.removeEventListener('pagehide', releaseAll);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('gamepadconnected', wakePad);
      window.removeEventListener('gamepaddisconnected', wakePad);
      listeners.clear();
      touch.destroy();
    },
  };
}
