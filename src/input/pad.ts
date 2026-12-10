/**
 * 패드 읽기. Gamepad API 의 "standard" 배치를 따른다.
 * 여기는 숫자만 다룬다 — navigator 는 src/input/index.ts 가 부른다.
 *
 *  왼쪽 막대·십자키  걷기 (메뉴에서는 방향)
 *  오른쪽 막대       겨누기 (놓으면 마지막 각도를 지킨다)
 *  RT / R2           쏘기
 *  LT / L2, A        회피 (메뉴에서 A 는 확인)
 *  RB / R1           고유 재주
 *  X                 부축 · 줍기
 *  Y                 더 보기
 *  B                 메뉴에서 뒤로
 *  Start             멈춤
 */
import { AIM_STICK_DEAD, STICK_DEAD, deadZoneMagnitude, digitalMove, radialDeadZone } from './maths';
import type { Vec2 } from './maths';
import type { MenuDir } from './types';

/** standard 배치의 단추 번호 */
export const PAD_BUTTON = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  BACK: 8,
  START: 9,
  L3: 10,
  R3: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
} as const;

export const PAD_AXIS = { LX: 0, LY: 1, RX: 2, RY: 3 } as const;

/** 동작 → 단추. 안내 글과 설정 화면이 읽는다 */
export const PAD_MAP = {
  fire: [PAD_BUTTON.RT],
  dash: [PAD_BUTTON.LT, PAD_BUTTON.A],
  skill: [PAD_BUTTON.RB],
  interact: [PAD_BUTTON.X],
  detail: [PAD_BUTTON.Y],
  pause: [PAD_BUTTON.START],
  ok: [PAD_BUTTON.A],
  back: [PAD_BUTTON.B],
} as const;

/** 동작 → 단추에 적힌 이름 (안내 글에 쓴다. 엑스박스식 이름) */
export const PAD_LABEL = {
  fire: 'RT',
  dash: 'LT',
  skill: 'RB',
  interact: 'X',
  detail: 'Y',
  pause: 'Start',
  ok: 'A',
  back: 'B',
} as const;

/** 방아쇠는 이만큼 당기면 눌린 것으로 친다 */
export const TRIGGER_ON = 0.3;
/** 오른쪽 막대를 이만큼 밀면 쏜다(알아서 쏘기가 켜져 있을 때) */
export const STICK_FIRE_ON = 0.5;
/** 막대를 이만큼 밀어야 "패드를 잡았다"로 친다 */
export const PAD_WAKE = 0.5;
/** 메뉴 방향: 이만큼 밀면 들어가고, 이 아래로 돌아와야 풀린다 */
export const MENU_STICK_ON = 0.6;
export const MENU_STICK_OFF = 0.4;

/** Gamepad 에서 읽는 것만 추린 꼴. 단추나 축이 모자라도 된다 */
export interface PadLike {
  readonly buttons: ArrayLike<{ readonly pressed: boolean; readonly value: number } | null | undefined>;
  readonly axes: ArrayLike<number | null | undefined>;
}

export interface PadState {
  /** 걷기. 사각지대를 지나 다시 편 값, 길이 0..1 */
  mx: number;
  my: number;
  /** 오른쪽 막대 그대로 */
  ax: number;
  ay: number;
  /** 오른쪽 막대를 민 정도(그대로의 길이, 0..1) */
  aimLen: number;
  /** 겨누고 있는가(조준 사각지대 밖) */
  aiming: boolean;
  /** 조준 사각지대를 뺀 0..1 */
  aimMag: number;
  fire: boolean;
  dash: boolean;
  skill: boolean;
  interact: boolean;
  detail: boolean;
  pause: boolean;
  ok: boolean;
  back: boolean;
  /** 메뉴에서 누르고 있는 방향 */
  menuDir: MenuDir | null;
  /** 이번에 사람이 패드를 만졌는가 (장치 전환에 쓴다) */
  active: boolean;
}

export function emptyPadState(): PadState {
  return {
    mx: 0,
    my: 0,
    ax: 0,
    ay: 0,
    aimLen: 0,
    aiming: false,
    aimMag: 0,
    fire: false,
    dash: false,
    skill: false,
    interact: false,
    detail: false,
    pause: false,
    ok: false,
    back: false,
    menuDir: null,
    active: false,
  };
}

export function clearPadState(s: PadState): PadState {
  s.mx = s.my = s.ax = s.ay = s.aimLen = s.aimMag = 0;
  s.aiming = s.fire = s.dash = s.skill = s.interact = s.detail = s.pause = s.ok = s.back = s.active = false;
  s.menuDir = null;
  return s;
}

function down(pad: PadLike, index: number): boolean {
  const b = pad.buttons[index];
  if (!b) return false;
  return b.pressed || b.value > TRIGGER_ON;
}

