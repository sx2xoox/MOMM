/**
 * 조작의 셈. DOM 을 모른다 — 숫자만 받는다(테스트가 Node 에서 돈다).
 */

export interface Vec2 {
  x: number;
  y: number;
}

/** 패드 왼쪽 막대의 사각지대 */
export const STICK_DEAD = 0.18;
/** 조준 막대는 이만큼 밀어야 방향으로 친다(작게 밀면 각도가 떤다) */
export const AIM_STICK_DEAD = 0.28;
/** 화면 막대의 사각지대. 손가락은 막대보다 덜 떨린다 */
export const TOUCH_DEAD = 0.12;

/** 막대로 겨눌 때의 조준 거리(월드 단위): 살짝 밀면 가까이, 끝까지 밀면 멀리 */
export const STICK_AIM_NEAR = 130;
export const STICK_AIM_FAR = 460;

const INV_SQRT2 = Math.SQRT1_2;

const finite = (v: number): number => (Number.isFinite(v) ? v : 0);

/**
 * 둥근 사각지대. 길이가 dead 아래면 0, 그 위는 0..1 로 다시 편다(문턱에서 값이 튀지 않는다).
 * 방향은 그대로 두고 길이만 바꾼다. 길이는 1 을 넘지 않는다.
 */
export function radialDeadZone(x: number, y: number, dead: number, out: Vec2): Vec2 {
  x = finite(x);
  y = finite(y);
  const len = Math.hypot(x, y);
  if (len <= dead || len === 0) {
    out.x = 0;
    out.y = 0;
    return out;
  }
  const scaled = Math.min(1, (len - dead) / (1 - dead));
  out.x = (x / len) * scaled;
  out.y = (y / len) * scaled;
  return out;
}

/** 사각지대를 뺀 길이만 (0..1) */
export function deadZoneMagnitude(x: number, y: number, dead: number): number {
  const len = Math.hypot(finite(x), finite(y));
  if (len <= dead) return 0;
  return Math.min(1, (len - dead) / (1 - dead));
}

/** 네 방향 키 → 이동 벡터. 대각선은 길이 1 로 맞춘다. 마주 보는 키는 서로 지운다 */
export function digitalMove(up: boolean, down: boolean, left: boolean, right: boolean, out: Vec2): Vec2 {
  let x = (right ? 1 : 0) - (left ? 1 : 0);
  let y = (down ? 1 : 0) - (up ? 1 : 0);
  if (x !== 0 && y !== 0) {
    x *= INV_SQRT2;
    y *= INV_SQRT2;
  }
  out.x = x;
  out.y = y;
  return out;
}

/** 길이가 max 를 넘으면 max 로 줄인다 */
export function clampLength(x: number, y: number, max: number, out: Vec2): Vec2 {
  const len = Math.hypot(x, y);
  if (len > max && len > 0) {
    const k = max / len;
    x *= k;
    y *= k;
  }
  out.x = x;
  out.y = y;
  return out;
}

/** 커서가 밤손님과 이만큼(CSS 픽셀)보다 가까우면 각도를 믿지 않는다 */
export const CURSOR_MIN_PX = 2;

export interface ScreenAim {
  /** 각도(rad). 커서가 밤손님 위에 있으면 null — 앞의 각도를 그대로 쓴다 */
  angle: number | null;
  /** 월드 단위 거리 */
  dist: number;
}

/** 밤손님의 화면 자리에서 커서까지: 각도와 월드 거리 */
export function aimFromScreen(playerX: number, playerY: number, cursorX: number, cursorY: number, unitsPerPixel: number, out: ScreenAim): ScreenAim {
  const dx = cursorX - playerX;
  const dy = cursorY - playerY;
  const px = Math.hypot(dx, dy);
  out.angle = px >= CURSOR_MIN_PX ? Math.atan2(dy, dx) : null;
  out.dist = px * (unitsPerPixel > 0 ? unitsPerPixel : 1);
  return out;
}

/** 막대를 민 정도(사각지대를 뺀 0..1) → 조준 거리 */
export function stickAimDist(mag01: number): number {
  const t = mag01 < 0 ? 0 : mag01 > 1 ? 1 : mag01;
  return STICK_AIM_NEAR + (STICK_AIM_FAR - STICK_AIM_NEAR) * t;
}
