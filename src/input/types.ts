/**
 * 한 틱 분량의 조작. 키보드·마우스·패드·터치가 모두 이 꼴로 모인다.
 * 시뮬레이션은 장치를 모른다 — 이 구조체만 읽는다. (멀티플레이에서 손님의 조작도 같은 꼴)
 */
import type { ReadonlySignal } from '@preact/signals';
import type { Settings } from '@/meta/types';

export interface InputFrame {
  /** 이동 벡터. 길이 0..1 */
  mx: number;
  my: number;
  /** 조준 각도(rad, 월드 기준) */
  aim: number;
  /** 조준점까지 거리(월드 단위). 던지는 연장의 낙하 지점에 쓴다 */
  aimDist: number;
  /** 발사 누르고 있음 */
  fire: boolean;
  /** 이번 틱에 회피를 눌렀다 (엣지) */
  dash: boolean;
  /** 이번 틱에 고유 재주를 눌렀다 (엣지) */
  skill: boolean;
  /** 이번 틱에 상호작용을 눌렀다 (엣지) — 부축, 보따리 열기 */
  interact: boolean;
}

export const EMPTY_INPUT: Readonly<InputFrame> = Object.freeze({
  mx: 0,
  my: 0,
  aim: 0,
  aimDist: 200,
  fire: false,
  dash: false,
  skill: false,
  interact: false,
});

export type InputDevice = 'keyboard' | 'gamepad' | 'touch';

// ── 입력 관리자 (구현은 src/input/index.ts 의 createInput) ───────────────────

/** 게임 루프가 틱마다 넘겨주는 조준의 바탕 */
export interface AimContext {
  /** 이 기기의 밤손님이 화면 어디에 있는가 (CSS 픽셀, 게임 요소의 왼쪽 위가 0,0) */
  playerScreenX: number;
  playerScreenY: number;
  /** CSS 픽셀 하나가 월드 단위로 얼마인가 */
  unitsPerPixel: number;
  /** 알아서 겨눌 표적 쪽 각도(rad). 표적이 없으면 null */
  autoAimAngle: number | null;
  /** 그 표적까지 거리(월드 단위) */
  autoAimDist: number;
  hasTarget: boolean;
}

export type MenuDir = 'up' | 'down' | 'left' | 'right';
export type MenuEvent = MenuDir | 'ok' | 'back' | 'pause';

/** 터치 단추가 보여 줄 판의 사정. 넘기지 않은 값은 그대로 둔다 */
export interface TouchHints {
  /** 회피가 얼마나 찼는가 0..1 (1 = 쓸 수 있다). 처음 값 1 */
  dashReady?: number;
  /** 고유 재주가 얼마나 찼는가 0..1. 처음 값 1 */
  skillReady?: number;
  /** 부축하거나 주울 것이 곁에 있는가. true 인 동안만 그 단추가 보인다. 처음 값 false */
  canInteract?: boolean;
}

export interface InputOptions {
  /** 지금의 키 배정. 부를 때마다 읽으므로 설정이 바뀌면 바로 따라간다 */
  keys: () => Settings['keys'];
  autoAim: () => boolean;
  autoFire: () => boolean;
}

export interface InputManager {
  /** 시뮬레이션 틱마다 한 번 부른다. 회피·고유 재주·상호작용은 누른 뒤 첫 틱에 딱 한 번만 true 다 */
  sample(ctx: AimContext): InputFrame;
  /** 마지막으로 쓴 장치 (화면의 키 안내가 이걸 따른다) */
  readonly device: ReadonlySignal<InputDevice>;
  /** "더 보기"를 누르고 있는가 (배정된 키 / 패드 Y / 메뉴에서 터치 길게 누르기) */
  readonly detailHeld: ReadonlySignal<boolean>;
  /**
   * 메뉴 신호를 듣는다. 돌려받은 함수를 부르면 그만 듣는다.
   *  싸움 중(setEnabled(true)): 'pause' 만 온다 — 멈춤 키(Esc 포함), 패드 Start, 터치 멈춤 단추.
   *  메뉴 중(setEnabled(false)): 패드의 방향(누르고 있으면 되풀이)·ok·back·pause,
   *    그리고 키보드에서는 화면이 스스로 받지 않는 것만 — 화살표 아닌 이동 키(WASD)와 Esc 아닌 멈춤 키.
   *    화살표·Enter·Space·Esc·Tab 은 보내지 않는다(화면의 길잡이가 직접 듣는다).
   */
  onMenu(fn: (e: MenuEvent, from: InputDevice) => void): () => void;
  /** false = 메뉴가 열려 있다: 싸움 조작을 끄고 메뉴 신호를 낸다. 처음은 true */
  setEnabled(on: boolean): void;
  /** 패드를 떤다(strength 0..1). 마지막으로 쓴 장치가 패드가 아니거나 떨 수 없는 패드면 아무 일도 없다 */
  vibrate(strength: number, ms: number): void;
  /** 터치 단추에 재사용 고리와 상호작용 단추를 보여 준다 */
  setTouchHints(hints: TouchHints): void;
  destroy(): void;
}
