/**
 * 첫닭 — 시뮬레이션 · 콘텐츠 규격
 *
 * 이 파일은 "약속"이다. 연장·재주·패·닭·우두머리 파일은 전부 여기 타입만 보고 쓴다.
 *  A. 공통 값 (원소, 스탯, 상태이상)
 *  B. 월드 읽기 모델 (렌더러·콘텐츠가 읽는 엔티티)
 *  C. 콘텐츠가 호출하는 API (PlayerCtx / EnemyCtx / BossCtx)
 *  D. 콘텐츠 정의 (…Def)
 *  E. 판 진행 (RunState, 길목, 고르기)
 *
 * 권한 규칙(멀티플레이의 뼈대, 솔로도 같은 코드로 돈다):
 *  - 밤손님(Player)과 그가 만든 것(투사체·장판·아군)은 그 손님의 기기가 시뮬레이션한다.
 *  - 닭(Enemy)·닭의 탄·줍는 것·판 진행은 방장(host)이 시뮬레이션한다. 솔로 = 혼자 있는 방장.
 *  - 내 탄이 닭에 맞았는지는 내가 판정해 방장에게 알린다. 닭의 탄이 나에게 맞았는지도 내가 판정한다.
 *  - 그래서 콘텐츠는 엔티티를 직접 고치지 말고 ctx 의 메서드를 쓴다. ctx 가 권한에 맞게 처리한다.
 *  - 복제본에서도 도는 코드(ProjectileDef.update, MotionSpec)는 결정적이어야 한다: 난수는 p.seed 에서만.
 */
import type { Rng } from '@/core/rng';
import type { InputFrame } from '@/input/types';
import type { Anim, BulletLook, ChickenLook, Color, IconSpec, ZoneVisual } from '@/render/look';

// ─────────────────────────────────────────────────────────────────────────────
// A. 공통 값
// ─────────────────────────────────────────────────────────────────────────────

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;

/** 화면에 나오는 모든 글. ko 는 필수, 다른 말은 나중에 채운다. */
export interface LText {
  ko: string;
  en?: string;
}

/** 피해의 기운 */
export type Element = 'phys' | 'fire' | 'frost' | 'shock' | 'poison' | 'shadow' | 'moon' | 'wind';

/** 패의 끗(계열). 같은 끗을 모으면 족보가 난다. */
export type Suit = 'fire' | 'frost' | 'shock' | 'poison' | 'shadow' | 'moon' | 'wind' | 'luck';

/** 패의 급. 화투의 피·띠·끗·광에서 왔다. 피가 가장 흔하고 광이 가장 귀하다. */
export type CardRank = 'pi' | 'tti' | 'kkut' | 'gwang';

/**
 * 상태이상.
 *  burn   화상: power = 초당 피해. 다시 걸면 더 센 쪽으로 갱신.
 *  poison 중독: power = 중첩 하나의 초당 피해. 중첩이 쌓인다(최대 20).
 *  chill  서리: power = 한 번에 쌓이는 냉기(0..1). 1 이 차면 freeze 로 바뀐다.
 *  freeze 빙결: 움직이지 못한다. 풀린 뒤 잠시 서리에 면역.
 *  shock  감전: power = 연쇄 피해 비율. 맞을 때마다 가까운 닭에게 번진다(남은 횟수 = stacks).
 *  curse  저주: power = 받는 피해 증가 비율.
 *  stun   기절: 행동 불가. 우두머리는 시간이 크게 줄어든다.
 *  slow   둔화: power = 속도 감소 비율.
 */
export type StatusId = 'burn' | 'poison' | 'chill' | 'freeze' | 'shock' | 'curse' | 'stun' | 'slow';

export interface StatusApply {
  id: StatusId;
  power: number;
  /** 초 */
  duration: number;
  /** 걸릴 확률 0..1 (기본 1). statusChance 스탯이 더해진다 */
  chance?: number;
  /** 한 번에 쌓는 중첩 수 (poison, shock) */
  stacks?: number;
}

/**
 * 스탯. 최종값 = (기본 + Σadd) × (1 + Σpct) × Πmult
 * 기본값은 BASE_STATS 참고. 캐릭터가 일부를 덮어쓴다.
 */
export type StatId =
  | 'maxHp'
  | 'regen' // 초당 회복
  | 'armor' // 받는 피해에서 빼는 고정값 (최소 1은 들어온다)
  | 'evade' // 피해를 완전히 흘릴 확률 0..0.6
  | 'moveSpeed' // 월드 단위/초
  | 'damage' // 모든 피해 배율 (기본 1)
  | 'fireRate' // 연장 연사 배율 (기본 1)
  | 'critChance' // 0..1
  | 'critMult' // 치명타 배율 (기본 1.5)
  | 'projSpeed' // 투사체 속도 배율 (기본 1)
  | 'range' // 사거리·수명 배율 (기본 1)
  | 'area' // 범위 배율 (기본 1)
  | 'duration' // 장판·소환·상태이상 지속 배율 (기본 1)
  | 'pierce' // 추가 관통 수 (기본 0)
  | 'multishot' // 추가 발사 수 (기본 0)
  | 'bounce' // 추가 튕김 수 (기본 0)
  | 'knockback' // 밀어내기 배율 (기본 1)
  | 'skillPower' // 재주 피해 배율 (기본 1)
  | 'skillHaste' // 재주 재사용 가속. 쿨다운 = 기본 / (1 + haste)
  | 'statusPower' // 상태이상 위력 배율 (기본 1)
  | 'statusChance' // 상태이상 확률 가산 (기본 0)
  | 'pickupRadius' // 줍는 범위 (월드 단위)
  | 'luck' // 운 (기본 0). 귀한 패, 떨어지는 물건
  | 'xpGain' // 낟알 배율 (기본 1)
  | 'coinGain' // 엽전 배율 (기본 1)
  | 'dashCharges' // 회피 횟수 가산 (기본 0, 캐릭터 값에 더해진다)
  | 'dashCooldown' // 회피 재충전 배율 (기본 1, 작을수록 빠르다)
  | 'lifesteal' // 준 피해 중 회복 비율 0..1
  | 'thorns' // 맞았을 때 되돌려주는 피해
  | 'revives' // 이번 판에 남은 되살아나기 횟수
  | 'rerolls' // 다시 뽑기 횟수
  | 'banishes' // 치우기 횟수
  | 'skillSlots' // 재주 칸 가산 (기본 0, 칸 수 = 4 + 값)
  | 'dmgPhys'
  | 'dmgFire'
  | 'dmgFrost'
  | 'dmgShock'
  | 'dmgPoison'
  | 'dmgShadow'
  | 'dmgMoon'
  | 'dmgWind' // 기운별 피해 배율 (기본 1)
  | 'dmgVsLeader' // 대장닭·우두머리에게 주는 피해 배율 (기본 1)
  | 'dmgVsAfflicted'; // 상태이상에 걸린 닭에게 주는 피해 배율 (기본 1)

export interface StatMod {
  stat: StatId;
  /** 고정 가산 */
  add?: number;
  /** 비율 가산. 0.1 = +10% (같은 스탯의 pct 끼리는 더한다) */
  pct?: number;
  /** 곱연산. 1.2 = ×1.2 (드물게만 쓴다) */
  mult?: number;
}

export const BASE_STATS: Readonly<Record<StatId, number>> = Object.freeze({
  maxHp: 100,
  regen: 0,
  armor: 0,
  evade: 0,
  moveSpeed: 190,
  damage: 1,
  fireRate: 1,
  critChance: 0.05,
  critMult: 1.5,
  projSpeed: 1,
  range: 1,
  area: 1,
  duration: 1,
  pierce: 0,
  multishot: 0,
  bounce: 0,
  knockback: 1,
  skillPower: 1,
  skillHaste: 0,
  statusPower: 1,
  statusChance: 0,
  pickupRadius: 70,
  luck: 0,
  xpGain: 1,
  coinGain: 1,
  dashCharges: 0,
  dashCooldown: 1,
  lifesteal: 0,
  thorns: 0,
  revives: 0,
  rerolls: 1,
  banishes: 0,
  skillSlots: 0,
  dmgPhys: 1,
  dmgFire: 1,
  dmgFrost: 1,
  dmgShock: 1,
  dmgPoison: 1,
  dmgShadow: 1,
  dmgMoon: 1,
  dmgWind: 1,
  dmgVsLeader: 1,
  dmgVsAfflicted: 1,
});

/** 스탯 묶음. 출처(source)별로 보정치를 넣고 뺀다. */
export interface StatSheet {
  get(id: StatId): number;
  /** 같은 source 로 다시 부르면 이전 것을 덮어쓴다 */
  setMods(source: string, mods: readonly StatMod[]): void;
  clearMods(source: string): void;
  /** 기본값 덮어쓰기 (캐릭터) */
  setBase(id: StatId, value: number): void;
}

/** 무엇이 일으킨 일인지. 통계·패 효과 분기·피해 기록에 쓴다. */
export interface SourceRef {
  kind: 'weapon' | 'skill' | 'card' | 'set' | 'char' | 'ally' | 'status' | 'env';
  id: string;
}

export type Team = 0 | 1; // 0 = 밤손님, 1 = 닭

// ─────────────────────────────────────────────────────────────────────────────
// B. 월드 읽기 모델
// ─────────────────────────────────────────────────────────────────────────────

/** 모든 움직이는 것의 공통 필드. px/py 는 직전 틱 위치(렌더 보간용). */
export interface Body {
  id: number;
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  radius: number;
}

export interface WeaponInstance {
  defId: string;
  /** 1..5 */
  level: number;
  awakened: boolean;
  /** 다음 발사까지 남은 시간(초) */
  cd: number;
  /** 모으기 연장: 0..1 */
  charge: number;
  /** 이번 길목에서 쏜 횟수 */
  shots: number;
}

export interface SkillInstance {
  defId: string;
  /** 1..5 */
  level: number;
  awakened: boolean;
  cd: number;
  /** HUD 표시용 총 쿨다운 */
  maxCd: number;
}

export interface CardStack {
  defId: string;
  stacks: number;
}

export interface PlayerStatus {
  id: 'burn' | 'poison' | 'slow' | 'curse';
  power: number;
  t: number;
}

export interface Player extends Body {
  /** 자리 번호 0..3 */
  slot: number;
  /** 이 기기가 시뮬레이션하는 밤손님인가 */
  local: boolean;
  name: string;
  charId: string;
  /** 피격 판정 반지름. 몸(radius)보다 작다 — 스치는 탄은 봐준다 */
  hurtRadius: number;
  aim: number;
  aimDist: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  /** 체력보다 먼저 깎이는 보호막 */
  shield: number;
  alive: boolean;
  /** 함께하기에서 쓰러진 상태. 동료가 부축하면 일어난다 */
  downed: boolean;
  /** 부축 진행도 0..1 */
  revive: number;
  /** 남은 무적 시간(초) */
  iframes: number;
  /** 회피 중이면 남은 시간(초), 아니면 0 */
  dashT: number;
  dashCharges: number;
  dashMax: number;
  /** 다음 회피 충전까지 0..1 */
  dashRecharge: number;
  /** 렌더용: 피격 직후 1 → 0, 발사 반동 1 → 0, 이동 진폭 0..1 */
  hurtT: number;
  recoil: number;
  moveAmt: number;
  level: number;
  stats: StatSheet;
  weapon: WeaponInstance;
  skills: SkillInstance[];
  cards: CardStack[];
  /** 완성한 족보 id */
  sets: string[];
  /** 고유 재주 쿨다운 */
  activeCd: number;
  activeMaxCd: number;
  statuses: PlayerStatus[];
  coins: number;
  /** 이번 판 기록 */
  kills: number;
  damageDealt: number;
  damageTaken: number;
  /**
   * 콘텐츠가 쓰고 HUD 가 그리는 작은 눈금(여우 꼬리 점, 범 일격 눈금, 부싯돌 열기…). key 는 출처가 정한다.
   * PlayerCtx.gauge 로만 쓴다. 출처를 내려놓으면 함께 지워진다(setMods 와 같은 수명).
   */
  gauges: Record<string, PlayerGauge>;
  input: InputFrame;
}

