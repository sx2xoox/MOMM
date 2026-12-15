/**
 * 함께하기용 보낼 편지함.
 *
 * 월드는 매 틱 "남에게 알려야 할 일"을 여기에 쌓기만 한다. 보내고 비우는 것은 net 쪽 몫이다.
 * 솔로에서는 enabled = false 라 아무것도 쌓이지 않는다.
 *
 *  손님 → 방장: hits · eatenBullets · pickupTakes
 *  방장 → 손님: eatenBullets 가운데 방장의 밤손님이 맞았거나 ctx.clearBullets 로 지운 것 (받은 쪽은 applyEatenBullets)
 *  손님: predictedKills — 이 기기의 타격이 쓰러뜨렸으리라 미리 본 닭 (net 이 복제본을 잠시 감추고 방장의 확인을 기다린다)
 *  주인 → 모두(겉모습): shots · zones · fx
 *  방장 → 손님: enemySpawns · enemyDeaths · enemyShots · enemyZones · strikes · pickupSpawns · pickupGone · flockEvents · propBreaks · fx
 *  주인 → 모두: zoneEnds (일찍 걷은 장판)
 *  방장이 닭의 탄 · 장판을 한꺼번에 걷는 때(우두머리 쓰러짐, 싸움 닫힘)는 따로 싣지 않는다:
 *  손님이 applyEnemyState · applyCombatState 에서 그 때를 보고 다음 틱 머리에 스스로 걷는다 (NetZone.outlive 인 것은 그림만 남긴다)
 */
import type { Anim } from '@/render/look';
import type { Element, FxEvent, HitFrom, KillEvent, LText, PickupKind, SourceRef, StatusId, ZoneShape } from './types';
import type { ZoneVisual } from '@/render/look';

/** 확률·스탯 계산이 끝난 상태이상 */
export interface NetStatus {
  id: StatusId;
  power: number;
  duration: number;
  stacks: number;
}

/** 손님이 판정한 타격. 방장이 저항 → 적용 → 상태이상 → 넉백 → 쓰러짐 순으로 마저 처리한다 */
export interface NetHit {
  enemyId: number;
  /** 치명타·스탯까지 곱한 피해 (닭의 저항은 아직) */
  damage: number;
  element: Element;
  crit: boolean;
  /** 넉백 속도 (무게로 나누기 전) */
  kx: number;
  ky: number;
  statuses: NetStatus[] | null;
  slot: number;
  source: SourceRef;
  /** 막기(guard)에 넘길 "온 자리". 없으면 막기는 from 없이 불린다 */
  from?: HitFrom;
}

/** 투사체 생성 값 전부. 받는 쪽은 겉모습만 만든다(닭의 탄은 받는 쪽이 제 밤손님과의 충돌을 본다) */
export interface NetShot {
  id: number;
  /** team 0: 슬롯 / team 1: 쏜 닭 id */
  ownerId: number;
  proj: string;
  x: number;
  y: number;
  angle: number;
  speed: number;
  life: number;
  damage: number;
  element: Element;
  size: number;
  pierce: number;
  bounce: number;
  args: number[];
  tx: number;
  ty: number;
  seed: number;
  status: NetStatus[] | null;
}

export interface NetZone {
  id: number;
  team: 0 | 1;
  ownerId: number;
  x: number;
  y: number;
  angle: number;
  shape: ZoneShape;
  visual: ZoneVisual;
  color: string | null;
  delay: number;
  duration: number;
  tick: number;
  /** 배율을 다 곱한 피해 (닭의 장판). 밤손님 장판은 겉모습이라 0 */
  damage: number;
  status: NetStatus[] | null;
  follow: boolean;
  grow: number;
  slow: number;
  sweep: boolean;
  attacker: string | null;
  /** 울음의 전조 고리: 다 찼을 때의 반지름. 있으면 받는 쪽이 따라다니는 닭(ownerId)의 crow 로 고리를 키운다 */
  gauge?: number;
  /**
   * 우두머리가 쓰러져도 제 수명대로 꺼지는 닭의 장판(ZoneSpec.outlive). 받는 쪽은 방장과 같게, 걷을 때 이미 깔린 것이면
   * 그림만 남기고 힘을 뺀다. 없으면 false
   */
  outlive?: boolean;
}

