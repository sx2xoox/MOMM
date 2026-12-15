/**
 * 엔진 안에서만 쓰는 엔티티 꼴. 읽기 모델(types.ts 의 Player/Enemy/…)에 시뮬레이션용 필드를 더한 것.
 * 콘텐츠와 렌더러는 이 파일을 보지 않는다.
 */
import type { Rng } from '@/core/rng';
import type { Anim } from '@/render/look';
import type {
  AffixDef,
  Ally,
  AttackSpec,
  CharacterDef,
  Element,
  Enemy,
  Pickup,
  Player,
  Projectile,
  Prop,
  PropDef,
  Script,
  SourceRef,
  StatMod,
  StatusApply,
  StatusId,
  Zone,
} from './types';
import type { Stats } from './stats';
import type { PlayerCtxImpl } from './ctx';
import type { PlayerBuild } from './build';
import type { BossRun } from './boss';

// 밤손님 몸 크기 (types.ts 의 약속: 몸 12, 피격 5)
export const PLAYER_RADIUS = 12;
export const PLAYER_HURT_RADIUS = 5;
/** 맞은 뒤 무적 시간 */
export const HURT_IFRAMES = 0.6;
/** 총구: 몸 중심에서 조준 방향으로 */
export const MUZZLE_DIST = 18;

export const MAX_HOOK_DEPTH = 6;

// 닭의 행동 상태
export const ST_MOVE = 0;
export const ST_WINDUP = 1;
export const ST_EXEC = 2;
export const ST_RECOVER = 3;
export const ST_CROW = 4;

// 상태이상 비트 (Enemy.afflicted)
export const SB_BURN = 1;
export const SB_POISON = 2;
export const SB_CHILL = 4;
export const SB_FREEZE = 8;
export const SB_SHOCK = 16;
export const SB_CURSE = 32;
export const SB_STUN = 64;
export const SB_SLOW = 128;
/** 상태이상 id 전부 (비트 순서) */
export const STATUS_IDS: readonly StatusId[] = ['burn', 'poison', 'chill', 'freeze', 'shock', 'curse', 'stun', 'slow'];

export interface SimPlayer extends Player {
  stats: Stats;
  rng: Rng;
  charDef: CharacterDef;
  build: PlayerBuild;
  /** 출처별 숫자 기억 (ctx.counter). 판이 끝날 때까지 남는다 */
  counters: Record<string, Record<string, number>>;
  metaMods: StatMod[];
  perks: string[];
  /** 모으기 연장: 직전 틱에 발사를 누르고 있었는가 */
  wasFiring: boolean;
  dashDx: number;
  dashDy: number;
  dashSpeed: number;
  /** 화상·중독 틱 누적 */
  dotAcc: number;
  /** 작은 회복을 모았다가 한 번에 연출 */
  healShown: number;
  statRev: number;
  /** 이번 판에 쓴 되살아나기 횟수 */
  revivesUsed: number;
  /** 마지막으로 나를 때린 닭의 정의 id */
  lastAttacker: string | null;
  /** 장판에서 받은 둔화 (틱마다 다시 걸린다) */
  zoneSlow: number;
  zoneSlowT: number;
  /** 줍는 범위 (스탯에서 옮겨 둔 값) */
  pickupR: number;
  /** 잠깐 드는 보정 (ctx.buff). until = 풀리는 시각(world.time). 길목이 바뀌면 전부 풀린다 */
  buffs: Array<{ id: string; until: number }>;
  /** 무거운 전대(heavyPurse): 지금 'purse' 보정에 건 걸음 −1% 의 수 */
  purseSteps: number;
  /** 한 우물(skillEcho): 기다리는 메아리. at = 재주 칸, id = 그 칸의 재주(바뀌었으면 거른다), t = 남은 시간 */
  echoes: Array<{ at: number; id: string; t: number }>;
  /** 한 우물: cast 없는 재주를 쥐어 'echo' 보정(재주 피해 +60%)을 걸어 두었는가 */
  echoPower: boolean;
}