/** Player.gauges 한 칸. pips = 점 value 개(최대 max), bar = 막대 value/max */
export interface PlayerGauge {
  value: number;
  max: number;
  style: 'pips' | 'bar';
}

export interface EnemyStatus {
  /** 남은 시간(초). 0 이하면 없음 */
  t: number;
  power: number;
  stacks: number;
  /** 건 사람(슬롯). 처치 기여 계산용 */
  by: number;
}

export interface BossState {
  defId: string;
  /** 0 부터 */
  phase: number;
  phaseT: number;
  /** 단계 전환 연출 중 등 피해를 받지 않는 상태 */
  invuln: boolean;
  /** 체력바 위 한 줄 대사 (없으면 null) */
  bark: LText | null;
  barkT: number;
  /** 등장 연출 남은 시간 */
  introT: number;
  /** 단계 경계(체력 비율, 내림차순). 체력바 눈금 */
  thresholds: number[];
}

export interface Enemy extends Body {
  defId: string;
  def: EnemyDef;
  /** 넉백 속도 (이동 속도와 별개로 감쇠) */
  kx: number;
  ky: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  anim: Anim;
  animT: number;
  /** 속한 무리. -1 = 무리 없음 */
  flockId: number;
  /** 무리 안 서열. 0 이 가장 높다 */
  rank: number;
  /** 지금 대장닭인가 */
  leader: boolean;
  /** 대장 자리를 물려받은 횟수 */
  promotions: number;
  affixes: string[];
  elite: boolean;
  boss: BossState | null;
  statuses: Partial<Record<StatusId, EnemyStatus>>;
  /** 노리는 밤손님 슬롯 (-1 없음) */
  targetId: number;
  /** 등장 연출 남은 시간(초). 0보다 크면 무해·무적 */
  spawnT: number;
  /** 울음 게이지 0..1. 1 이 되면 운다 */
  crow: number;
  /** 피격 번쩍임 남은 시간 */
  flashT: number;
  /**
   * 지속 피해(화상·독)의 틱에 맞은 뒤 남은 시간. 틱은 flashT 를 켜지 않는다 — 불붙은 무리가 쉴 새 없이 번쩍이지 않게.
   * 렌더는 큰 닭에만 아주 옅게 비춘다
   */
  dotT?: number;
  /**
   * 우두머리·정예의 기절·빙결 내성 남은 시간(초). 0 = 없음.
   * 기절·빙결이 풀리면 2초가 잡히고, 그동안 새 기절·빙결은 'resist' 연출만 내고 걸리지 않는다.
   */
  lockImmune: number;
  scale: number;
  /** 날아다님(장애물 무시) */
  flying: boolean;
  dead: boolean;
  /** false = 손님 쪽 복제본 (위치는 방장이 보내준 값) */
  auth: boolean;
  /** 스크립트용 임시 숫자 */
  data: Record<string, number>;
}

export interface Projectile extends Body {
  defId: string;
  def: ProjectileDef;
  team: Team;
  /** team 0: 밤손님 슬롯 / team 1: 쏜 닭의 id (-1 = 환경) */
  ownerId: number;
  /** 이 기기가 충돌·피해를 판정하는가 (false = 겉모습만) */
  auth: boolean;
  angle: number;
  speed: number;
  /** 남은 수명(초) */
  life: number;
  age: number;
  /** 스탯이 이미 적용된 피해량 */
  damage: number;
  element: Element;
  knockback: number;
  pierce: number;
  bounce: number;
  /** 포물선 높이(그림자와 떨어져 보인다). 0 = 땅 */
  z: number;
  status: StatusApply[] | null;
  source: SourceRef;
  /** 정의마다 자유롭게 쓰는 숫자(최대 4개). 네트워크로 복제된다 */
  args: number[];
  /** 이 탄만의 결정적 난수 씨앗 */
  seed: number;
  /** 최근에 맞힌 대상 id (같은 대상 연속 타격 방지) */
  hitIds: number[];
  /** lob: 떨어질 자리 */
  tx: number;
  ty: number;
  dead: boolean;
}

export type ZoneShape =
  | { kind: 'circle'; r: number }
  | { kind: 'ring'; r: number; width: number }
  | { kind: 'rect'; w: number; h: number }
  | { kind: 'cone'; r: number; arc: number }
  | { kind: 'line'; len: number; width: number };

export interface Zone {
  id: number;
  team: Team;
  ownerId: number;
  auth: boolean;
  x: number;
  y: number;
  angle: number;
  shape: ZoneShape;
  visual: ZoneVisual;
  color: Color | null;
  /** 생성 후 흐른 시간 */
  age: number;
  /** 전조 시간. age < delay 동안은 예고만 */
  delay: number;
  /** 활성 시간. 0 = delay 직후 한 번 터지고 끝 */
  duration: number;
  /** 0..1 연출용 (터지는 순간 1 → 0) */
  pulse: number;
  dead: boolean;
}

export type PickupKind =
  | 'xp' // 낟알
  | 'coin' // 엽전
  | 'heal' // 홍시
  | 'magnet' // 엿: 낟알을 전부 끌어온다
  | 'bomb' // 폭죽: 화면의 닭에게 피해
  | 'chest' // 보따리: 패 고르기
  | 'egg' // 황금알
  | 'feather'; // 깃털(메타 재화)

export interface Pickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  px: number;
  py: number;
  value: number;
  age: number;
  /** 끌려오는 중인 밤손님 슬롯 (-1 없음) */
  towardId: number;
  dead: boolean;
}

export interface Ally extends Body {
  defId: string;
  def: AllyDef;
  ownerId: number;
  auth: boolean;
  facing: 1 | -1;
  anim: Anim;
  animT: number;
  /** 남은 수명(초). Infinity 가능 */
  life: number;
  hp: number;
  data: Record<string, number>;
  dead: boolean;
}

/** 싸움터의 고정물. 장독, 짚더미, 울타리 기둥… */
export interface Prop {
  id: number;
  defId: string;
  x: number;
  y: number;
  /** 원형이면 r, 사각이면 w/h */
  r: number;
  w: number;
  h: number;
  solid: boolean;
  /** 부서지는 물건의 남은 체력. 안 부서지면 Infinity */
  hp: number;
  /** 흔들림 연출 0..1 */
  shake: number;
  dead: boolean;
}

export interface Arena {
  biomeId: string;
  /** 원점 중심 직사각형. 벽은 x ∈ [-w/2, w/2], y ∈ [-h/2, h/2] */
  w: number;
  h: number;
  /** 바닥 무늬·소품 배치용 씨앗 (렌더러가 쓴다) */
  seed: number;
  /** 바닥 그림 종류 (BiomeDef.ground) */
  ground: string;
}

/**
 * 연출 이벤트. 시뮬레이션은 화면·소리를 모른다 — 이걸 쌓아 두면 렌더러와 소리꾼이 가져간다.
 * kind 는 src/render/fx 에 등록된 이름. 기본 목록은 CORE_FX.
 */
export interface FxEvent {
  kind: string;
  x: number;
  y: number;
  /** 각도(rad) */
  a?: number;
  /** 크기 배율 */
  s?: number;
  /** 숫자(피해량 등) */
  n?: number;
  /** 색 */
  c?: Color;
  /** 글 */
  str?: string;
  /** 관련 엔티티 id */
  id?: number;
}

/** 엔진이 스스로 내는 연출 이름. 콘텐츠도 자유롭게 쓴다. 새 연출은 src/render/fx 에 등록. */
export const CORE_FX = [
  'muzzle', // 발사 섬광. a = 각도
  'hit', // 탄이 닭에 맞음. n = 피해
  'crit', // 치명타. n = 피해
  'kill', // 닭 쓰러짐 (깃털이 날린다). s = 크기
  'killBig', // 정예·대장닭
  'explode', // 폭발. s = 반지름. n = 0 이면 바닥에 그을음을 남기지 않는다 (잦은 작은 터짐)
  'wallHit',
  'dash',
  'dashEnd',
  'hurt', // 밤손님이 맞음
  'heal',
  'shieldBreak',
  'downed',
  'revive',
  'pickupXp',
  'pickupCoin',
  'pickupItem',
  'levelUp',
  'spawnPoof', // 닭 등장
  'leaderDown', // 대장닭 쓰러짐 → 무리가 흩어진다
  'promote', // 다음 서열이 대장이 됨
  'crowCharge', // 울음을 모으기 시작
  'crowRelease', // 울었다 (거짓 새벽)
  'crowCut', // 울음을 끊었다
  'statusBurn',
  'statusFrost',
  'statusFreeze',
  'statusShock',
  'statusPoison',
  'statusCurse',
  'resist', // 기절·빙결을 버텼다(우두머리·정예의 기절 틈). s = 크기, id = 닭
  'chain', // 감전 연쇄. x,y → a 방향 s 거리
  'propBreak',
  'chest',
  'bossIntro',
  'bossPhase',
  'bossDeath',
  'objective', // 길목 목표 달성
  'text', // 떠오르는 글자. str · s = 크기 배율(기본 1, 0.6~2.2) · c = 색 · id = 따라다닐 밤손님의 자리
  'shake', // 화면 흔들림. s = 세기
  'flash', // 화면 번쩍. c = 색, s = 세기
  'feathers', // 깃털만 흩날림. n = 개수
  'shell', // 알껍데기 파편
  'dust',
  'ring', // 퍼지는 고리. s = 반지름, c = 색
  'slash', // 근접 베기 호. a = 각도, s = 반지름
  'beam', // 순간 광선. a = 각도, s = 길이, c = 색
  'spark',
  'ink', // 먹물 튐
  'ember', // 불티. a = 날아갈 쪽(없으면 제자리에서 피어오른다)
  'snow',
  'leaf',
  'sfx', // 소리만. str = 소리 이름
] as const;
export type CoreFx = (typeof CORE_FX)[number];

export type ObjectiveKind =
  | 'purge' // 섬멸: 무리를 정해진 수만큼 잡는다
  | 'survive' // 버티기: 정해진 시간을 버틴다
  | 'silence' // 울음 끊기: 울음닭들이 다 울기 전에 잡는다
  | 'hunt' // 사냥: 이름 있는 정예를 잡는다
  | 'boss';

export interface CombatState {
  objective: ObjectiveKind;
  /** 목표 진행도 0..1 */
  progress: number;
  /** HUD 에 보일 현재값/목표값 (survive 는 남은 초) */
  count: number;
  goal: number;
  /** 이 길목에서 흐른 시간 */
  time: number;
  /** 목표 달성 후 정리 시간 중 */
  cleared: boolean;
  /** 싸움터 전체 울음 게이지 0..1 (silence 목표·일부 우두머리). 1 이면 거짓 새벽 */
  dawn: number;
  /** 등장해 있는 우두머리의 Enemy id (-1 없음) */
  bossId: number;
  /** 살아있는 무리 수 */
  flocks: number;
}

