/**
 * 렌더러가 연출(fx)·HUD 쪽에 내주는 손잡이. 타입과 상수만 있다.
 *
 * 연출은 RenderLayer 를 만들어 renderer.addLayer 로 끼우고,
 * 흔들림·멈춤·자국·번쩍임·빛은 FxHost(= Renderer)의 메서드로 부른다.
 */
import type { WorldView } from '@/sim/types';
import type { Camera } from '../camera';
import type { Color } from '../look';

/**
 * 붙박이 층의 순서. 끼워 넣을 층은 이 사이의 값을 고른다.
 *  LIGHT 보다 작으면 밤의 어둠을 받는다(빛 밖에서는 어두워진다).
 *  LIGHT 보다 크면 스스로 빛난다(어둠 위에 그대로 찍힌다) — 탄, 불티, 숫자.
 *  WASH 보다 크면 거짓 새벽의 물과 번쩍임에도 덮이지 않는다 — HUD.
 * 종이결과 가장자리 어둠은 LIGHT 에서 어둠과 함께 곱해진다. GRAIN 은 "화면 마무리" 자리의 이름으로만 남겨 둔다.
 */
export const LAYER = {
  GROUND: 0,
  ZONES: 100,
  SHADOWS: 200,
  ENTITIES: 300,
  LIGHT: 600,
  PROJECTILES: 650,
  /** 닭의 탄: 밤손님의 탄과 밤손님 연출의 빛(PROJECTILES + 20) 위 */
  ENEMY_PROJECTILES: 680,
  MARKERS: 700,
  WASH: 800,
  GRAIN: 900,
  HUD: 1000,
} as const;

export interface RenderLayer {
  /** 작은 값부터 그린다. LAYER 참고 */
  order: number;
  /**
   * world  g 에 카메라 변환이 걸려 있다 — 월드 단위로 그린다.
   * screen g 는 CSS 픽셀 단위다 — (0,0)..(cam.screenW, cam.screenH).
   */
  space: 'world' | 'screen';
  /** alpha = 직전 틱과 현재 틱 사이 보간값 0..1, dt = 지난 프레임 뒤 흐른 실제 시간(초) */
  draw(g: CanvasRenderingContext2D, world: WorldView, cam: Camera, alpha: number, dt: number): void;
}

/**
 * 바닥에 남는 자국. 싸움이 끝날 때까지 남는다(바닥 그림에 그대로 찍힌다).
 *  scorch 그을음 · ink 먹물 튐 · feather 떨어진 깃 · shell 알껍데기 조각 · ash 재
 *  crack 금 · frost 서리 자국 · puddle 고인 것(기름·국물)
 */
export type DecalKind = 'scorch' | 'ink' | 'feather' | 'shell' | 'ash' | 'crack' | 'frost' | 'puddle';

export interface DecalOpts {
  /** 크기(월드 단위 반지름). 기본은 종류마다 다르다 */
  size?: number;
  /** 색. 생략하면 종류의 기본색 */
  color?: Color;
  /** 각도(rad). 생략하면 씨앗에서 */
  angle?: number;
  /** 변주 씨앗. 생략하면 자리에서 계산 */
  seed?: number;
  /** 진하기 0..1 (기본 1) */
  alpha?: number;
}

/** 연출 쪽이 렌더러에 시킬 수 있는 일 */
export interface FxHost {
  readonly camera: Camera;
  /** 층을 끼운다. 돌려준 함수를 부르면 뺀다 */
  addLayer(layer: RenderLayer): () => void;
  /** 화면 흔들림 0..1 (설정의 흔들림 세기가 곱해진다) */
  shake(amount: number): void;
  /** 히트스톱: seconds 동안 그림을 붙잡아 둔다 */
  freeze(seconds: number): void;
  /** 바닥에 자국을 남긴다 */
  decal(x: number, y: number, kind: DecalKind, opts?: DecalOpts): void;
  /** 화면 전체를 한 번 물들였다 뺀다. strength 0..1. reduceFlash 설정이면 약해진다 */
  flash(color: Color, strength: number, seconds?: number): void;
  /** 잠깐 켜졌다 꺼지는 빛. radius 는 월드 단위, strength 0..1 */
  lightPulse(x: number, y: number, radius: number, color: Color, strength: number, seconds?: number): void;
}