export interface Flock {
  id: number;
  /** 서열 순 (0 이 가장 높다). 죽은 닭도 남아 있다 */
  members: SimEnemy[];
  /** 이 무리에서 쓰러진 대장의 가장 늦은 대(代). 대장이 하나인 무리에서는 대장이 쓰러진 횟수와 같다 */
  usurps: number;
  /** 다음 대장이 서기까지 남은 시간. 음수 = 예정 없음 */
  promoteT: number;
  alive: number;
}

export interface SimEnemy extends Enemy {
  mass: number;
  /** 배율을 다 곱한 걸음 속도 */
  baseSpeed: number;
  /** 수식어가 주는 피해 배율 (길목 위협 배율과 별개) */
  dmgMul: number;
  /** 이번 틱의 이동 의도 (속도) */
  wantX: number;
  wantY: number;
  /** 돌진·도약의 순간 속도 */
  ix: number;
  iy: number;
  attacks: readonly AttackSpec[] | null;
  cds: number[];
  state: number;
  stateT: number;
  atk: number;
  atkAngle: number;
  atkX: number;
  atkY: number;
  /** 이번 공격에 이미 맞은 밤손님 (슬롯 비트) */
  atkHit: number;
  /** 도약 시작점 */
  fromX: number;
  fromY: number;
  script: Script | null;
  scriptWait: number;
  teleZone: SimZone | null;
  touchCd: number;
  /** 걸려 있는 상태이상 (SB_* 비트) */
  afflicted: number;
  /** 지난 지속 피해 뒤로 흐른 틱 수 */
  burnAcc: number;
  poisonAcc: number;
  chillImmune: number;
  /** 울음에 북돋워진 남은 시간·배율 */
  buffT: number;
  buffMul: number;
  /** 개체마다 다른 위상 (흔들림·엇박) */
  phase: number;
  moveT: number;
  moveA: number;
  moveS: number;
  avoidT: number;
  avoidDir: number;
  sepX: number;
  sepY: number;
  /** 울음을 모으는 중 */
  crowing: boolean;
  crowRate: number;
  crowRadius: number;
  crowDamage: number;
  crowBuff: number;
  /** 울음 끊기 길목의 표적 */
  crier: boolean;
  /** 0 보다 크면 달아나는 중. 0 이 되면 사라진다 */
  fleeT: number;
  affixDefs: AffixDef[];
  bossRun: BossRun | null;
  lastHitSlot: number;
  flock: Flock | null;
  /** 돌고 있는 탄막 무늬 수 */
  emitting: number;
  /** 소환한 닭 수 세기용: 누가 불렀나 */
  summonerId: number;
  /** 이번 틱의 표적 지점 (밤손님, 또는 눈길을 끄는 아군) */
  hasAim: boolean;
  aimX: number;
  aimY: number;
  taunt: SimAlly | null;
  /** 도약 중: 충돌·닿는 피해·거리 두기를 건너뛴다 */
  airborne: boolean;
  /** 직전 틱에 벽이나 소품에 부딪혔다 */
  bumped: boolean;
  /** 낳기로 나온 알: 깨어날 닭의 정의 id 와 남은 시간. 알이 아니면 null · 0 */
  hatchId: string | null;
  hatchT: number;
  /** 기절 틈 표시('resist')를 다시 내기까지 남은 시간 */
  resistT: number;
  /** 스크립트 공격(kind 'script')이 돈 시간. 너무 길면 끊는다 */
  scriptT: number;
  dotT: number;
  /** EnemyCtx.holdAnim: 이 시간 동안은 걷기·서기 대신 animHold 를 보인다 */
  animHold: Anim;
  animHoldT: number;
  /** EnemyCtx.lockFacing: 이 시간 동안은 엔진이 바라보는 쪽을 바꾸지 않는다 */
  faceLockT: number;
  /**
   * 대장의 대(代). 0 = 처음부터 대장이었거나 대장이 아니다(쓰러지면 1대로 친다).
   * 물려받은 대장은 그때까지 쓰러진 가장 늦은 대 + 1. 두 대장(twoLeaders)의 짝은 같은 대다
   */
  leaderGen: number;
}

