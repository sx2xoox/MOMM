/**
 * 어디를 겨눌지 정한다. 장치마다 규칙이 다르다.
 *
 *  키보드·마우스  커서 쪽. "알아서 겨누기"가 켜져 있고 표적이 있으면 표적 쪽 —
 *                 다만 마우스를 움직이는 동안(과 그 뒤 잠깐)은 커서가 이긴다.
 *  패드           오른쪽 막대 쪽. 놓으면 마지막 각도를 지킨다. "알아서 겨누기"는 막대를 놓았을 때만 든다.
 *  터치           오른쪽 화면 막대 쪽. 막대를 밀지 않았고 표적이 있으면 설정과 상관없이 표적 쪽.
 *                 표적도 없으면 걷는 쪽을 본다.
 */
import { aimFromScreen, stickAimDist } from './maths';
import type { ScreenAim } from './maths';
import type { AimContext, InputDevice } from './types';

/** 마우스를 멈춘 뒤 이만큼은 커서가 알아서 겨누기를 이긴다 */
export const MOUSE_AIM_HOLD_MS = 700;

export interface AimState {
  angle: number;
  dist: number;
}

export interface AimSources {
  device: InputDevice;
  /** 설정의 "알아서 겨누기" */
  autoAim: boolean;
  /** 커서 자리(게임 요소 기준 CSS 픽셀). 아직 마우스가 움직인 적 없으면 known = false */
  cursorKnown: boolean;
  cursorX: number;
  cursorY: number;
  /** 마우스가 방금까지 움직였는가 */
  cursorFresh: boolean;
  /** 조준 막대(패드 오른쪽 또는 화면 오른쪽). pushed = 사각지대 밖 */
  stickX: number;
  stickY: number;
  stickPushed: boolean;
  /** 사각지대를 뺀 0..1 */
  stickMag: number;
  /** 걷는 방향 (터치에서 겨눌 데가 없을 때 본다) */
  moveX: number;
  moveY: number;
}

const scratch: ScreenAim = { angle: null, dist: 0 };

/** 걷는 쪽을 볼 만큼 움직이고 있는가 */
const FACE_MOVE_MIN = 0.3;

function toTarget(ctx: AimContext, out: AimState): boolean {
  if (!ctx.hasTarget || ctx.autoAimAngle === null || !Number.isFinite(ctx.autoAimAngle)) return false;
  out.angle = ctx.autoAimAngle;
  if (Number.isFinite(ctx.autoAimDist) && ctx.autoAimDist > 0) out.dist = ctx.autoAimDist;
  return true;
}

function toStick(s: AimSources, out: AimState): void {
  out.angle = Math.atan2(s.stickY, s.stickX);
  out.dist = stickAimDist(s.stickMag);
}

/** 지난 조준(prev)과 지금의 입력으로 이번 조준을 out 에 적는다. prev 와 out 은 같은 것이어도 된다 */
export function resolveAim(prev: AimState, s: AimSources, ctx: AimContext, out: AimState): AimState {
  out.angle = prev.angle;
  out.dist = prev.dist;

  if (s.device === 'keyboard') {
    if (s.autoAim && !s.cursorFresh && toTarget(ctx, out)) return out;
    if (s.cursorKnown) {
      aimFromScreen(ctx.playerScreenX, ctx.playerScreenY, s.cursorX, s.cursorY, ctx.unitsPerPixel, scratch);
      if (scratch.angle !== null) out.angle = scratch.angle;
      // 밤손님의 화면 자리를 아직 모를 때(숫자가 아닐 때)는 앞의 값을 지킨다
      if (Number.isFinite(scratch.dist)) out.dist = scratch.dist;
    }
    return out;
  }

  if (s.device === 'gamepad') {
    if (s.stickPushed) toStick(s, out);
    else if (s.autoAim) toTarget(ctx, out);
    return out;
  }

  // 터치
  if (s.stickPushed) {
    toStick(s, out);
    return out;
  }
  if (toTarget(ctx, out)) return out;
  if (Math.hypot(s.moveX, s.moveY) >= FACE_MOVE_MIN) out.angle = Math.atan2(s.moveY, s.moveX);
  return out;
}