export interface NetEnemySpawn {
  id: number;
  /** 닭 정의 id, 우두머리면 우두머리 정의 id */
  defId: string;
  boss: boolean;
  x: number;
  y: number;
  maxHp: number;
  flockId: number;
  rank: number;
  leader: boolean;
  elite: boolean;
  affixes: string[];
  scale: number;
  spawnT: number;
  /** 알이면 깨어날 병아리의 닭 id (defId 와 같다). 받는 쪽은 알의 겉모습으로 세운다 */
  egg?: string;
}

export interface NetEnemyDeath {
  id: number;
  /** 잡은 밤손님 슬롯 (-1 없음) */
  slot: number;
  /** 보상 없이 사라진 경우 null */
  kill: KillEvent | null;
  crowCut: boolean;
}

/** 닭의 근접 판정(돌진·내려찍기·자폭). 받는 쪽이 제 밤손님과 겹치는지 본다 */
export interface NetStrike {
  x: number;
  y: number;
  r: number;
  damage: number;
  status: NetStatus[] | null;
  attackerId: number;
  attacker: string | null;
  /**
   * 돌진·자폭처럼 몸이 무기인 동안: 받는 쪽은 그 닭의 몸통 박치기를 잠시 끈다(같은 몸에 두 번 맞지 않게).
   * r = 0 이면 판정 없는 알림일 뿐이다(자폭의 도화선 동안).
   */
  touchOff?: boolean;
}

export interface NetPickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  value: number;
}

export type NetFlockEvent =
  | { type: 'leaderDown'; flockId: number; usurp: number; x: number; y: number }
  | { type: 'promote'; flockId: number; enemyId: number; maxHp: number; scale: number; affixes: string[] }
  | { type: 'crowCut'; slot: number; x: number; y: number }
  | { type: 'dawn' };

/** 우두머리 체력바가 읽는 값 (방장 → 손님) */
export interface NetBossState {
  phase: number;
  invuln: boolean;
  introT: number;
  bark: LText | null;
  barkT: number;
}

/** 닭 하나의 스냅숏(방장 → 손님). 보간은 net 쪽이 한다. world.snapshotEnemies 가 뜨고 world.applyEnemyState 가 받는다 */
export interface NetEnemyState {
  id: number;
  x: number;
  y: number;
  hp: number;
  anim: Anim;
  facing: 1 | -1;
  crow: number;
  /** 걸려 있는 상태이상 비트 */
  afflicted: number;
  /** 우두머리일 때만 */
  boss: NetBossState | null;
  /** 기절 틈(lockImmune) 남은 초. 0 이면 생략해도 된다 */
  lock?: number;
  /** 머리 위 숫자(EnemyDef.headNumber 가 가리키는 e.data 값). 없으면 생략 */
  head?: number;
  /** 대장닭인가 (승계로 바뀐다). 없으면 그대로 둔다 */
  leader?: boolean;
  /** 공중에 떠 있다 (몸통 박치기가 없다). 없으면 false */
  air?: boolean;
  /** 달아나는 중 (겨눌 수도 닿을 수도 없다). 없으면 false */
  flee?: boolean;
}

/** 아군 하나가 섰다 (부른 기기 → 모두). 받는 쪽은 겉모습과 눈길 끌기 · 탄 막기만 하는 복제본을 세운다 */
export interface NetAllySpawn {
  id: number;
  defId: string;
  /** 부른 밤손님의 자리 */
  ownerId: number;
  x: number;
  y: number;
  life: number;
  hp: number;
}

/** 아군 하나의 스냅숏 (부른 기기 → 모두) */
export interface NetAllyState {
  id: number;
  x: number;
  y: number;
  facing: 1 | -1;
  anim: Anim;
  hp: number;
}

