/**
 * 소리 규격. 전부 합성한다(파일 없음).
 */
import type { FxEvent } from '@/sim/types';

export type MusicScene =
  | 'silence'
  | 'title'
  | 'hub' // 굴
  | 'map' // 길목 고르기
  | 'combat'
  | 'boss'
  | 'dawn' // 날이 밝았다
  | 'win'; // 밤을 지켰다

export interface MusicState {
  scene: MusicScene;
  /** 싸움의 거셈 0..1 (닭 수·위험도). 장단 층이 더해진다 */
  intensity?: number;
  /** 장단: 0 굿거리 · 1 자진모리 · 2 휘모리 · 3 엇모리 · 4 세마치 */
  jangdan?: number;
  /** 우두머리 음악 변주 0..3 */
  theme?: number;
}

export interface PlayOpts {
  /** 월드 좌표. 주면 듣는 이(화면 중심) 기준으로 좌우·거리 감쇠 */
  x?: number;
  y?: number;
  /** 0..1 (기본 1) */
  vol?: number;
  /** 음높이 배율 (기본 1) */
  pitch?: number;
}

export interface AudioApi {
  /** 첫 클릭/키 입력에서 부른다(브라우저 정책). 여러 번 불러도 된다 */
  unlock(): void;
  readonly unlocked: boolean;
  /** 0..1 */
  setVolumes(master: number, music: number, sfx: number): void;
  /** 이름으로 소리 하나 */
  play(name: string, opts?: PlayOpts): void;
  /** 연출 이벤트를 소리로. 같은 소리가 한 프레임에 몰리면 알아서 줄인다 */
  playFx(ev: FxEvent): void;
  /** 듣는 이 위치(월드 좌표, 보통 카메라 중심) */
  setListener(x: number, y: number): void;
  music(state: MusicState): void;
  /** 잠깐 음악을 낮춘다 (우두머리 등장, 고르기 화면) */
  duck(amount: number, seconds: number): void;
  /** 탭이 가려졌을 때 */
  suspend(): void;
  resume(): void;
  /** 등록된 소리 이름 전부 */
  names(): string[];
}
