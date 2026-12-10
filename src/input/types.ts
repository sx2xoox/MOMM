/**
 * 한 틱 분량의 조작. 키보드·마우스·패드·터치가 모두 이 꼴로 모인다.
 * 시뮬레이션은 장치를 모른다 — 이 구조체만 읽는다. (멀티플레이에서 손님의 조작도 같은 꼴)
 */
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