export interface SimProjectile extends Projectile {
  /** 출발점 (lob), 기준선 위의 위치 (sine) */
  sx: number;
  sy: number;
  bx: number;
  by: number;
  /** 처음 속도 */
  speed0: number;
  /** lob 의 체공 시간 */
  airtime: number;
  /** hitIds 와 짝: 맞힌 때의 age */
  hitAt: number[];
  /** 쏜 출처의 손잡이 (이 기기의 밤손님 탄일 때만) */
  ctx: PlayerCtxImpl | null;
  /** onHit/onCrit 을 부르지 않는다 */
  noProc: boolean;
  /** homing: 쫓는 대상 id, 다음에 다시 찾을 age */
  homeId: number;
  homeAt: number;
  /** 크기 배율이 곱해지기 전의 정의 반지름 대비 배율 */
  size: number;
  /** 맞는 순간의 피해 처리 깃발 (damage.ts 의 F_*) */
  flags: number;
  /** 닭의 탄: damage(기본값)에 곱할 배율 = 길목 위협 × 쏜 닭의 수식어. 밤손님의 탄은 1 */
  scale: number;
  /**
   * 총구에서 나온 탄: 첫 틱에 (ox, oy) → 나온 자리 길도 본다. 쏜 밤손님에게 바싹 붙은 작은 닭은
   * 총구(MUZZLE_DIST) 안쪽에 있어서, 이것이 없으면 곧게 나가는 탄이 영영 맞히지 못한다
   */
  muzzle: boolean;
  ox: number;
  oy: number;
  /** 닭이 던진 탄(lob)의 낙하 전조 원 (lobTell · EnemyShootSpec.tell). 떨어지기 전에 걷히면 함께 걷는다 */
  tell: SimZone | null;
}

export interface SimZone extends Zone {
  damage: number;
  element: Element;
  status: StatusApply[] | null;
  knockback: number;
  tickEvery: number;
  tickAcc: number;
  follow: boolean;
  grow: number;
  pull: number;
  slow: number;
  source: SourceRef;
  ctx: PlayerCtxImpl | null;
  noProc: boolean;
  /** 한 번 터지는 장판이 이미 터졌는가 */
  burst: boolean;
  /** 터진 뒤 연출만 남기는 시간 */
  linger: number;
  /** 이미 훑고 지나간 밤손님 (슬롯 비트). 거짓 새벽의 고리 */
  swept: number;
  sweep: boolean;
  /** 당김·둔화 적용 누적 */
  fieldAcc: number;
  /** 따라다닐 닭 (team 1, follow) */
  anchor: SimEnemy | null;
  /** 닭 장판의 가해자 정의 id */
  attacker: string | null;
  /**
   * 울음의 전조 고리: 다 찼을 때의 반지름(0 = 아님). 이 값이 있으면 시간 대신 따라다니는 닭의 울음 게이지가
   * 고리의 크기와 차오름을 정한다 — 닭이 굳어 있는 동안에도, 손님 기기에서도 게이지와 어긋나지 않는다.
   */
  gauge: number;
  /** 게이지를 한 번이라도 읽었는가 (손님: 첫 스냅숏이 오기 전에 고리를 걷지 않는다) */
  gaugeSeen: boolean;
  /** 닭이 던진 탄의 낙하 전조(lobTell): 우두머리의 단계가 바뀌어도 걷지 않는다 — 날아가는 탄은 그래도 떨어진다 */
  lobTell: boolean;
  /**
   * 터진 소품이 남긴 닭의 장판(burst.zone.enemyDamage): 닭도 틱마다 이만큼 맞는다(길목의 닭 체력 배율을 곱한 값).
   * 방장에서만 친다. 쓰러진 닭은 envSlot 의 밤손님(소품을 부순 이)이 잡은 것으로 친다
   */
  envDamage: number;
  envSlot: number;
  envSource: SourceRef | null;
}

export interface SimPickup extends Pickup {
  vx: number;
  vy: number;
  /** 끌려오는 속도 */
  pull: number;
}

export interface SimAlly extends Ally {
  ctx: PlayerCtxImpl;
  noProc: boolean;
}

export interface SimProp extends Prop {
  def: PropDef;
  rect: boolean;
  destructible: boolean;
}
