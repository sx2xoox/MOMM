/**
 * 생김새 규격. 타입만 있다(DOM 참조 금지) — 시뮬레이션과 콘텐츠 파일이 안전하게 import 한다.
 *
 * 콘텐츠 파일은 "어떻게 생겼는지"를 이 타입으로 선언하고, 실제 그림은 src/render/rigs 가 그린다.
 * 새 부품(볏 모양, 장신구 등)을 추가하려면: 여기 union 에 값을 더하고 → rigs 에서 그리는 코드를 더한다.
 */

/** 색은 CSS 색 문자열. 가능하면 src/render/palette.ts 의 이름 있는 색을 쓴다. */
export type Color = string;

export type CombStyle = 'none' | 'single' | 'rose' | 'crown' | 'spike' | 'flame' | 'droop' | 'twin';
export type TailStyle = 'none' | 'stub' | 'fan' | 'sickle' | 'long' | 'flame' | 'bone';
export type EyeStyle = 'dot' | 'angry' | 'crazed' | 'hollow' | 'closed' | 'none' | 'cross' | 'glow' | 'sleepy';
export type BeakStyle = 'short' | 'hook' | 'long' | 'broken' | 'none' | 'saw';
export type FeatherPattern =
  | 'solid'
  | 'barred' // 가로 줄무늬
  | 'speckled' // 점박이
  | 'laced' // 깃 테두리
  | 'patchy' // 군데군데 빠진 털
  | 'naked' // 털 뽑힌
  | 'charred' // 그을린
  | 'batter' // 튀김옷
  | 'glaze' // 양념
  | 'frost'
  | 'bone';

/**
 * 몸의 기본 꼴. 실루엣이 여기서 갈린다.
 *  hen 암탉(둥글다) · rooster 장닭(가슴을 내민다) · chick 병아리 · egg 다리 달린 알
 *  roast 머리 없는 통닭 · bone 뼈닭 · ghost 다리 없이 떠다님 · feet 닭발만 걷는다
 *  head 떠다니는 닭대가리 · fat 뚱뚱한 씨암탉 · tall 목이 긴 싸움닭 · serpent 뱀꼬리(계룡류)
 */
export type ChickenBody =
  | 'hen'
  | 'rooster'
  | 'chick'
  | 'egg'
  | 'roast'
  | 'bone'
  | 'ghost'
  | 'feet'
  | 'head'
  | 'fat'
  | 'tall'
  | 'serpent';

export type ChickenExtraKind =
  | 'helmet' // 솥뚜껑/바가지 투구
  | 'bandana'
  | 'armor' // 가슴 갑옷
  | 'lidShield' // 솥뚜껑 방패
  | 'skewer' // 꼬치 창
  | 'gat' // 갓
  | 'satgat' // 삿갓
  | 'bomb' // 등에 진 폭탄알
  | 'scarf'
  | 'halo' // 머리 위 둥근 빛
  | 'crack' // 금 간 껍데기
  | 'sack' // 모이주머니(부푼 멱)
  | 'horn'
  | 'spurs' // 며느리발톱
  | 'talisman' // 이마에 붙은 부적
  | 'candle'
  | 'eggBelt' // 허리에 두른 알
  | 'wingBlade' // 날 선 날개
  | 'secondHead' // 머리 하나 더
  | 'chain'
  | 'drum' // 등에 멘 북
  | 'crownGold' // 금관
  | 'blindfold'
  | 'mask';

export interface ChickenExtra {
  kind: ChickenExtraKind;
  color?: Color;
  /** 0..1, 부품 크기 가감 (기본 0.5) */
  amount?: number;
}

export type AuraKind = 'glow' | 'flame' | 'frost' | 'shadow' | 'spark' | 'poison' | 'dawn';

export interface ChickenPalette {
  body: Color;
  /** 그림자 면. 생략하면 body 에서 계산 */
  shade?: Color;
  wing?: Color;
  tail?: Color;
  comb?: Color;
  beak?: Color;
  leg?: Color;
  eye?: Color;
  /** 외곽선. 생략하면 먹색 */
  outline?: Color;
  /** pattern 의 무늬 색 */
  mark?: Color;
}

/** 닭 한 마리의 생김새. 적·우두머리 공통. */
export interface ChickenLook {
  body: ChickenBody;
  /** 몸통 높이(월드 단위). 병아리 14~18 · 암탉 26~32 · 장닭 34~42 · 정예 48~64 · 우두머리 110~220 */
  size: number;
  palette: ChickenPalette;
  comb?: CombStyle;
  wattle?: boolean;
  tail?: TailStyle;
  eye?: EyeStyle;
  beak?: BeakStyle;
  pattern?: FeatherPattern;
  extras?: ChickenExtra[];
  aura?: { kind: AuraKind; color: Color };
  /** 걸음걸이 성격. 0 = 뒤뚱뒤뚱, 1 = 총총 (기본 0.5) */
  gait?: number;
}