/** 렌더러·콘텐츠가 읽는 월드. 직접 고치지 말 것. */
export interface WorldView {
  readonly time: number;
  readonly tick: number;
  readonly isHost: boolean;
  readonly arena: Arena;
  readonly players: readonly Player[];
  readonly enemies: readonly Enemy[];
  readonly projectiles: readonly Projectile[];
  readonly zones: readonly Zone[];
  readonly pickups: readonly Pickup[];
  readonly allies: readonly Ally[];
  readonly props: readonly Prop[];
  readonly combat: CombatState;
  /** 이번 프레임에 쌓인 연출. 소비자가 length = 0 으로 비운다 */
  readonly fx: FxEvent[];
  /** 이 기기의 밤손님 */
  localPlayer(): Player;
  getEnemy(id: number): Enemy | null;
  getPlayer(slot: number): Player | null;
  /** 원 안의 닭을 out 에 담아 돌려준다 (out 은 비워서 재사용) */
  enemiesInCircle(x: number, y: number, r: number, out?: Enemy[]): Enemy[];
  nearestEnemy(x: number, y: number, maxDist?: number, filter?: (e: Enemy) => boolean): Enemy | null;
  /** 장애물·벽에 막히는가 */
  blocked(x: number, y: number, r: number): boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// C. 콘텐츠가 호출하는 API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 투사체 움직임 기본형. 여기 없는 움직임만 ProjectileDef.update 로 직접 쓴다.
 *  linear    곧게
 *  accel     가속/감속. accel = 속도 변화/초
 *  curve     휜다. turn = rad/초 (args[0] 이 있으면 그 값을 쓴다 → 좌우 번갈아 휘게 할 때)
 *  sine      진행 방향 좌우로 물결. amp = 폭, freq = 초당 횟수
 *  homing    가장 가까운 상대 쪽으로 turn rad/초 만큼 돈다. delay 초 뒤부터
 *  lob       포물선으로 던진다. airtime 초 뒤 (tx,ty) 에 떨어지며 onExpire. 날아가는 동안은 맞지 않는다
 *  orbit     주인 둘레를 돈다. args[0] = 시작 각도
 *  boomerang out 초 날아간 뒤 주인에게 돌아온다
 *  hang      hold 초 멈췄다가 then 속도로 다시 간다
 *  drag      감속해서 멈춘다 (지뢰·알). 수명이 다할 때까지 남는다
 */
export type MotionSpec =
  | { kind: 'linear' }
  | { kind: 'accel'; accel: number; min?: number; max?: number }
  | { kind: 'curve'; turn: number }
  | { kind: 'sine'; amp: number; freq: number }
  | { kind: 'homing'; turn: number; delay?: number; range?: number }
  | { kind: 'lob'; airtime: number }
  | { kind: 'orbit'; radius: number; angVel: number }
  | { kind: 'boomerang'; out: number }
  | { kind: 'hang'; hold: number; then: number }
  | { kind: 'drag'; drag: number };

/** 밤손님 쪽 발사 주문. 숫자는 전부 "스탯 적용 전" 기본값으로 쓴다. */
export interface ShootSpec {
  /** ProjectileDef id */
  proj: string;
  /** 기본: 총구(몸에서 조준 방향으로 조금 앞) */
  x?: number;
  y?: number;
  angle: number;
  speed: number;
  damage: number;
  element?: Element;
  /** 날아가는 거리. life 와 둘 중 하나만. 둘 다 없으면 480 */
  range?: number;
  /** 수명(초) */
  life?: number;
  pierce?: number;
  bounce?: number;
  knockback?: number;
  /** 탄 반지름 배율 */
  size?: number;
  status?: StatusApply[];
  args?: number[];
  /** lob 의 낙하 지점 */
  tx?: number;
  ty?: number;
  /** true 면 스탯(피해·속도·사거리·관통)을 적용하지 않는다 */
  raw?: boolean;
  /** 엔진이 채운다: 이 발사의 출처. modifyShot 훅이 "연장으로 쏜 것만" 같은 갈래를 탈 때 읽는다 */
  source?: SourceRef;
}

/** 한 번에 여러 발. multishot 스탯이 count 에 더해진다. */
export interface VolleySpec extends ShootSpec {
  /** 기본 발사 수 (기본 1) */
  count?: number;
  /** 부채꼴 전체 각도(rad). 0 이면 나란히 */
  spread?: number;
  /** 무작위 흩어짐(rad) */
  jitter?: number;
  /** multishot 스탯을 무시 */
  fixedCount?: boolean;
}

export interface HitSpec {
  /** 스탯 적용 전 기본 피해 */
  damage: number;
  element?: Element;
  knockback?: number;
  /** 넉백 방향. 생략 시 밤손님 → 대상 */
  dirX?: number;
  dirY?: number;
  status?: StatusApply[];
  /** true: 스탯·치명타를 적용하지 않고 그대로 준다 */
  raw?: boolean;
  /** true: onHit/onCrit 을 부르지 않는다. 패·족보 효과가 낸 피해는 엔진이 자동으로 true 로 둔다(무한 연쇄 방지) */
  noProc?: boolean;
  /** 치명타 확률 가산 */
  critAdd?: number;
  /** 엔진이 채운다: 이 피해의 출처. modifyHit 훅이 읽는다 */
  source?: SourceRef;
}

export interface ZoneSpec {
  x: number;
  y: number;
  angle?: number;
  shape: ZoneShape;
  visual: ZoneVisual;
  color?: Color;
  /** 전조 시간(초). 닭의 장판은 최소 0.45 를 지킨다 — 엔진이 강제한다 */
  delay?: number;
  /** 활성 시간(초). 0 = 전조 뒤 한 번 터짐 */
  duration: number;
  /** 피해 간격(초). 기본 0.5 */
  tick?: number;
  /** 틱당 기본 피해 */
  damage: number;
  element?: Element;
  status?: StatusApply[];
  knockback?: number;
  /** 주인을 따라다닌다 */
  follow?: boolean;
  /** 초당 반지름 변화 (circle/ring) */
  grow?: number;
  /** 중심으로 당기는 힘(+), 미는 힘(−). 닭에게만 */
  pull?: number;
  /** 안에 있는 상대의 속도 감소 비율 */
  slow?: number;
  /** area/duration 스탯 미적용 */
  raw?: boolean;
  /**
   * 닭의 장판만: 우두머리가 쓰러져도 걷히지 않고 제 수명대로 꺼진다(그림만 남는다: 피해 · 둔화 · 밀기는 그때 멎는다).
   * 전조 중이던 것은 그래도 걷힌다. 우두머리의 단계가 바뀔 때는 여느 장판과 같다
   */
  outlive?: boolean;
}

export interface FxOpts {
  a?: number;
  s?: number;
  n?: number;
  c?: Color;
  str?: string;
  id?: number;
}

/**
 * 막기(guard)에 넘어가는, 피해가 어디서 왔는가. x,y = 탄·범위의 중심(때린 자리), dir = 날아온 방향(rad, 진행 방향).
 * 탄이면 탄의 자리와 진행 방향, 범위 피해면 범위 중심과 중심 → 닭 방향, 그 밖에는 때린 밤손님 → 닭 방향.
 */
export interface HitFrom {
  x: number;
  y: number;
  dir: number;
}

/** 훅에 전달되는 사건들 */
export interface FireEvent {
  /** 쏜 각도 */
  angle: number;
  /** 이번 길목 누적 발사 횟수 (n 번째 발) */
  shot: number;
  x: number;
  y: number;
}
export interface HitEvent {
  target: Enemy;
  /** 실제로 들어간 피해 */
  damage: number;
  crit: boolean;
  /** 이 타격으로 쓰러졌는가 (손님 쪽에서는 예측값) */
  killed: boolean;
  element: Element;
  source: SourceRef;
  x: number;
  y: number;
}
export interface KillEvent {
  /** 쓰러진 닭의 정의 id */
  defId: string;
  /** 쓰러진 닭의 번호 (이미 쓰러졌으므로 world.getEnemy 로는 찾지 못한다) */
  enemyId: number;
  /** 속해 있던 무리. -1 = 무리 없음. 남은 무리는 Enemy.flockId 가 이 값인 닭들이다 */
  flockId: number;
  x: number;
  y: number;
  elite: boolean;
  leader: boolean;
  boss: boolean;
  /** 대장닭이었다면 그 무리에서 몇 대째 대장인가 (1부터: 처음 선 대장이 1, 물려받은 닭이 2 …. twoLeaders 로 함께 선 두 대장은 같은 대). 아니면 0 */
  usurp: number;
  maxHp: number;
  source: SourceRef;
  /** 쓰러질 때 걸려 있던 상태이상 */
  statuses: StatusId[];
  /** 깨지기 전의 알(낳기 공격)이 깨졌다. defId 는 그 알에서 나올 닭의 id 다 */
  egg?: boolean;
}
/**
 * 밤손님이 무엇에 맞았는가.
 *  touch 닭의 몸 · bullet 닭의 탄 · zone 닭의 장판 · strike 돌진·내려찍기·자폭 같은 한 방
 *  dawn 거짓 새벽(다 모인 울음) · env 그 밖
 */
export type HurtKind = 'touch' | 'bullet' | 'zone' | 'strike' | 'dawn' | 'env';

export interface HurtEvent {
  /** 실제로 받은 피해 */
  damage: number;
  kind: HurtKind;
  /** 가해 닭 id (-1 = 환경) */
  attackerId: number;
  x: number;
  y: number;
  /** 이 피해로 쓰러졌는가 */
  lethal: boolean;
}

/**
 * 밤손님 쪽 콘텐츠(연장·재주·패·족보·캐릭터)가 받는 손잡이.
 * 항상 "이 기기의 밤손님" 것이다. 남의 밤손님에 대해서는 훅이 돌지 않는다.
 */
export interface PlayerCtx {
  readonly world: WorldView;
  readonly player: Player;
  /** 이 효과의 출처 */
  readonly source: SourceRef;
  /** 패면 겹친 장수, 재주·연장이면 단계, 그 외 1 */
  readonly level: number;
  /** 각성했는가 (연장·재주) */
  readonly awakened: boolean;
  readonly rng: Rng;
  readonly time: number;
  readonly dt: number;
  /** 지금 경 (1부터) */
  readonly act: number;
  /** 지금 길목의 닭 체력 배율 (경·깊이·인원). 고정 피해를 닭의 체력에 맞춰 키울 때 읽는다 */
  readonly hpMul: number;
  /**
   * 고정 수치가 기준으로 삼는 체력 배율 (scaling.ts flatBaseHp). hpMul ÷ baseHpMul 은 닭이 설계(cards.md §1)보다
   * 더 질겨진 몫이다: 깊이 · 변덕 · 인원 · 길목, 그리고 경 곡선이 설계보다 가파른 몫. 패의 lv 가 이것으로 나눈다
   */
  readonly baseHpMul: number;
  /**
   * 한 우물(skillEcho)의 메아리로 다시 나간 cast 안에서만 true.
   * 메아리 안에서는 refund · refundSelf · addCoins · count 가 아무 일도 하지 않는다(두 번 셈하지 않는다).
   * 그 밖에 한 번만 일어나야 할 것(mem 의 셈 따위)은 이 값을 보고 건너뛴다
   */
  readonly echo: boolean;

  stat(id: StatId): number;

  /** 한 발 쏜다. 스탯 적용. */
  shoot(spec: ShootSpec): Projectile | null;
  /** 여러 발. multishot 적용. */
  volley(spec: VolleySpec): void;
  /**
   * 장판을 깐다. area/duration 적용.
   * 돌려받은 장판은 틱을 넘겨 쥐어도 된다(장판 객체는 다시 쓰지 않는다): 끝났는지는 z.dead 로 본다.
   * z.id 는 함께하기의 모든 기기에서 같다. 일찍 걷으려면 ctx.endZone(z).
   */
  zone(spec: ZoneSpec): Zone;
  /** 이 밤손님이 깐 장판을 바로 걷는다(다른 기기의 복제본도). 이미 끝났거나 남의 것이면 아무 일도 없다. id 로 줘도 된다 */
  endZone(z: Zone | number): void;
  /** 아군을 부른다 */
  summon(allyId: string, x: number, y: number, life?: number): Ally | null;

