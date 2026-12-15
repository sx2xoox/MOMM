/**
 * 리그(그림) 규격. 그리는 쪽(rigs)과 쓰는 쪽(renderer, gallery, ui)이 이 약속으로 만난다.
 *
 * 좌표 약속 (모든 리그 공통):
 *  - 원점 (0,0) = 발이 땅에 닿는 점. +x 오른쪽, -y 위. 단위 = 월드 단위.
 *  - 기본은 오른쪽을 보는 모습. 왼쪽은 부르는 쪽이 g.scale(-1, 1) 로 뒤집는다.
 *  - 리그는 그림자(바닥 타원)를 그리지 않는다. 렌더러가 그린다.
 *  - 리그 안에서 g.save()/g.restore() 짝을 맞춘다. 전역 상태(합성 모드, 알파)를 남기지 않는다.
 */
import type { Anim, BulletLook, ChickenLook, ChickenPose, CreaturePose } from '../look';
import type { DrawKit } from './kit';

export type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** 밤손님 리그 */
export interface CreatureRig {
  /** 키(월드 단위). 그림자·체력 표시 위치에 쓴다 */
  height: number;
  /** 연장을 쥐는 손의 위치(오른쪽 보는 기준, 원점은 발). 연장은 여기서 조준 각도로 돈다 */
  hand: { x: number; y: number };
  draw(g: G, pose: CreaturePose, kit: DrawKit): void;
}

/** 손에 든 연장. 원점 = 손, +x = 조준 방향. */
export interface HeldRig {
  /** 손에서 총구까지 거리 (탄이 나오는 점) */
  muzzle: number;
  /** t = 누적 시간, recoil = 반동 0..1, charge = 모으기 0..1 */
  draw(g: G, kit: DrawKit, t: number, recoil: number, charge: number): void;
}

/** 아군(소환물) */
export interface AllyRig {
  height: number;
  /**
   * 몸 그림. 렌더러가 Ally 에서 채우는 pose 의 뜻:
   *  move = 속도 ÷ 110 · aim = 가는 쪽 · facing = Ally.facing · recoil = anim 'attack' 직후 1 → 0 ·
   *  downed = anim 'stun'(누운 꼴) · dash = anim 'windup' 이면 0.5(힘을 모은 꼴) · hurt 는 늘 0 ·
   *  life = 남은 수명(초. 1초 아래는 1/8초 단위로 받는다, 끝없으면 Infinity).
   */
  draw(g: G, pose: CreaturePose, kit: DrawKit): void;
  /**
   * 몸 칸(셀) 밖에 바로 그리는 것: 주인까지 잇는 줄(연줄). 몸보다 먼저 그린다. 주인이 없으면 부르지 않는다.
   * 원점 = 아군의 발, 단위 = 월드, 뒤집지 않는다. (ox, oy) = 주인이 연장을 쥔 손 자리(아군 발 기준).
   * data = Ally.data (읽기만).
   */
  tether?(g: G, ox: number, oy: number, pose: CreaturePose, kit: DrawKit, data: Readonly<Record<string, number>>): void;
}

/** 싸움터 소품. 원점 = 바닥 중심. */
export interface PropRig {
  /** 그림이 차지하는 대략의 크기(정렬·컬링용) */
  w: number;
  h: number;
  /** seed = 개체별 변주, shake = 맞았을 때 흔들림 0..1 */
  draw(g: G, kit: DrawKit, seed: number, shake: number): void;
}

/** 우두머리 덧그림. 닭 리그 위에(또는 아래에) 더 그린다. */
export interface BossOverlayRig {
  /** 닭 몸보다 먼저 그릴 것 (뒤에 깔리는 것) */
  under?(g: G, look: ChickenLook, pose: ChickenPose, kit: DrawKit, phase: number): void;
  /** 닭 몸 뒤에 그릴 것 (위에 얹히는 것) */
  over?(g: G, look: ChickenLook, pose: ChickenPose, kit: DrawKit, phase: number): void;
}

/** 구운 그림 한 장 */
export interface SpriteFrame {
  img: CanvasImageSource;
  /** 그림 크기(월드 단위) */
  w: number;
  h: number;
  /** 그림 왼쪽 위에서 원점(발)까지의 거리(월드 단위). drawImage(img, x - ax, y - ay, w, h) */
  ax: number;
  ay: number;
  /** 이미 왼쪽을 보게 그려 둔 장이면 true (chicken 에 facing = -1 을 넘겼고 창고가 그렇게 그려 줬을 때). 없으면 오른쪽 */
  flipped?: boolean;
}

/**
 * 구운 스프라이트 창고. 닭은 수백 마리가 나오므로 매 프레임 리그를 그리지 않고 구워 둔 장을 찍는다.
 * 프레임은 오른쪽을 보는 모습으로 굽는다.
 */
export interface SpriteBank {
  /**
   * t = 그 동작이 시작된 뒤 흐른 시간(초). flash = 흰 실루엣(피격 번쩍임).
   * facing = -1 은 "되면 왼쪽을 보게 그려 달라"는 부탁이다: 들어준 장은 flipped 가 true 다(굽지 않는 큰 닭만 들어준다).
   */
  chicken(look: ChickenLook, anim: Anim, t: number, flash?: boolean, facing?: 1 | -1): SpriteFrame;
  /** 탄. 원점 = 중심, +x = 진행 방향 */
  bullet(look: BulletLook, team: 0 | 1, radius: number): SpriteFrame;
  /** 미리 굽기(길목에 들어서기 전). */
  prewarm(looks: readonly ChickenLook[]): Promise<void>;
  clear(): void;
}