function anyDown(pad: PadLike, list: readonly number[]): boolean {
  for (let i = 0; i < list.length; i++) if (down(pad, list[i]!)) return true;
  return false;
}

function axis(pad: PadLike, index: number): number {
  const v = pad.axes[index];
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

const tmp: Vec2 = { x: 0, y: 0 };

/** 십자키와 왼쪽 막대에서 메뉴 방향을 고른다. 십자키가 먼저다. prev 는 지난번 방향(문턱을 느슨하게 한다) */
export function menuDirOf(pad: PadLike, prev: MenuDir | null): MenuDir | null {
  if (down(pad, PAD_BUTTON.UP)) return 'up';
  if (down(pad, PAD_BUTTON.DOWN)) return 'down';
  if (down(pad, PAD_BUTTON.LEFT)) return 'left';
  if (down(pad, PAD_BUTTON.RIGHT)) return 'right';
  const x = axis(pad, PAD_AXIS.LX);
  const y = axis(pad, PAD_AXIS.LY);
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const big = Math.max(ax, ay);
  if (big < (prev ? MENU_STICK_OFF : MENU_STICK_ON)) return null;
  // 대각선 근처에서 방향이 오락가락하지 않게, 잡고 있던 축을 조금 봐준다
  const prevHorizontal = prev === 'left' || prev === 'right';
  const horizontal = prev ? (prevHorizontal ? ax >= ay * 0.8 : ax > ay * 1.25) : ax > ay;
  if (horizontal) return x < 0 ? 'left' : 'right';
  return y < 0 ? 'up' : 'down';
}

/** 패드 하나를 읽어 out 에 적는다 */
export function readPad(pad: PadLike, out: PadState, prevMenuDir: MenuDir | null = null): PadState {
  // 걷기: 왼쪽 막대, 없거나 가만있으면 십자키
  radialDeadZone(axis(pad, PAD_AXIS.LX), axis(pad, PAD_AXIS.LY), STICK_DEAD, tmp);
  if (tmp.x === 0 && tmp.y === 0) {
    digitalMove(down(pad, PAD_BUTTON.UP), down(pad, PAD_BUTTON.DOWN), down(pad, PAD_BUTTON.LEFT), down(pad, PAD_BUTTON.RIGHT), tmp);
  }
  out.mx = tmp.x;
  out.my = tmp.y;

  out.ax = axis(pad, PAD_AXIS.RX);
  out.ay = axis(pad, PAD_AXIS.RY);
  out.aimLen = Math.min(1, Math.hypot(out.ax, out.ay));
  out.aimMag = deadZoneMagnitude(out.ax, out.ay, AIM_STICK_DEAD);
  out.aiming = out.aimMag > 0;

  out.fire = anyDown(pad, PAD_MAP.fire);
  out.dash = anyDown(pad, PAD_MAP.dash);
  out.skill = anyDown(pad, PAD_MAP.skill);
  out.interact = anyDown(pad, PAD_MAP.interact);
  out.detail = anyDown(pad, PAD_MAP.detail);
  out.pause = anyDown(pad, PAD_MAP.pause);
  out.ok = anyDown(pad, PAD_MAP.ok);
  out.back = anyDown(pad, PAD_MAP.back);
  out.menuDir = menuDirOf(pad, prevMenuDir);

  // 낡은 막대는 가만둬도 조금 쏠린다. 장치가 바뀌었다고 보려면 단추를 누르거나 막대를 반 넘게 밀어야 한다
  let touched = out.aimLen > PAD_WAKE || Math.hypot(axis(pad, PAD_AXIS.LX), axis(pad, PAD_AXIS.LY)) > PAD_WAKE;
  for (let i = 0; i < pad.buttons.length && !touched; i++) touched = down(pad, i);
  out.active = touched;
  return out;
}

/** 여러 패드 가운데 지금 만지고 있는 것을 고른다. 없으면 앞서 쓰던 것(preferred), 그것도 없으면 처음 것 */
export function pickPad<T extends PadLike>(pads: ArrayLike<T | null | undefined>, preferred: number, scratch: PadState): { pad: T; index: number } | null {
  const usable = (p: T | null | undefined): p is T => !!p && (p as { connected?: boolean }).connected !== false;
  const kept = pads[preferred];
  // 쓰던 패드를 만지고 있으면 다른 패드가 끼어들지 못한다
  if (usable(kept) && readPad(kept, scratch).active) return { pad: kept, index: preferred };
  let first: { pad: T; index: number } | null = null;
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    if (!usable(p)) continue;
    if (i !== preferred && readPad(p, scratch).active) return { pad: p, index: i };
    if (!first) first = { pad: p, index: i };
  }
  if (usable(kept)) return { pad: kept, index: preferred };
  return first;
}