  /** 닭 하나에게 직접 피해 */
  hit(target: Enemy, spec: HitSpec): void;
  /**
   * hit 과 같고, 이 타격으로 쓰러졌으면 true 를 돌려준다(우두머리는 쓰러지는 연출에 들어갔으면,
   * 함께하기 손님 기기에서는 쓰러지리라 미리 본 것이면). 들어간 피해가 필요하면 부르기 전후의 target.hp 를 본다
   */
  hitKilled(target: Enemy, spec: HitSpec): boolean;
  /** 원 범위 피해. 맞힌 수를 돌려준다 */
  hitCircle(x: number, y: number, r: number, spec: HitSpec): number;
  /** 부채꼴 범위 피해 (근접 휘두르기) */
  hitCone(x: number, y: number, angle: number, arc: number, r: number, spec: HitSpec): number;
  /** 선분 범위 피해 (광선) */
  hitLine(x: number, y: number, angle: number, len: number, width: number, spec: HitSpec): number;
  applyStatus(target: Enemy, status: StatusApply): void;
  /** 밀치기. force 는 속도(단위/초) */
  knock(target: Enemy, dirX: number, dirY: number, force: number): void;

  heal(amount: number): void;
  addShield(amount: number): void;
  addIframes(seconds: number): void;
  addCoins(n: number): void;
  /** 재주·고유 재주의 남은 쿨다운을 줄인다(초). skillId 생략 시 전부. cast 안에서 불러도 듣는다(메아리 안에서는 듣지 않는다) */
  refund(seconds: number, skillId?: string): void;
  /** 이 출처(부른 재주·고유 재주) 하나의 남은 쿨다운만 줄인다(초). 재주·고유 재주가 아닌 출처에서는 아무 일도 없다 */
  refundSelf(seconds: number): void;
  /** 회피 횟수를 n(기본 1) 채운다. 최대치를 넘지 않는다 */
  addDash(n?: number): void;
  /**
   * HUD 에 작은 눈금을 띄운다(이 출처 + key 로 한 칸). null 이면 지운다.
   * style 기본 'pips'. 출처를 내려놓으면 함께 지워진다. 판 결과·저장에는 남지 않는다.
   */
  gauge(key: string, g: { value: number; max: number; style?: 'pips' | 'bar' } | null): void;
  /** 판 통계 카운터를 올린다(업적·도감이 읽는다). n 기본 1. 판 진행 층이 붙어 있지 않으면 아무 일도 없다 */
  count(key: string, n?: number): void;
  /** 원 안에 있는 닭의 탄을 지운다(터지지 않고 사라진다). 지운 수를 돌려준다 */
  clearBullets(x: number, y: number, r: number): number;

  nearestEnemy(x?: number, y?: number, maxDist?: number, filter?: (e: Enemy) => boolean): Enemy | null;
  enemiesIn(x: number, y: number, r: number): Enemy[];
  /** 화면 안팎 무관, 범위 안에서 아무나 하나 */
  randomEnemy(maxDist?: number): Enemy | null;

  /**
   * 이 출처 전용 기억. 길목이 바뀌면 비워진다.
   * 예: const m = ctx.mem as { n?: number }; m.n = (m.n ?? 0) + 1;
   */
  readonly mem: Record<string, unknown>;
  /** 판이 끝날 때까지 남는 숫자 기억. delta 를 주면 더한 뒤 값을 돌려준다 */
  counter(key: string, delta?: number): number;
  /** seconds 마다 한 번 true (onTick 안에서 주기 효과를 낼 때) */
  every(key: string, seconds: number): boolean;
  /**
   * 이 출처가 스스로 거는 보정치. 판이 끝날 때까지 남고(저장에도 실린다), 같은 key 로 다시 부르면 덮어쓴다.
   * 빈 배열을 주면 걷는다. 주인(그 패·족보·재주·연장)을 내려놓으면 함께 걷힌다.
   * 예: 닭을 잡을 때마다 자라는 최대 체력 — ctx.setMods('grow', [{ stat: 'maxHp', add: ctx.counter('n', 1) }])
   */
  setMods(key: string, mods: readonly StatMod[]): void;
  /**
   * seconds 동안만 드는 보정치. 같은 key 로 다시 걸면 값과 시간이 새로 잡힌다. 길목이 바뀌면 풀린다.
   * 예: 회피 뒤 2초 동안 피해 +30% — ctx.buff('keen', [{ stat: 'damage', pct: 0.3 }], 2)
   */
  buff(key: string, mods: readonly StatMod[], seconds: number): void;

  fx(kind: string, x: number, y: number, opts?: FxOpts): void;
  /** 머리 위에 짧은 글을 띄운다 */
  say(text: LText): void;
}

/** 닭의 탄 한 발 */
export interface EnemyShootSpec {
  proj: string;
  x?: number;
  y?: number;
  angle: number;
  speed: number;
  damage: number;
  life?: number;
  range?: number;
  size?: number;
  status?: StatusApply[];
  args?: number[];
  tx?: number;
  ty?: number;
  /** lob: 떨어질 자리(tx, ty)에 깔 전조 원의 반지름. 정의의 lobTell 대신 쓴다. 0 이면 깔지 않는다 */
  tell?: number;
  /** lob: 이 한 발의 체공 시간(초). 정의의 airtime 대신 쓴다(전조 원도 이 시간에 맞춘다) */
  airtime?: number;
}

/**
 * 탄막 무늬. 엔진이 시간에 맞춰 뿌려 준다.
 *  aimed  표적을 향해 count 발을 spread 각도로
 *  ring   사방으로 고르게 count 발
 *  fan    지정 각도(angle) 기준 부채꼴
 *  spiral repeat 번에 걸쳐 rotate 만큼 돌려 가며 (count 발씩)
 *  random spread 안에서 무작위
 *  wall   진행 방향에 수직으로 늘어선 벽 (gap 으로 빈틈을 낸다)
 */
export interface PatternSpec {
  shape: 'aimed' | 'ring' | 'fan' | 'spiral' | 'random' | 'wall';
  proj: string;
  count: number;
  speed: number;
  damage: number;
  /** 전체 벌어짐(rad). ring 은 무시 */
  spread?: number;
  /** aimed 가 아닐 때 기준 각도. 생략 시 바라보는 방향 */
  angle?: number;
  /** 반복 횟수 (기본 1) */
  repeat?: number;
  /** 반복 사이 간격(초) */
  interval?: number;
  /** 반복마다 더해지는 회전(rad) */
  rotate?: number;
  /** 반복마다 속도 변화 */
  speedStep?: number;
  /** wall: 비워 둘 자리 수 */
  gap?: number;
  range?: number;
  life?: number;
  size?: number;
  status?: StatusApply[];
  args?: number[];
}

export interface SpawnOpts {
  /** 기존 무리에 끼워 넣는다 */
  flockId?: number;
  affixes?: string[];
  elite?: boolean;
  /** 등장 연출 시간 (기본 0.6) */
  spawnT?: number;
  hpMul?: number;
}

/** 닭 쪽 콘텐츠가 받는 손잡이. 방장에서만 돈다. */
export interface EnemyCtx {
  readonly world: WorldView;
  readonly rng: Rng;
  readonly time: number;
  readonly dt: number;
  /** 지금 길목의 위협 배율 (깊이·난이도 반영). 피해에는 엔진이 알아서 곱한다 */
  readonly threat: number;

  /** e 가 노리는 밤손님(없으면 가장 가까운 산 밤손님, 그것도 없으면 null) */
  target(e: Enemy): Player | null;
  /** e 에서 표적까지의 각도. 표적이 없으면 바라보는 방향 */
  aim(e: Enemy): number;
  distToTarget(e: Enemy): number;

  shoot(e: Enemy, spec: EnemyShootSpec): void;
  pattern(e: Enemy, spec: PatternSpec): void;
  /**
   * 닭의 장판. 전조(delay)는 최소 0.45초가 강제된다.
   * 돌려받은 장판은 틱을 넘겨 쥐어도 된다(z.dead 로 끝났는지 본다). z.id 를 e.data 에 적어 두었다가 찾아도 된다.
   */
  zone(e: Enemy | null, spec: ZoneSpec): Zone;
  /** 닭의 장판을 바로 걷는다(손님 기기의 복제본도). 이미 끝났거나 밤손님의 장판이면 아무 일도 없다. id 로 줘도 된다 */
  endZone(z: Zone | number): void;
  spawn(enemyId: string, x: number, y: number, opts?: SpawnOpts): Enemy | null;

  /** 이번 틱의 이동 의도를 정한다. speedMul 은 정의의 speed 에 곱해진다 */
  moveToward(e: Enemy, x: number, y: number, speedMul?: number): void;
  moveAway(e: Enemy, x: number, y: number, speedMul?: number): void;
  /** 표적 둘레를 돈다. dir = 1 시계, -1 반시계 */
  strafe(e: Enemy, dir: 1 | -1, speedMul?: number): void;
  stop(e: Enemy): void;
  /** 순간적으로 속도를 준다 (돌진·도약). 일반 이동과 별개로 감쇠 */
  impulse(e: Enemy, dirX: number, dirY: number, speed: number): void;

  setAnim(e: Enemy, anim: Anim): void;
  /**
   * seconds 동안 걷기·서기 몸짓 대신 anim 을 보인다. 엔진의 think 가 틱마다 덮지 않으므로 onTick 에서 한 번 부르면 된다
   * (같은 anim 으로 다시 불러도 처음부터 돌리지 않는다). 공격의 전조·기절·울음은 그대로 앞선다. seconds ≤ 0 이면 푼다.
   */
  holdAnim(e: Enemy, anim: Anim, seconds: number): void;
  /**
   * seconds 동안 엔진이 바라보는 쪽(facing)을 표적 쪽으로 돌리지 않는다. 각도가 굳은 공격(서서 뿜는 불)을 하는 동안
   * 등 뒤로 돈 밤손님을 몸이 따라 돌지 않게. facing 을 주면 그쪽으로 돌려 세운다. seconds ≤ 0 이면 푼다.
   */
  lockFacing(e: Enemy, seconds: number, facing?: 1 | -1): void;
  /**
   * 닭이 스스로 끝난다(알이 깨어남 · 제 할 일을 마침). onDeath 는 불리고(알이면 거기서 새끼를 내놓는다),
   * 'kill' · 'explode' 연출, 낟알, 처치 셈, 맞는 판정은 없다(밤손님에게 '흘렸다'도 modifyHurt 도 가지 않는다).
   * 연출은 부른 쪽이 ctx.fx 로 낸다. 우두머리에는 듣지 않는다
   */
  expire(e: Enemy): void;
  /** 엔진이 낳은 알(공격 'lay')을 지금 깨운다: 껍데기가 흩어지고 그 자리에 닭이 나온다. 알이 아니면 아무 일도 없다 */
  hatchNow(e: Enemy): void;
  fx(kind: string, x: number, y: number, opts?: FxOpts): void;
  /** 가까운 밤손님에게 접촉형 피해 (돌진·내려찍기 판정) */
  hurtPlayersIn(e: Enemy | null, x: number, y: number, r: number, damage: number, status?: StatusApply[]): void;
  heal(e: Enemy, amount: number): void;
}

/** 스크립트(제너레이터)가 내놓는 값: 숫자 = 그만큼(초) 기다린다. */
export type Script = Generator<number, void, void>;

/** 우두머리·정예 스크립트용 손잡이 */
export interface BossCtx extends EnemyCtx {
  readonly boss: Enemy;
  /** 현재 단계 번호 (0부터) */
  readonly phase: number;
  /** 체력 비율 0..1 */
  readonly hpRatio: number;
  readonly arena: Arena;