/**
 * 아군의 그림이 읽는 Ally.data 몫 (부른 기기 → 모두). 설 때와 그 값이 바뀔 때만 보낸다.
 * 받는 쪽은 world.applyAllyData 로 그 이름들만 덮어쓴다
 */
export interface NetAllyData {
  id: number;
  data: Record<string, number>;
}

/**
 * 아군의 그림(AllyRig.tether)이 읽는 Ally.data 의 이름. 부른 기기가 이것만 다른 기기에 보낸다 — 두뇌의 셈(타이머 따위)은
 * 보내지 않는다. 새 그림이 다른 이름을 읽으면 여기에 더한다. 한 아군에 ALLY_RIG_DATA_MAX 개까지.
 *  short  연: 짧은 줄 연이면 1 (줄 길이)
 *  c      연: 쫓는 닭의 번호, 없으면 -1 (쫓는 동안 줄이 팽팽하다)
 */
export const ALLY_RIG_DATA: readonly string[] = ['short', 'c'];
export const ALLY_RIG_DATA_MAX = 4;

/** 아군의 data 가운데 그림이 읽는 몫 (없으면 null). 유한한 수만 */
export function allyRigData(data: Readonly<Record<string, number>>): Record<string, number> | null {
  let out: Record<string, number> | null = null;
  let n = 0;
  for (const k of ALLY_RIG_DATA) {
    const v = data[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    (out ??= {})[k] = v;
    if (++n >= ALLY_RIG_DATA_MAX) break;
  }
  return out;
}

/** 밤손님 하나의 스냅숏(주인 기기 → 모두) */
export interface NetPlayerState {
  slot: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aim: number;
  hp: number;
  maxHp: number;
  shield: number;
  alive: boolean;
  downed: boolean;
  revive: number;
  dashT: number;
  iframes: number;
}

export class NetOutbox {
  /** 솔로에서는 꺼 둔다. 켜면 아래 배열들이 차기 시작한다 */
  enabled = false;

  hits: NetHit[] = [];
  eatenBullets: number[] = [];
  pickupTakes: number[] = [];

  shots: NetShot[] = [];
  zones: NetZone[] = [];
  fx: FxEvent[] = [];

  enemySpawns: NetEnemySpawn[] = [];
  enemyDeaths: NetEnemyDeath[] = [];
  enemyShots: NetShot[] = [];
  enemyZones: NetZone[] = [];
  strikes: NetStrike[] = [];
  pickupSpawns: NetPickup[] = [];
  pickupGone: Array<{ id: number; slot: number }> = [];
  flockEvents: NetFlockEvent[] = [];
  /** 부서진 소품 id */
  propBreaks: number[] = [];
  /**
   * 일찍 걷은 장판의 id (ctx.endZone, 걷힌 탄의 낙하 전조). 받는 쪽은 world.endZoneById(id) 를 부른다.
   * 주인 → 모두: 밤손님의 장판은 그 밤손님의 기기가, 닭의 장판은 방장이 보낸다
   */
  zoneEnds: number[] = [];
  /** [손님] 이 기기의 타격으로 쓰러졌으리라 미리 본 닭의 id */
  predictedKills: number[] = [];

  /** 보낸 뒤 부른다 */
  clear(): void {
    this.hits.length = 0;
    this.eatenBullets.length = 0;
    this.pickupTakes.length = 0;
    this.shots.length = 0;
    this.zones.length = 0;
    this.fx.length = 0;
    this.enemySpawns.length = 0;
    this.enemyDeaths.length = 0;
    this.enemyShots.length = 0;
    this.enemyZones.length = 0;
    this.strikes.length = 0;
    this.pickupSpawns.length = 0;
    this.pickupGone.length = 0;
    this.flockEvents.length = 0;
    this.propBreaks.length = 0;
    this.zoneEnds.length = 0;
    this.predictedKills.length = 0;
  }
}