/**
 * 구워둔 스프라이트를 고를 때 쓰는 동작 이름.
 * 시뮬레이션이 Enemy.anim 에 적어 두면 렌더러가 그대로 읽는다.
 */
export type Anim =
  | 'idle'
  | 'walk'
  | 'windup' // 공격 준비(전조). 반드시 눈에 띄어야 한다
  | 'attack'
  | 'crow' // 울음 모으는 중
  | 'stun'
  | 'hurt'
  | 'spawn'
  | 'fly'
  | 'burrow';

/** 탄·투사체 생김새 */
export type BulletShape =
  | 'orb'
  | 'pellet'
  | 'egg'
  | 'feather'
  | 'arrow'
  | 'needle'
  | 'blade' // 초승달 칼바람
  | 'flame'
  | 'coin'
  | 'bolt' // 벼락 조각
  | 'shard' // 얼음 조각
  | 'ink'
  | 'ring'
  | 'wisp' // 도깨비불
  | 'stone'
  | 'seed'
  | 'bone'
  | 'ricecake'
  | 'bead'
  | 'smoke'
  | 'star'
  | 'kernel' // 옥수수 알
  | 'ttakji'; // 네모나게 접은 종이 딱지

export type TrailKind = 'none' | 'line' | 'dots' | 'smoke' | 'spark' | 'ink' | 'frost' | 'ember';

export interface BulletLook {
  shape: BulletShape;
  /** 반지름(월드 단위) 기준의 그림 크기 배율. 기본 1 */
  scale?: number;
  /**
   * 색. 아군 탄은 찬 색(옥/청/흰), 적 탄은 더운 색(주홍/감/노랑)만 쓴다 — 이 규칙은 깨지 않는다.
   * 생략하면 진영 기본색.
   */
  color?: Color;
  /** 안쪽 밝은 심 색 */
  core?: Color;
  trail?: TrailKind;
  /** 빛 번짐 세기 0..1 */
  glow?: number;
  /** 초당 회전(rad). 진행 방향 고정이면 0 */
  spin?: number;
}

/** 장판(Zone) 겉모습 */
export type ZoneVisual =
  | 'telegraph' // 순수 전조(피해 없음 → 곧 무언가 온다)
  | 'fire'
  | 'frost'
  | 'poison'
  | 'shock'
  | 'shadow'
  | 'moon'
  | 'wind'
  | 'ink'
  | 'dawn' // 거짓 새벽의 빛
  | 'slam' // 내려찍기 충격
  | 'beam'
  | 'heal'
  | 'web'
  | 'gonu'; // 고누판: 겹친 네모 셋과 그 사이를 잇는 줄, 줄 위를 뛰는 말

/** 아이콘/패 그림. motif 는 src/render/icons 가 제공하는 도안 이름. */
export interface IconSpec {
  motif: string;
  /** 같은 도안의 변주(개수·배치) */
  variant?: number;
  tint?: Color;
}

/** 밤손님(플레이어 캐릭터)·아군 소환물의 자세. 그림 함수에 전달된다. */
export interface CreaturePose {
  /** 누적 시간(초) */
  t: number;
  /** 이동 속도 비율 0..1 (걷기 애니메이션 진폭) */
  move: number;
  /** 조준 각도(rad, 월드 기준). 그림은 왼/오른쪽만 뒤집고 연장만 이 각도로 돈다 */
  aim: number;
  /** -1 왼쪽, 1 오른쪽 */
  facing: 1 | -1;
  /** 회피 진행도 0..1 (0 = 회피 아님) */
  dash: number;
  /** 피격 직후 0..1 로 감쇠 */
  hurt: number;
  /** 쓰러짐 */
  downed: boolean;
  /** 발사 반동 0..1 로 감쇠 */
  recoil: number;
  /** 아군만: 남은 수명(초, 끝없으면 Infinity). 밤손님 그림에는 없다 */
  life?: number;
}

/** 닭 리그의 자세(라이브 드로잉·베이킹 공용) */
export interface ChickenPose {
  anim: Anim;
  /** 해당 동작이 시작된 뒤 흐른 시간(초) */
  t: number;
  facing: 1 | -1;
  /** 피격 번쩍임 0..1 */
  flash?: number;
  /** 울음 모으기 진행도 0..1 (볏과 멱이 부푼다) */
  charge?: number;
}