  /** 지정한 곳까지 걸어간다 (도착하거나 maxTime 이 지나면 끝) */
  moveTo(x: number, y: number, speedMul?: number, maxTime?: number): Script;
  /** 전조를 보여 주고 돌진한다. 벽이나 dist 에서 멈춘다 */
  charge(angle: number, opts: { windup: number; speed: number; dist: number; damage: number; width?: number }): Script;
  /** 뛰어올라 (x,y) 에 내려찍는다. 착지 지점에 전조 */
  leap(x: number, y: number, opts: { airtime: number; radius: number; damage: number }): Script;
  /** 울음을 모은다. 다 모으면 거짓 새벽이 퍼진다. 모으는 동안 받은 피해가 cut 을 넘으면 끊긴다. 끊겼으면 false */
  crow(opts: { charge: number; damage: number; radius?: number; cut?: number }): Generator<number, boolean, void>;
  /** 탄막 무늬를 다 뿌릴 때까지 기다린다 */
  patternAndWait(spec: PatternSpec): Script;
  /**
   * 지금 서 있는 닭 무리를 부른다. 불려 나온 닭을 서열 순으로 돌려준다(0 이 대장. 무리 번호는 [0].flockId).
   * 자리가 차서 하나도 못 나오면 빈 배열. 돌려받은 배열은 부른 쪽 것이다(엔진이 다시 쓰지 않는다)
   */
  summonFlock(members: Array<{ enemy: string; count: number }>, around?: { x: number; y: number; r: number }): Enemy[];
  /** 체력바 위 한 줄 대사 */
  bark(text: LText, seconds?: number): void;
  setInvuln(on: boolean): void;
  /** 싸움터 안의 무작위 지점 (벽에서 margin 만큼 떨어진) */
  randomPoint(margin?: number): { x: number; y: number };
  /** 표적에서 dist 만큼 떨어진 지점 */
  pointNearTarget(dist: number): { x: number; y: number };
}

// ─────────────────────────────────────────────────────────────────────────────
// D. 콘텐츠 정의
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 글 길이 규칙 (tests/content 가 검사한다):
 *  name ≤ 10자 · desc ≤ 34자(한 줄) · detail 은 줄마다 ≤ 34자, 최대 3줄
 *  desc 는 "무엇을 하는가"만. 수치는 detail 에. 마우스를 올렸을 때 보이는 것은 name + desc 뿐이다.
 */
export interface Described {
  name: LText;
  /** 한 줄 요약. 마우스를 올리면 이것만 보인다 */
  desc: LText;
  /** 더 보기(누르고 있을 때)에서 보이는 줄들. 수치·조건 */
  detail?: LText[];
}

export interface ProjectileDef {
  id: string;
  look: BulletLook;
  /** 충돌 반지름 */
  radius: number;
  motion?: MotionSpec;
  /** 벽·장애물을 통과 (기본 false) */
  ghost?: boolean;
  /**
   * 닭이 던지는 탄(motion 'lob'): 떨어질 자리에 엔진이 전조 원을 깐다. 값은 반지름이고, 원은 체공 시간 동안 차오른다.
   * 원의 주인(ownerId)은 쏜 닭이다. 탄이 떨어지기 전에 지워지면(밤손님이 탄을 걷으면) 원도 함께 걷힌다.
   * 쏜 닭이 쓰러지거나 우두머리의 단계가 바뀌어도(그 닭의 장판이 걷힐 때도) 이 원은 남는다 — 탄은 그래도 떨어진다.
   * 쏘는 쪽이 EnemyShootSpec.tell 로 한 발마다 바꿀 수 있다. 생략하면 깔지 않는다(쏘는 쪽이 직접 깐다).
   */
  lobTell?: number;
  /**
   * 같은 닭을 다시 맞히기까지의 간격(초). 생략하면 한 닭을 한 번만 맞힌다
   * (orbit · boomerang 은 생략해도 0.25초마다 다시 맞힌다).
   */
  rehit?: number;
  /**
   * 움직임 뒤에 매 틱 호출. 복제본에서도 돈다 → p 와 world 읽기만으로 결정적이어야 하며
   * 피해·생성 같은 부작용은 금지(그건 onHit/onExpire 에서).
   */
  update?(p: Projectile, world: WorldView, dt: number): void;
  /** 주인 기기에서만. 밤손님의 탄이 닭에 맞았을 때. false 를 돌려주면 관통 수를 쓰지 않는다 */
  onHit?(p: Projectile, target: Enemy, ctx: PlayerCtx): void | false;
  /** 주인 기기에서만. 수명 끝·벽·관통 소진으로 사라질 때 (밤손님의 탄) */
  onExpire?(p: Projectile, ctx: PlayerCtx): void;
  /**
   * 방장에서만. 닭의 탄이 사라질 때 (쪼개지는 탄, 떨어져 터지는 알).
   * 닭의 탄의 p.damage 는 쏜 쪽이 적은 기본 피해다(배율 전) — ctx.hurtPlayersIn / ctx.shoot 에 그대로 넘긴다.
   */
  onExpireEnemy?(p: Projectile, ctx: EnemyCtx): void;
}

export interface WeaponLevel {
  /** 이 단계에서 달라지는 점 한 줄 (≤ 34자) */
  desc: LText;
}

/**
 * 연장(주무기). 손으로 겨누고 쏜다.
 * fire 는 "쏠 수 있을 때 + 발사를 누르고 있을 때" 엔진이 부른다. 쿨다운 = 1 / (rate × fireRate 스탯).
 */
export interface WeaponDef extends Described {
  id: string;
  element: Element;
  icon: IconSpec;
  /** 손에 든 모습 (src/render/rigs/weapons 의 이름) */
  held: string;
  /** 초당 발사 횟수 (단계 1 기준) */
  rate: number;
  /** 'auto' 누르고 있으면 연사 · 'charge' 누르는 동안 모으고 떼면 발사 */
  mode?: 'auto' | 'charge';
  /** charge: 끝까지 모으는 데 걸리는 시간(초) */
  chargeTime?: number;
  /** charge: 단계·각성에 따라 달라지는 모으는 시간(초). 있으면 chargeTime 대신 쓴다 (chargeTimeAt(1, false) 는 chargeTime 과 같게) */
  chargeTimeAt?(level: number, awakened: boolean): number;
  /** 단계 2..5 의 설명 (길이 4) */
  levels: [WeaponLevel, WeaponLevel, WeaponLevel, WeaponLevel];
  /** 각성: 5단계 + requires 패를 가지고 있으면 고를 수 있다 */
  awaken?: { requires: string; name: LText; desc: LText };
  /** 해금 조건(업적 id). 없으면 처음부터 */
  unlock?: string;
  /**
   * charge 모드에서는 ctx.player.weapon.charge(0..1) 를 읽어 세기를 정한다.
   * false 를 돌려주면 이 발은 없던 일이다: 발사음 · 발 수(shots) · 반동 · onFire 훅이 없다 (재사용은 그대로 돈다)
   */
  fire(ctx: PlayerCtx, ev: FireEvent): void | boolean;
  /** 매 틱 (들고만 있어도). 광선·회전 연장용 */
  update?(ctx: PlayerCtx): void;
  /** 단계·각성에 따라 달라지는 발사 횟수(초당). 있으면 rate 대신 쓴다 (rate 는 고르기 화면의 기준값으로 남는다) */
  rateAt?(level: number, awakened: boolean): number;
  /**
   * 이 연장을 들고 있는 동안 도는 훅. ctx 는 fire/update 와 같은 것(mem·level 을 함께 쓴다).
   * 훅은 내 모든 타격에 온다 — 연장으로 낸 것만 보려면 ev.source.kind === 'weapon' 으로 가른다.
   */
  hooks?: PlayerHooks;
  /** 발사음 이름 (src/audio 의 소리). 생략 시 기본 */
  sound?: string;
}

/**
 * 재주. 쿨다운이 돌면 알아서 나간다. 놀이에서 이름을 따온다(쥐불놀이, 제기차기…).
 * cooldown 0 이면 cast 는 한 번도 불리지 않고 update 만 돈다(늘 켜져 있는 재주).
 */
export interface SkillDef extends Described {
  id: string;
  element: Element;
  suit?: Suit;
  icon: IconSpec;
  /** 기본 재사용 시간(초) */
  cooldown: number;
  /** 단계 2..5 의 설명 (길이 4) */
  levels: [WeaponLevel, WeaponLevel, WeaponLevel, WeaponLevel];
  /** 비기: 5단계 + requires 패 */
  awaken?: { requires: string; name: LText; desc: LText };
  unlock?: string;
  cast?(ctx: PlayerCtx): void;
  update?(ctx: PlayerCtx): void;
  /** 처음 얻었을 때 / 길목에 들어설 때마다 */
  onEnter?(ctx: PlayerCtx): void;
  /** 이 재주를 쥐고 있는 동안 도는 훅. ctx 는 cast/update 와 같은 것(mem·level 을 함께 쓴다) */
  hooks?: PlayerHooks;
}

/** 패·족보·캐릭터 패시브가 거는 훅. 전부 선택. */
export interface PlayerHooks {
  onAcquire?(ctx: PlayerCtx): void;
  /** 길목에 들어설 때 (mem 이 비워진 직후) */
  onNodeEnter?(ctx: PlayerCtx): void;
  onNodeClear?(ctx: PlayerCtx): void;
  /** 매 틱. 가볍게. 주기 효과는 ctx.every 로 */
  onTick?(ctx: PlayerCtx): void;
  /** 연장을 쐈다 */
  onFire?(ctx: PlayerCtx, ev: FireEvent): void;
  /** 내 피해가 닭에 들어갔다 */
  onHit?(ctx: PlayerCtx, ev: HitEvent): void;
  onCrit?(ctx: PlayerCtx, ev: HitEvent): void;
  onKill?(ctx: PlayerCtx, ev: KillEvent): void;
  /** 대장닭을 잡았다 (찬탈) */
  onUsurp?(ctx: PlayerCtx, ev: KillEvent): void;
  /** 닭의 울음을 끊었다 */
  onCrowCut?(ctx: PlayerCtx, x: number, y: number): void;
  onDash?(ctx: PlayerCtx): void;
  onDashEnd?(ctx: PlayerCtx): void;
  /** 맞았다 (피해가 들어간 뒤) */
  onHurt?(ctx: PlayerCtx, ev: HurtEvent): void;
  onHeal?(ctx: PlayerCtx, amount: number): void;
  onLevelUp?(ctx: PlayerCtx): void;
  onPickup?(ctx: PlayerCtx, kind: PickupKind, value: number): void;
  /** 재주가 나갔다 */
  onSkill?(ctx: PlayerCtx, skillId: string): void;
  /** 고유 재주를 썼다 */
  onActive?(ctx: PlayerCtx): void;
  /** 피해를 주기 직전. spec 을 고쳐 쓴다 (예: 화상 걸린 닭에게 피해 +) */
  modifyHit?(ctx: PlayerCtx, spec: HitSpec, target: Enemy): void;
  /** 발사 직전. spec 을 고쳐 쓴다 (예: 다섯 번째 발은 크게) */
  modifyShot?(ctx: PlayerCtx, spec: ShootSpec): void;
  /**
   * 받을 피해를 고쳐 돌려준다. 0 을 돌려주면 맞지 않은 것이 된다.
   * through = true 면 무적·흘리기·방어(armor)를 무시하는 피해다(새벽이 싸움터를 덮을 때). damage 는 방어를 빼기 전 값이다
   */
  modifyHurt?(ctx: PlayerCtx, damage: number, attackerId: number, kind: HurtKind, through: boolean): number;
}

/**
 * 패(유물). 화투패처럼 끗과 급이 있다. 같은 패를 겹칠 수 있다(maxStacks).
 * mods 는 겹친 장수(stacks)를 받아 보정치를 돌려준다.
 */
export interface CardDef extends Described {
  id: string;
  suit: Suit;
  rank: CardRank;
  icon: IconSpec;
  /** 기본: pi 5 · tti 3 · kkut 2 · gwang 1 */
  maxStacks?: number;
  mods?: (stacks: number) => StatMod[];
  hooks?: PlayerHooks;
  /** modifyHit·modifyShot·modifyHurt 를 다른 출처가 다 돈 뒤에 돌린다 (남이 고친 값을 읽어야 하는 패) */
  modifyLast?: boolean;
  unlock?: string;
  /** 고르기에 나오지 않는다 (사건·우두머리 전용) */
  special?: boolean;
}

/** 족보. 조건을 채우면 자동으로 선다. */
export interface SetDef extends Described {
  id: string;
  /** 같은 끗 n 장, 또는 특정 패 전부 */
  need: { suit: Suit; count: number } | { cards: string[] };
  mods?: StatMod[];
  hooks?: PlayerHooks;
  /** CardDef.modifyLast 와 같다 */
  modifyLast?: boolean;
}

export interface AllyDef {
  id: string;
  name: LText;
  /** src/render/rigs/allies 의 이름 */
  rig: string;
  radius: number;
  /** 기본 수명(초) */
  life: number;
  /** 닭의 눈길을 끄는가 (허수아비) */
  taunt?: boolean;
  /** 눈길을 끄는 거리 (기본 260) */
  tauntRange?: number;
  /** 이 닭의 눈길도 끄는가. 방장에서 돈다 — e 만 읽고 정한다. 생략하면 우두머리가 아닌 닭 전부 */
  tauntFilter?(e: Enemy): boolean;
  hp?: number;
  /** 주인 기기에서 매 틱. 위치는 ally.x/y 를 직접 고친다 */
  brain(ally: Ally, ctx: PlayerCtx): void;
}

export interface CharacterDef {
  id: string;
  name: LText;
  /** 이름 옆 한 마디 (≤ 14자). 예: "닭장 단골" */
  epithet: LText;
  /** 고르기 화면 소개 (≤ 34자 × 2줄) */
  blurb: LText[];
  /** src/render/rigs/creatures 의 이름 */
  rig: string;
  /** 기본 스탯 덮어쓰기 */
  base?: Partial<Record<StatId, number>>;
  /** 들고 시작하는 연장 */
  weapon: string;
  /** 숙련도로 풀리는 다른 시작 연장 (최대 셋. 숙련 3 · 6 · 9 에 하나씩: altWeaponSlots) */
  altWeapons?: string[];
  /** 숙련 12 · 15 · 20 의 칭호 (줄마다 ≤ 14자). 이름 옆 epithet 자리에 가장 높은 것이 선다 */
  titles?: [LText, LText, LText];
  startSkill?: string;
  startCards?: string[];
  passive: Described & { mods?: StatMod[]; hooks?: PlayerHooks };
  /** 고유 재주 (직접 누른다) */
  active: Described & { cooldown: number; icon: IconSpec; cast(ctx: PlayerCtx): void };
  dash: {
    /** 회피 거리(월드 단위) */
    dist: number;
    /** 걸리는 시간(초) */
    time: number;
    /** 무적 시간(초) */
    iframes: number;
    /** 한 칸 재충전(초) */
    cooldown: number;
    charges: number;
  };
  unlock?: string;
}

// ── 닭 ──────────────────────────────────────────────────────────────────────

/**
 * 걸음새 기본형.
 *  chase 곧장 쫓는다 · swarm 흔들리며 몰려든다 · keepRange 거리를 재며 맴돈다
 *  orbit 둘레를 돈다 · hop 통통 뛰어 다가온다 · zigzag 갈지자 · wander 어슬렁
 *  flee 달아난다 · static 제자리 · ambush 멀리서 멈춰 있다 가까이 오면 덮친다
 */
export type MoveSpec =
  | { kind: 'chase' }
  | { kind: 'swarm'; jitter?: number }
  | { kind: 'keepRange'; min: number; max: number; strafe?: boolean }
  | { kind: 'orbit'; radius: number }
  | { kind: 'hop'; interval: number; dist: number }
  | { kind: 'zigzag'; period: number; width: number }
  | { kind: 'wander' }
  | { kind: 'flee' }
  | { kind: 'static' }
  | { kind: 'ambush'; wake: number };

interface AttackBase {
  /** 다시 쓰기까지(초) */
  cooldown: number;
  /** 이 거리 안에 표적이 있을 때만 [최소, 최대] */
  range?: [number, number];
  /** 전조 시간(초). 이 동안 anim = 'windup'. 최소 0.35 */
  windup: number;
  /** 공격 뒤 굳는 시간(초) */
  recover?: number;
  /** 여러 공격 중 고를 가중치 (기본 1) */
  weight?: number;
  /** 첫 사용까지 기다리는 시간(초). 등장하자마자 쏘지 않게 */
  warmup?: number;
}

/**
 * 공격 기본형. 엔진이 전조·판정·연출을 맡는다.
 *  shoot   탄막 무늬를 쏜다
 *  charge  표적 방향으로 돌진 (전조: 바닥에 선)
 *  leap    뛰어올라 내려찍기 (전조: 착지 원)
 *  slam    제자리 충격 (전조: 원)
 *  summon  닭을 부른다
 *  crow    울음을 모은다. 다 모으면 주변에 거짓 새벽(피해) + 주변 닭 강화. 맞으면 게이지가 깎이고, 잡으면 끊긴다
 *  lay     알을 낳는다(지뢰·부화)
 *  burst   자폭. 다가와 fuse 초 뒤 터진다
 *  zone    장판을 깐다
 *  script  직접 쓴다
 */
export type AttackSpec =
  | (AttackBase & { kind: 'shoot'; pattern: PatternSpec })
  | (AttackBase & {
      kind: 'charge';
      speed: number;
      dist: number;
      damage: number;
      /** 돌진 판정의 폭(기본 몸 지름). 맞는 반지름은 width / 2 + 4. 전조 선도 이 폭이다 */
      width?: number;
    })
  | (AttackBase & { kind: 'leap'; airtime: number; radius: number; damage: number; maxDist?: number })
  | (AttackBase & { kind: 'slam'; radius: number; damage: number; status?: StatusApply[] })
  | (AttackBase & { kind: 'summon'; enemy: string; count: number; max?: number })
  | (AttackBase & { kind: 'crow'; charge: number; radius: number; damage: number; buff?: number })
  | (AttackBase & {
      kind: 'lay';
      enemy: string;
      /** 알이 깨어나기까지(초) */
      hatch: number;
      max?: number;
      /** 알의 체력 (기본: 나올 닭 체력의 30%, 길목 배율이 곱해진다) */
      eggHp?: number;
    })
  | (AttackBase & {
      kind: 'burst';
      fuse: number;
      radius: number;
      damage: number;
      status?: StatusApply[];
      /** true 면 다 차도 맞히지 않고 'explode' 연출도 없이 쓰러지기만 한다(알이 깨어나는 시계처럼 전조 원만 빌려 쓸 때) */
      quiet?: boolean;
    })
  | (AttackBase & { kind: 'zone'; zone: Omit<ZoneSpec, 'x' | 'y'>; at: 'self' | 'target' })
  | (AttackBase & { kind: 'script'; run: (e: Enemy, ctx: EnemyCtx) => Script });

export type EnemyTier = 'fodder' | 'grunt' | 'heavy' | 'elite';

export interface EnemyDef {
  id: string;
  name: LText;
  /** 도감 한 줄 (≤ 34자). 능청스럽게, 관찰한 사실처럼 */
  blurb: LText;
  /** 도감 뒷이야기. 많이 잡으면 열린다 (줄마다 ≤ 40자, 최대 3줄) */
  lore?: LText[];
  tier: EnemyTier;
  look: ChickenLook;
  hp: number;
  /** 월드 단위/초 */
  speed: number;
  radius: number;
  /** 무게. 클수록 덜 밀린다 (기본 1) */
  mass?: number;
  /** 닿았을 때 피해. 0 이면 닿아도 무해 */
  touch: number;
  /** 떨어뜨리는 낟알 */
  xp: number;
  move: MoveSpec;
  attacks?: AttackSpec[];
  flying?: boolean;
  /** 기운별 받는 피해 배율 (0.5 = 절반, 1.5 = 약점) */
  resist?: Partial<Record<Element, number>>;
  immune?: StatusId[];
  /** 대장닭이 될 수 없다 (알, 구조물 등) */
  noLeader?: boolean;
  /** true 면 쓰러질 때 엔진이 'kill'·'killBig' 연출을 내지 않는다 (자폭 뒤, 알 깨짐처럼 스스로 연출을 내는 닭) */
  quietDeath?: boolean;
  /** e.data 의 이 키 값을 렌더러가 머리 위에 작은 숫자로 그린다 (정수로 내림, 0 이하면 안 그린다) */
  headNumber?: string;
  /** 방장에서만 */
  onSpawn?(e: Enemy, ctx: EnemyCtx): void;
  onDeath?(e: Enemy, ctx: EnemyCtx): void;
  /** 피해를 받은 뒤 */
  onHurt?(e: Enemy, ctx: EnemyCtx, damage: number): void;
  /** 매 틱 추가 행동 (move/attacks 와 함께 돈다) */
  onTick?(e: Enemy, ctx: EnemyCtx): void;
  /**
   * 막기. 직접 맞은 피해(기운 저항까지 곱한 값)를 받아 실제로 들어갈 피해를 돌려준다. 0 = 다 막았다.
   * by = 때린 밤손님(환경이면 null). 정면 방패는 by 의 자리와 e.facing 을 견줘 만든다.
   * 화상·중독·감전 같은 상태이상의 피해는 여기를 거치지 않는다(막는 닭을 푸는 길이다).
   * 손님 기기의 복제본에서도 돈다(맞힌 것을 미리 보여 주려고) → e·by·world 읽기만으로 정하고 부작용을 내지 않는다.
   * e.data 는 복제되지 않으니 e.anim · e.facing · 자리 · 체력으로 가른다.
   * from = 피해가 온 자리와 방향(직접 맞은 것만). 뒤에서 맞은 것을 가를 때는 by 대신 from 을 쓴다.
   */
  guard?(e: Enemy, damage: number, by: Player | null, element: Element, world: WorldView, from?: HitFrom): number;
}

/** 정예 수식어. 대장을 물려받은 닭과 정예에게 붙는다. 이름 앞에 붙는 말: "날쌘 싸움닭" */
export interface AffixDef {
  id: string;
  /** 앞에 붙는 관형어 (≤ 5자). 예: 날쌘, 불붙은, 단단한 */
  name: LText;
  desc: LText;
  hpMul?: number;
  speedMul?: number;
  damageMul?: number;
  scaleMul?: number;
  aura?: { kind: 'glow' | 'flame' | 'frost' | 'shadow' | 'spark' | 'poison' | 'dawn'; color: Color };
  onSpawn?(e: Enemy, ctx: EnemyCtx): void;
  onTick?(e: Enemy, ctx: EnemyCtx): void;
  onHurt?(e: Enemy, ctx: EnemyCtx, damage: number): void;
  onDeath?(e: Enemy, ctx: EnemyCtx): void;
  /** EnemyDef.guard 와 같다. 닭의 것 뒤에 수식어의 것이 붙은 순서대로 돈다 */
  guard?(e: Enemy, damage: number, by: Player | null, element: Element, world: WorldView, from?: HitFrom): number;
  /** 이 깊이(누적 길목 수)부터 나온다 */
  minDepth?: number;
}

// ── 우두머리 ─────────────────────────────────────────────────────────────────

export interface BossPattern {
  id: string;
  /** 고를 가중치 (기본 1) */
  weight?: number;
  /** 같은 무늬를 다시 쓰기까지(초) */
  cooldown?: number;
  /** 표적과의 거리 조건 */
  range?: [number, number];
  run(ctx: BossCtx): Script;
}

export interface BossPhase {
  /** 체력 비율이 이 값 아래로 내려가면 다음 단계로 (마지막 단계는 0) */
  until: number;
  /** 단계에 들어설 때 한 번 (무적 상태로 돈다). 첫 단계는 등장 연출 */
  enter?(ctx: BossCtx): Script;
  patterns: BossPattern[];
  /** 무늬 사이에 숨 돌리는 시간 [최소, 최대] 초 */
  rest: [number, number];
  /** 무늬 사이의 걸음새 */
  move: MoveSpec;
  speedMul?: number;
  /**
   * 이 단계의 몸 그림이 BossDef.look 과 다른 점(볏 · 크기 · 걸음새…). 단계마다 BossDef.look 에 바로 덮는다(앞 단계 것은 쌓이지 않는다).
   * 이 단계에서 `spawn` 동작인 동안은 앞 단계 모습으로 그린다(물려받기 · 쓰러짐 연출). 덧그림은 바뀐 look 을 받는다
   */
  look?: BossLookDelta;
}

/** 단계별 몸 그림의 차이(BossPhase.look). palette 는 칸마다 덮는다 */
export type BossLookDelta = Partial<Omit<ChickenLook, 'palette' | 'body'>> & { palette?: Partial<ChickenLook['palette']> };

/** 우두머리 체력바의 생김새. 부적 한 장 — 주사로 쓴 획이 체력이다. */
export interface BossBarSkin {
  /** 종이 색 */
  paper: Color;
  /** 획(체력) 색 */
  ink: Color;
  /** 인장에 새길 한 글자 (한자 또는 한글) */
  seal: string;
  /** 닳는 가장자리의 성질 */
  edge: 'ember' | 'frost' | 'ink' | 'feather' | 'gold' | 'shadow';
}

export interface BossDef {
  id: string;
  name: LText;
  /** 이름 위에 작게 붙는 말 (≤ 16자). 예: "초경의 문지기" */
  title: LText;
  /** 몇 번째 경의 우두머리인가. 0 = 어느 경에도 속하지 않는 숨은 우두머리 */
  act: 0 | 1 | 2 | 3 | 4 | 5;
  look: ChickenLook;
  /** 덧그림 (src/render/rigs/bosses 의 이름). 없으면 look 만 */
  overlay?: string;
  hp: number;
  speed: number;
  radius: number;
  touch: number;
  bar: BossBarSkin;
  phases: BossPhase[];
  /** 등장할 때 화면에 한 줄씩 뜨는 말 (최대 2줄, 줄마다 ≤ 24자) */
  intro: LText[];
  /** 쓰러진 뒤 한 줄 */
  outro?: LText;
  /** 도감 */
  blurb: LText;
  lore?: LText[];
  resist?: Partial<Record<Element, number>>;
  /**
   * 막기. EnemyDef.guard 와 같은 규칙(직접 맞은 피해만, 순수 함수, b.data 를 읽지 않는다).
   * 수식어의 guard 보다 먼저 돈다. 단계는 b.boss.phase, 지금 무늬는 b.anim 으로 가른다.
   */
  guard?(b: Enemy, damage: number, by: Player | null, element: Element, world: WorldView, from?: HitFrom): number;
  /** 쓰러질 때 연출 (없으면 기본) */
  death?(ctx: BossCtx): Script;
  /** 등장 조건(업적 id). 없으면 처음부터 */
  unlock?: string;
  /** 음악 변주 0..3 */
  theme?: number;
}

// ── 싸움터·경 ────────────────────────────────────────────────────────────────

export interface PropDef {
  id: string;
  name: LText;
  /** src/render/rigs/props 의 이름 */
  rig: string;
  /** 원형 충돌 반지름. rect 면 생략 */
  r?: number;
  rect?: { w: number; h: number };
  solid: boolean;
  /** 부서지는 물건의 체력 */
  hp?: number;
  /** 부서지면 떨어뜨리는 것 */
  drop?: Array<{ kind: PickupKind; chance: number; value?: number }>;
  /** 방장에서만. 부서진 직후 (drop·burst 뒤) */
  onBreak?(prop: Prop, ctx: EnemyCtx): void;
  /**
   * 부서지면 터진다. 닭은 그 자리에서 곧바로 맞고(enemyDamage, 스탯 미적용),
   * 밤손님에게는 0.45초 전조 원 뒤에 playerDamage 가 들어간다. zone 이 있으면 그 자리에 닭의 장판을 남긴다
   * (zone 의 x·y 는 무시하고 부서진 자리에 깐다).
   */
  burst?: {
    radius: number;
    /** 닭에게 곧바로 (초경 기준. 길목의 닭 체력 배율이 곱해진다) */
    enemyDamage: number;
    /** 밤손님에게 전조 0.45초 뒤 (초경 기준. 길목 위협 배율이 곱해진다) */
    playerDamage: number;
    /** 닭이 맞는 피해의 기운 (기본 phys) */
    element?: Element;
    /** 닭에게 거는 상태이상 (스탯 미적용) */
    status?: StatusApply[];
    zone?: Omit<ZoneSpec, 'x' | 'y'> & {
      x?: number;
      y?: number;
      /**
       * 남은 장판이 닭도 친다: 틱마다 이만큼(초경 기준. 길목의 닭 체력 배율이 곱해진다, 스탯 없음, 기운은 zone.element).
       * 쓰러진 닭은 소품을 부순 밤손님이 잡은 것으로 친다. 생략하면 밤손님만 맞는다
       */
      enemyDamage?: number;
    };
  };
}

export interface SpawnEntry {
  enemy: string;
  /** 위협 예산에서 차지하는 값 (병아리 1, 장닭 4, 정예 12…) */
  cost: number;
  weight: number;
  /** 이 경 안에서 몇 번째 길목부터 [부터, 까지]. 생략 시 전부 */
  nodes?: [number, number];
  /** 무리의 대장으로만 / 졸개로만 */
  role?: 'leader' | 'minion';
  /** 'heir' = 무리를 세울 때 서열 1(대장 바로 아래, 다음 대장감)에 선다 */
  rank?: 'heir';
}

/** 한 경(更)의 무대. */
export interface BiomeDef {
  id: string;
  /** 1..5 */
  act: number;
  name: LText;
  /** 경 이름 옆 한 줄. 예: "닭장 마을" */
  place: LText;
  /** 지도의 경 이름표 아래 한 줄 (≤ 34자). 없으면 화면이 그 경(baseAct)의 기본 줄을 쓴다 */
  line?: LText;
  /** 바닥 그림 (src/render/ground 의 이름) */
  ground: string;
  /**
   * 화면 분위기 색. night 는 어둠의 빛깔만 정하고 깊이는 모든 경이 같다(약 44%).
   * depth 를 적으면 그 깊이로 가라앉는다(0.3~0.62, 클수록 어둡다): 가장 어두운 경처럼 일부러 정할 때만
   */
  ambient: { night: Color; fog: Color; light: Color; depth?: number };
  props: Array<{ prop: string; density: number }>;
  spawns: SpawnEntry[];
  /** 사냥 길목의 정예 (EnemyDef id, tier 'elite') */
  elites: string[];
  /** 이 경에서 나올 수 있는 우두머리 */
  bosses: string[];
  /** 싸움터 크기 범위 */
  arena: { w: [number, number]; h: [number, number] };
  /** 음악 장단: 0 굿거리 · 1 자진모리 · 2 휘모리 · 3 엇모리 · 4 세마치 */
  jangdan: number;
}

// ── 사건·이야기·난이도·굴 ────────────────────────────────────────────────────

export type EventOutcome =
  | { type: 'heal'; pct: number }
  | { type: 'hurt'; pct: number }
  | { type: 'maxHp'; add: number }
  | { type: 'coins'; add: number }
  | { type: 'card'; rank?: CardRank; suit?: Suit; id?: string }
  | { type: 'loseCard' }
  | { type: 'skillUp' }
  | { type: 'weaponUp' }
  | { type: 'mods'; mods: StatMod[]; note: LText }
  | { type: 'feathers'; add: number }
  | { type: 'lore'; id: string }
  /**
   * 사건 뒤에 싸움이 붙는다. elite 면 그 경의 정예 하나를 사냥한다.
   * enemy 를 주면 그 닭(EnemyDef id)을 사냥감으로 집어 부른다 (elite 와 상관없이 사냥이 된다).
   */
  | { type: 'fight'; elite?: boolean; enemy?: string }
  /** p 의 확률로 win, 아니면 lose. winAfter · loseAfter 를 주면 걸린 쪽의 한 줄이 EventChoice.after 를 대신한다 */
  | { type: 'chance'; p: number; win: EventOutcome[]; lose: EventOutcome[]; winAfter?: LText; loseAfter?: LText };

export interface EventChoice {
  /** 고를 말 (≤ 16자) */
  label: LText;
  /** 결과 귀띔 (≤ 20자). 예: "체력을 조금 잃는다" */
  hint?: LText;
  /** 엽전이 이만큼 있어야 고를 수 있다 */
  cost?: number;
  /** 'card' = 쥔 패가 한 장도 없으면 고를 수 없다 (화면은 흐리게) */
  needs?: 'card';
  outcome: EventOutcome[];
  /** 고른 뒤 한 줄 */
  after?: LText;
}

/** 길목의 사건. 짧게: 본문은 최대 3줄, 줄마다 ≤ 40자. */
export interface EventDef {
  id: string;
  title: LText;
  body: LText[];
  icon: IconSpec;
  /** 나올 수 있는 경. 생략 시 전부 */
  acts?: number[];
  /** 한 판에 한 번만 (기본 true) */
  weight?: number;
  choices: EventChoice[];
}

/** 이야기 한 토막. 이야기꾼의 목소리로, 한 줄 ≤ 40자, 최대 5줄. */
export interface StoryDef {
  id: string;
  /**
   * 언제 나오는가.
   *  'intro' 첫 판 시작 · 'act:N' N경에 들어설 때 · 'boss:<id>' 그 우두머리를 처음 잡았을 때
   *  'dawn:N' N번째로 날이 밝았을 때(졌을 때) · 'win:N' N번째로 밤을 지켰을 때 · 'char:<id>' 그 밤손님을 처음 골랐을 때
   */
  when: string;
  lines: LText[];
  /** 도감에 놓이는 순서 (작을수록 앞). 없으면 id 순으로 그 뒤에 */
  order?: number;
}

/** 도감의 이야기 조각. 조건을 채우면 열린다. */
export interface LoreDef {
  id: string;
  title: LText;
  lines: LText[];
  /** 여는 조건: 통계 카운터가 값 이상 */
  when: { counter: string; gte: number };
  /** 도감에 놓이는 순서 (작을수록 앞). 없으면 id 순으로 그 뒤에 */
  order?: number;
}

/** 판 전체에 걸리는 수치 조정 (난이도·변덕) */
export interface RunMods {
  enemyHp: number;
  enemyDamage: number;
  enemySpeed: number;
  spawnRate: number;
  eliteChance: number;
  bossHp: number;
  xp: number;
  coins: number;
  healing: number;
  /** 대장을 물려받을 때 붙는 수식어 수 가산 */
  extraAffixes: number;
  /** 울음 속도 배율 */
  crowSpeed: number;
  /** 밤손님 전원에게 걸리는 보정 */
  playerMods: StatMod[];
  /** 그 밖의 규칙 깃발 (엔진·콘텐츠가 약속한 이름) */
  flags: Record<string, boolean>;
}

/**
 * 깊이(난이도 단계)와 변덕(선택 규칙).
 * kind 'depth' 는 깊이 N 이상에서 누적 적용, 'whim' 은 직접 켜는 규칙.
 */
export interface MutatorDef extends Described {
  id: string;
  kind: 'depth' | 'whim';
  /** depth: 몇 단계에서 켜지는가 (1..20) */
  depth?: number;
  /** whim: 켜면 깃털 보상 배율에 더해지는 값. 불리한 규칙은 +, 유리한 규칙은 − */
  bounty?: number;
  /**
   * whim: 여는 업적 id. 풀리기 전에는 굴의 변덕 고르기에 자물쇠로 보인다(오늘 밤 판에는 잠긴 채로도 나온다).
   * 없으면 처음부터 열려 있다. kind 'depth' 는 쓰지 않는다(깊이는 max:depthWon 으로 연다)
   */
  unlock?: string;
  apply(mods: RunMods): void;
}

/** 굴(거점)에서 깃털로 사는 영구 강화. */
export interface MetaUpgradeDef extends Described {
  id: string;
  icon: IconSpec;
  maxRank: number;
  /** rank(0부터) → 다음 단계 값 */
  cost(rank: number): number;
  currency: 'feathers' | 'eggs';
  /** 현재 단계 → 보정치 */
  mods?(rank: number): StatMod[];
  /** 스탯이 아닌 효과의 이름표 (엔진이 약속한 이름). 예: 'startCard', 'extraChoice' */
  perk?: string;
  /** 선행 강화 */
  requires?: { id: string; rank: number };
  /** 강화판에서의 자리 (열, 행) */
  at: [number, number];
}

export interface AchievementDef extends Described {
  id: string;
  /** 달성 전에는 내용이 가려진다 */
  hidden?: boolean;
  /** 통계 카운터가 값 이상이면 달성 */
  goal: { counter: string; gte: number };
  reward?: { feathers?: number; eggs?: number };
  /** 업적 장부에 놓이는 순서 (작을수록 앞). 없으면 id 순으로 그 뒤에 */
  order?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// E. 판 진행
// ─────────────────────────────────────────────────────────────────────────────

export type NodeKind = 'fight' | 'hunt' | 'event' | 'shop' | 'rest' | 'chest' | 'boss';

/**
 * 싸움 한 번의 주문서. 판 진행 층이 만들어 World.beginCombat 에 넘긴다.
 * hpMul·damageMul·speedMul·budget 은 깊이·경·인원수를 이미 곱한 값이다 — 엔진은 그대로 쓴다.
 * mods 가운데 enemyDamage · enemySpeed · crowSpeed · xp · coins · healing · extraAffixes · eliteChance · playerMods 는
 * 엔진이 직접 읽어 곱한다(위 배율에 미리 곱해 넣지 않는다). enemyHp · bossHp · spawnRate 는 판 진행 층이 hpMul·budget 에 넣는다.
 */
export interface CombatSpec {
  seed: number;
  biomeId: string;
  act: number;
  /** 이 경 안에서 몇 번째 길목인가 (0부터). SpawnEntry.nodes 판정에 쓴다 */
  nodeIndex: number;
  kind: 'fight' | 'hunt' | 'boss';
  objective: ObjectiveKind;
  bossId?: string;
  eliteId?: string;
  hpMul: number;
  /**
   * 고정 수치가 기준으로 삼는 체력 배율 (scaling.ts flatBaseHp). PlayerCtx.baseHpMul 로 보인다.
   * 생략하면 경 배율(actHpMul)을 쓴다 — 시험용 싸움터가 그렇다(hpMul 1 이 초경 닭 그대로)
   */
  baseHpMul?: number;
  damageMul: number;
  speedMul: number;
  /** 무리 하나에 쓰는 위협 예산 (SpawnEntry.cost 단위) */
  budget: number;
  mods: RunMods;
  /** 판 전체에서 지나온 길목 수. AffixDef.minDepth 판정에 쓴다. 생략 시 (act − 1) × 8 + nodeIndex */
  depth?: number;
  /**
   * 우두머리 둘(doubleBoss): 첫 우두머리가 쓰러지면 같은 싸움터에 이 우두머리가 잇달아 선다.
   * 싸움은 둘째까지 쓰러져야 끝난다(사이에 회복 · 보상 없음)
   */
  bossNext?: string;
}

export interface MapNode {
  id: number;
  kind: NodeKind;
  /** 열(진행 방향) 0.. · 행 0.. */
  col: number;
  row: number;
  /** 다음에 갈 수 있는 길목 id */
  next: number[];
  /** fight: 목표 */
  objective?: ObjectiveKind;
  /** boss: 미리 정해진 우두머리 */
  bossId?: string;
  /** boss: 우두머리 둘(doubleBoss) 일 때 같은 싸움에 잇달아 서는 둘째 */
  bossNext?: string;
  /** hunt: 지도를 지을 때 씨앗으로 미리 정한 사냥감 (EnemyDef id). 없으면 들어설 때 고른다 */
  eliteId?: string;
  /** event: 지도를 지을 때 씨앗으로 미리 정한 사건 (EventDef id). 없거나 이미 나온 것이면 들어설 때 고른다 */
  eventId?: string;
  visited: boolean;
}

export interface RunMap {
  act: number;
  nodes: MapNode[];
  /** 지금 서 있는 길목 (-1 = 아직 출발 전) */
  at: number;
}

export type RunMode = 'story' | 'endless' | 'daily' | 'custom';

/** 고를 것 하나. UI 는 kind/id 로 정의를 찾아 그린다. */
export interface UpgradeOption {
  kind: 'card' | 'skill' | 'skillUp' | 'weaponUp' | 'awakenWeapon' | 'awakenSkill' | 'weaponSwap' | 'skillSwap' | 'boon';
  /** 정의 id (boon 은 'heal' | 'coins' | 'maxHp') */
  id: string;
  /** 고르면 될 단계/장수 */
  level: number;
  /** skillSwap: 내려놓는 재주 id (그 자리에 id 가 그 단계 그대로 들어선다) */
  from?: string;
}

export interface ShopItem {
  option: UpgradeOption | { kind: 'heal' | 'removeCard' | 'reroll'; id: string; level: number };
  price: number;
  sold: boolean;
}

/**
 * 길목에서 실제로 일어난 일 한 가지. 사건을 고른 뒤 화면이 결과 줄로 보여 준다
 * (확률이 걸린 사건, 무작위로 받은 패처럼 고르기 전에는 알 수 없는 것들).
 *  n 은 실제로 바뀐 양(회복한 체력, 잃은 체력, 늘어난 최대 체력, 엽전, 깃털), id 는 정의 id.
 */
export type RunGain =
  | { type: 'heal' | 'hurt' | 'maxHp' | 'coins' | 'feathers'; n: number }
  | { type: 'card' | 'loseCard' | 'skillUp' | 'weaponUp' | 'lore'; id: string }
  | { type: 'mods'; note: LText }
  | { type: 'fight'; elite: boolean };

/** 지금 이 기기의 밤손님이 골라야 하는 것 */
export type Offer =
  | {
      kind: 'levelup';
      options: UpgradeOption[];
      rerolls: number;
      banishes: number;
      pending: number;
      /** 엎어 둔 패(blindCards): 패는 뒷면(기운 색 · 급 테두리)만 보인다 */
      blind?: boolean;
    }
  | {
      kind: 'reward';
      options: UpgradeOption[];
      coins: number;
      from: NodeKind;
      /** 우두머리를 잡고 실제로 회복한 체력 */
      heal?: number;
      /** 이 싸움이 판 결과에 보탠 황금알 */
      eggs?: number;
      /** 아무것도 챙기지 않고 넘기면(skipOffer) 받는 엽전 (배율 적용 뒤) */
      skipCoins?: number;
      /** 엎어 둔 패(blindCards): 패는 뒷면(기운 색 · 급 테두리)만 보인다 */
      blind?: boolean;
      /** 판을 열 때 받는 것 (특전 startKkut: 열끗 셋 가운데 하나. 넘길 수 있다) */
      opening?: boolean;
    }
  | {
      kind: 'shop';
      items: ShopItem[];
      rerollPrice: number;
      /** 장에 들면서 받은 것 (특전 interest: 곗돈 엽전) */
      gains?: RunGain[];
    }
  | {
      kind: 'event';
      eventId: string;
      /** 말마다 지금 고를 수 있는가 (엽전 cost · 패 needs). 없으면 화면이 엽전만 본다 */
      open?: boolean[];
      resolved: number | null;
      after: LText | null;
      /** 고른 뒤 실제로 일어난 일 (resolved 가 정해진 뒤에만) */
      gains?: RunGain[];
    }
  | {
      kind: 'rest';
      canHeal: boolean;
      canTrain: boolean;
      /** 단련을 고르면 오르는 것 (연장, 연장이 다 올랐으면 재주 하나). 올릴 것이 없으면 null */
      train?: UpgradeOption | null;
      /** 쉬면 실제로 채워지는 체력 (canHeal 일 때만) */
      heal?: number;
    };

export type RunPhase =
  | 'map' // 길목 고르기
  | 'combat'
  | 'levelup' // 싸움 중 멈춰서 고르기
  | 'offer' // 보상·장터·사건·쉼터
  | 'story' // 이야기 토막
  | 'ended';

export interface RunResult {
  won: boolean;
  /** 어디서 끝났나 */
  act: number;
  /**
   * 실제로 나아간 만큼: 넘긴 경의 수 + 지금 경에서 끝낸 길목의 몫(0 이상 1 미만). 숙련은 이것으로 센다.
   * 이경에 막 들어서 쓰러지면 1, 이경 한가운데면 1.5 남짓. 없으면(예전 결과) act - 1 로 본다
   */
  reach?: number;
  /** 길목 하나도 끝내지 않고 스스로 그만둔 판. 굴에 아무것도 남기지 않는다(시작하자마자 접어 숙련·깃털·판 수를 쌓지 못하게) */
  idle?: boolean;
  depth: number;
  time: number;
  kills: number;
  bossKills: string[];
  /** 누구에게 */
  killedBy: string | null;
  level: number;
  feathers: number;
  eggs: number;
  accountXp: number;
  /** 통계 카운터 증가분 (업적·도감용) */
  counters: Record<string, number>;
  /** 이번 판의 구성 (결과 화면) */
  build: { charId: string; weapon: WeaponInstance; skills: SkillInstance[]; cards: CardStack[]; sets: string[] };
}

export interface RunConfig {
  seed: string;
  mode: RunMode;
  /** 깊이 0..20 */
  depth: number;
  whims: string[];
  players: Array<{ slot: number; name: string; charId: string; weaponId?: string; local: boolean }>;
  /** 굴의 영구 강화·밤눈에서 온 보정치 (슬롯별) */
  metaMods: StatMod[][];
  /** 굴의 특전 이름표 (슬롯별) */
  perks: string[][];
  /** 해금된 콘텐츠 id. 고르기에 나올 수 있는 것들 */
  unlocked: string[];
}

export interface RunState {
  readonly config: RunConfig;
  readonly phase: RunPhase;
  /** 1.. (끝없는 밤은 6 이상) */
  readonly act: number;
  /** 지나온 길목 수 */
  readonly depth: number;
  readonly time: number;
  readonly map: RunMap;
  readonly mods: RunMods;
  /** 팀이 함께 쓰는 낟알 */
  readonly xp: number;
  readonly xpNext: number;
  readonly level: number;
  /** 이 기기 밤손님의 고르기 (없으면 null) */
  readonly offer: Offer | null;
  /** 보여 줄 이야기 토막 id */
  readonly storyId: string | null;
  readonly result: RunResult | null;
}
