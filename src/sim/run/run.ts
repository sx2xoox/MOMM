/**
 * 한 판. 첫 길목에서 "날이 밝았다" 또는 "밤을 지켰다"까지, 싸움과 싸움 사이의 모든 것.
 *
 *  지도에서 길목을 고른다 → 싸움(World) / 사건 / 장터 / 쉼터 / 보따리 → 보상을 고른다 → 다시 지도.
 *  경의 끝에는 우두머리가 있고, 오경의 우두머리(와 끝 우두머리)를 넘기면 판이 끝난다. 끝없는 밤은 끝이 없다.
 *
 * 이 층은 방장에서 돈다. 고를 것(Offer)은 이 기기의 밤손님 몫만 짓고, 남의 기기의 밤손님은
 * waitingOn 에 올려 두었다가 그쪽이 다 골랐다고 알려 오면(remoteDone) 넘어간다 — 전송은 net 의 일이다.
 * 판의 상태는 전부 평범한 값이라 그대로 직렬화된다(serialize, view).
 */
import { hashString, Rng } from '@/core/rng';
import type { InputFrame } from '@/input/types';
import { Biomes, Bosses, Cards, Characters, Enemies, Events, Mutators, Skills, Weapons } from '../registry';
import { DT } from '../types';
import type {
  CardStack,
  CombatSpec,
  CombatState,
  KillEvent,
  LText,
  MapNode,
  NodeKind,
  ObjectiveKind,
  Offer,
  PickupKind,
  RunConfig,
  RunGain,
  RunMap,
  RunMods,
  RunPhase,
  RunResult,
  RunState,
  ShopItem,
  StatMod,
  UpgradeOption,
} from '../types';
import { cardCount, cardStacks, giveCard, maxStacksOf, removeCard, restoreBuild, upgradeSkill, upgradeWeapon, BUFF_MARK, MAX_LEVEL } from '../build';
import type { SimPlayer } from '../internal';
import { baseRunMods } from '../mods';
import { syncStats } from '../players';
import { World } from '../world';
import { baseAct, choiceOpen, eventPool, pickEvent, rollOutcomes, storyDue } from './events';
import type { PlainOutcome } from './events';
import { actBossCol, generateMap, MAP_COLS, nextNodes, SHORT_MAP_COLS } from './map';
import {
  applyOption,
  healOutside,
  isOpen,
  kkutOptions,
  levelUpOptions,
  replacementOption,
  rewardOptions,
  shopGoods,
  shopServices,
  trainOption,
} from './offers';
import type { OfferCtx, ShopTerms } from './offers';
import {
  accountXpFor,
  ACT_HEAL_STEP,
  BOSS_HEAL,
  combatSpec,
  eggsFor,
  feathersFor,
  INTEREST_CAP,
  INTEREST_RATE,
  LAST_ACT,
  nodeFeathers,
  REROLL_PRICE,
  REROLL_STEP,
  REST_HEAL,
  REST_HEAL_BOOSTED,
  rewardCoins,
  price,
  SHOP_HEAL,
  skipCoins,
  xpToNext,
} from './scaling';

/** 마지막 경의 우두머리 뒤에 서는 끝 우두머리 (있을 때만) */
export const FINAL_BOSS = 'cheotdak';
/**
 * 숨은 우두머리. 지도에 미리 서지 않는다: 끝 우두머리를 넘긴 싸움에서 그 우두머리가 울음을 한 번도 다 울지 못했고
 * (world.bossCrowsDone === 0) 이 우두머리가 풀려 있으면, 그 자리에 길목 하나로 이어 붙는다.
 * 여기서 져도 판은 이긴 판이다(killedBy 만 남는다).
 */
export const HIDDEN_BOSS = 'eomi';
/** 숨은 우두머리가 이어 붙을 때 이야기꾼이 띄우는 두 줄 (이야기 토막처럼 storyId 로 나온다. 혼자일 때만) */
export const OMEN_STORY = 'omen:eomi';
export const OMEN_LINES: Readonly<Record<string, readonly LText[]>> = {
  [OMEN_STORY]: [{ ko: '첫닭이 끝내 울지 않았다.' }, { ko: '그런데 뿌리 밑이 밝아 온다.' }],
};
/** 빠른 밤(quickNight): 싸움 동안 게임 고리가 화면 한 장에 이만큼 틱을 돈다 (함께하기는 방장을 따른다) */
export const QUICK_NIGHT_PACE = 1.5;
/** 판 저장 꼴. 1 → 2: 지도 길목에 bossNext · eliteId · eventId 가 붙을 수 있다 (1 은 그대로 읽는다) */
export const RUN_SAVE_VERSION = 2;
const READABLE_SAVES: readonly number[] = [1, 2];

/**
 * 판 진행 층이 아는 특전 이름표 (MetaUpgradeDef.perk). 뒤에 ':n' 이 붙으면 n 단계다.
 *  extraChoice   단계가 오를 때 고를 것이 하나 더 보인다
 *  startCard     피 패 n 장을 들고 떠난다
 *  startCoins    엽전 25 × n 개를 들고 떠난다
 *  shopDiscount  장터 값이 8% × n 만큼 싸다 (40% 까지)
 *  restBoost     쉼터에서 35% 대신 50% 를 채운다
 *  actHeal       우두머리 뒤 회복 몫 0.5 → 0.5 + 0.15 × n
 *  scout         1: 지도의 우두머리 길목에 그 우두머리가 보인다 · 2: 사냥의 정예와 사건 이름도 보인다 (RunView.scout)
 *  startSkill    시작 재주가 1 + n 단계로 (5 까지)
 *  startWeapon   시작 연장이 2단계로
 *  interest      장에 들 때 엽전 min(floor(가진 엽전 × 0.1n), 15n) (shop Offer.gains 에 보인다)
 *  startKkut     판을 열 때(시작 패 뒤) 열끗 셋 가운데 하나를 고른다 (넘길 수 있다. 풀린 패에서만)
 */
export const PERKS = [
  'extraChoice',
  'startCard',
  'startCoins',
  'shopDiscount',
  'restBoost',
  'actHeal',
  'scout',
  'startSkill',
  'startWeapon',
  'interest',
  'startKkut',
] as const;

/**
 * 판 진행 층이 읽는 규칙 깃발 (RunMods.flags). 변덕이 켠다.
 *  fewerChoices  단계가 오를 때 고를 것이 하나 덜 보인다 (둘까지)
 *  noRestHeal    쉼터에서 체력을 채울 수 없다 (단련만)
 *  costlyShop    장터 값이 1.5배
 *  extraHunt     경마다 사냥 길목이 하나 더
 *  allSilence    싸움 길목의 목표가 늘 울음 끊기
 *  doubleBoss    경의 우두머리 둘이 한 싸움터에서 잇달아 (사이에 회복 · 보상 없음, 보상은 끝에 한 번. 끝 우두머리는 따로)
 *  blindCards    고르기 · 보상의 패가 피 → 띠, 띠 → 열끗으로 오르고 뒷면(기운 색 · 급)만 보인다 (Offer.blind. 장은 그대로)
 *  quickNight    싸움 동안 게임 고리가 화면 한 장에 1.5틱 (QUICK_NIGHT_PACE. 게임 고리가 읽는다)
 *  shortActs     우두머리 앞 열이 7 → 4
 *  noShops       지도의 장 길목이 쉼터가 된다 (엽전 줍기 → 낟알은 싸움 엔진)
 * 싸움 엔진이 읽는 깃발 (CombatSpec.mods 로 싸움터에 든다. src/sim/mods.ts 의 COMBAT_FLAGS)
 *  crowStubborn  맞은 울음닭의 울음이 덜 깎인다 (1.5 → 0.75)
 *  bossEscort    우두머리 싸움에 15초부터 30초마다 대장 있는 무리 (어미 빼고)
 *  dawnLingers   다 운 자리에 원 110(우두머리 160) · 4초 · 초당 8 의 불길
 *  eliteRaid     셋째 길목부터 여느 싸움의 진행 40% 에 정예 무리 하나
 *  bossCrows     25초 동안 울지 않은 우두머리가 무늬 뒤에 운다 (첫닭 · 어미 빼고)
 *  quickHeir     대장을 잃은 무리가 0.4초 굳고 0.9초에 물려받는다
 *  dawnQuick     울음 끊기 길목의 거짓 새벽이 다 운 울음 둘에 온다
 *  twoLeaders    넷 이상 무리의 서열 0 · 1 이 둘 다 대장
 *  lowestLeads   서열을 급 · 체력이 낮은 순으로 매긴다
 *  noFodderXp    잔챙이는 낟알 0, 다른 닭은 낟알 ×1.3
 *  crowBounty    울음이 끊긴 자리에 엽전 3 · 낟알 5
 *  skillEcho     재주의 cast 가 0.3초 뒤 한 번 더 나간다 (cast 없는 재주는 재주 피해 +60%)
 *  noShops       엽전을 주우면 낟알(값 × 2)이 든다 (지도의 장 → 쉼터는 판 진행 층)
 *  heavyPurse    가진 엽전 20 마다 걸음 −1%, −30% 까지
 */
export const RUN_FLAGS = [
  'fewerChoices',
  'noRestHeal',
  'costlyShop',
  'extraHunt',
  'crowStubborn',
  'bossEscort',
  'dawnLingers',
  'eliteRaid',
  'bossCrows',
  'quickHeir',
  'dawnQuick',
  'twoLeaders',
  'lowestLeads',
  'noFodderXp',
  'crowBounty',
  'skillEcho',
  'noShops',
  'heavyPurse',
  'allSilence',
  'doubleBoss',
  'blindCards',
  'quickNight',
  'shortActs',
] as const;

export interface RunHooks {
  /** 화면을 다시 읽을 때: 국면이 바뀌었거나, 같은 국면 안에서 고를 것·이야기 토막이 바뀌었다 */
  phase(p: RunPhase): void;
  /** 통계 카운터가 올랐다. 'max:' 로 시작하면 지금까지의 최댓값이다 */
  counter(key: string, n: number): void;
  /** 우두머리와의 싸움이 막 시작됐다 */
  bossIntro(bossId: string): void;
  /** 길목 경계(지도)에 섰다. 이때 serialize() 로 이어하기를 남긴다 */
  saved(): void;
  ended(result: RunResult): void;
  /** 이 이야기 토막을 전에 본 적이 있는가 (굴의 기록: meta.storySeen). 주지 않으면 "본 적 없다" */
  seenStory(id: string): boolean;
  /** 함께하기: 다른 기기가 따라야 할 판의 흐름 (RunFlow). 전송은 net 의 일이다. 혼자면 들을 이가 없다 */
  flow(f: RunFlow): void;
}

/**
 * 함께하기에서 판의 흐름을 맞추는 말. 손님 기기의 판(Run.create(…, { guest: true }))은 스스로 나아가지 않고
 * 방장의 말을 follow() 로 받아 같은 길을 밟는다. 고르기(단계 올림·보상·장터·쉼터)는 기기마다 제 밤손님 몫을 짓고 고른다.
 *  방장 → 손님  node 길목을 골랐다 · step 싸움 한 틱의 결과(오른 단계, 목표 달성) · event 사건에서 고른 말(-1 = 고르지 않고 지나감)
 *               wait 아직 고르는 자리 · go 고르기 n 번째 판이 모두 끝났다 · end 판이 끝났다 · sync 길목 경계의 판 모습
 *  손님 → 방장  done 내 몫의 고르기 n 을 마쳤다 · wish 지도에서 이 길목이 좋겠다
 */
export type RunFlow =
  | { t: 'node'; id: number }
  | { t: 'step'; level: number; cleared: boolean; crows?: number }
  | { t: 'event'; index: number }
  | { t: 'wait'; n: number; slots: number[] }
  | { t: 'go'; n: number }
  | { t: 'end'; won: boolean; killedBy: string | null }
  | { t: 'sync'; act: number; depth: number; biomeId: string; map: RunMap; level: number; xp: number }
  | { t: 'done'; n: number }
  | { t: 'wish'; id: number };

/**
 * [손님 → 혼자] 방장이 나간 때 이 길목을 다시 세우지 않고 이어 갈 자리 (Run.handoff 가 뜨고 Run.resume 이 받는다).
 *  phase  cleared: 싸움이 막 닫혔다 · levelup: 싸움 끝의 단계 올림을 고르는 중 · offer: 보상 · 장터 · 쉼터 · 보따리를 고르는 중
 */
export interface RunResume {
  phase: 'cleared' | 'levelup' | 'offer';
  /** 자리(새 번호)마다 아직 고를 것 (앞에서부터) */
  queues: Offer[][];
  /** 자리마다 싸움터에서 주워 아직 열지 않은 보따리 */
  chests: number[];
  /** 이르러야 할 단계 (방장이 이미 올린 것) */
  level: number;
  /** 아직 열지 않은 단계 올림 */
  levels: number;
  /** 싸움의 보상을 아직 짓지 않았다 (다 고르면 보상, 아니면 길목을 떠난다) */
  reward: boolean;
  /** 보상을 지을 때 쓰는 싸움의 기록 */
  from: 'fight' | 'hunt' | 'boss';
  bosses: string[];
  /** 이 싸움에서 받은 피해 (우두머리를 한 대도 맞지 않고 잡았는가) */
  hurt: number;
  /** 끝 우두머리가 다 운 울음 수 */
  crows: number;
  /** 싸움터의 목표 쪽지 (되살린 판의 HUD 도 닫힌 싸움의 목표 · 시간 · 다 함을 그대로 보인다) */
  combat?: CombatState;
}

const NO_HOOKS: RunHooks = {
  phase() {},
  counter() {},
  bossIntro() {},
  saved() {},
  ended() {},
  seenStory: () => false,
  flow() {},
};

/** 자리 하나(밤손님 하나)가 판 내내 지니는 것 */
interface Seat {
  slot: number;
  /** 이 밤손님이 지금 골라야 하는 것들 (앞에서부터) */
  queue: Offer[];
  rerollsUsed: number;
  banishesUsed: number;
  /** 치운 것 ('card:<id>' · 'skill:<id>') */
  banished: string[];
  /** 사건·덤으로 얻어 판이 끝날 때까지 가는 보정 */
  boons: StatMod[];
  /** boons 가운데 사건이 건 것의 설명 */
  notes: LText[];
  /** 싸움 중에 주운 보따리 — 싸움이 끝나면 하나씩 연다 */
  chests: number;
}

interface SavedSeat {
  slot: number;
  hp: number;
  coins: number;
  weapon: { defId: string; level: number; awakened: boolean };
  skills: Array<{ defId: string; level: number; awakened: boolean }>;
  cards: CardStack[];
  counters: Record<string, Record<string, number>>;
  revivesUsed: number;
  kills: number;
  damageDealt: number;
  damageTaken: number;
  rerollsUsed: number;
  banishesUsed: number;
  banished: string[];
  boons: StatMod[];
  notes: LText[];
  /** 콘텐츠가 스스로 건 보정 ('card:<id>#<key>' 꼴의 출처) */
  kept: Record<string, StatMod[]>;
}

interface SavedState {
  v: number;
  config: RunConfig;
  act: number;
  depth: number;
  time: number;
  xp: number;
  level: number;
  biomeId: string;
  map: RunMap;
  fights: number;
  streams: Record<string, [number, number, number, number]>;
  seats: SavedSeat[];
  seenEvents: string[];
  storyShown: string[];
  bossKills: string[];
  bossSeen: string[];
  counters: Record<string, number>;
  kills: number;
  nodeFeathers: number;
  bonusFeathers: number;
  bonusEggs: number;
  actBossKills: number;
  actsCleared: number;
  noHitBosses: number;
}

/** 손님 기기·화면이 읽기 좋은, 판의 겉모습 (전부 평범한 값) */
export interface RunView {
  phase: RunPhase;
  mode: RunConfig['mode'];
  act: number;
  depth: number;
  time: number;
  biomeId: string;
  map: RunMap;
  mods: RunMods;
  xp: number;
  xpNext: number;
  level: number;
  storyId: string | null;
  waitingOn: number[];
  bossKills: string[];
  /** 망루(특전 scout) 단계: 1 지도에 우두머리 · 2 사냥의 정예와 사건 이름까지 (이 기기 밤손님 가운데 가장 높은 것) */
  scout: number;
}

function perkRank(perks: readonly string[], name: string): number {
  let best = 0;
  for (const tag of perks) {
    if (tag === name) best = Math.max(best, 1);
    else if (tag.startsWith(`${name}:`)) {
      const n = Number(tag.slice(name.length + 1));
      if (Number.isInteger(n) && n > 0) best = Math.max(best, n);
    }
  }
  return best;
}

/** 쉼터에서 쉬면 채우는 몫 (최대 체력 대비) */
function restShare(p: SimPlayer): number {
  return perkRank(p.perks, 'restBoost') > 0 ? REST_HEAL_BOOSTED : REST_HEAL;
}

/** 우두머리를 넘긴 뒤 채우는 몫 (최대 체력 대비). 약탕기(actHeal:n)가 단계마다 0.15 를 더한다 */
function bossHealShare(p: SimPlayer): number {
  return BOSS_HEAL + ACT_HEAL_STEP * perkRank(p.perks, 'actHeal');
}

/** 곗돈(interest:n): 장에 들 때 붙는 엽전 */
export function interestOn(coins: number, rank: number): number {
  if (!(rank > 0) || !(coins > 0)) return 0;
  return Math.min(Math.floor(coins * INTEREST_RATE * rank), INTEREST_CAP * rank);
}

/** 깊이와 변덕을 반영한 판의 수치 */
export function buildRunMods(depth: number, whims: readonly string[]): { mods: RunMods; bounty: number } {
  const mods = baseRunMods();
  const steps = Mutators.all()
    .filter((m) => m.kind === 'depth' && (m.depth ?? 1) <= depth)
    .sort((a, b) => (a.depth ?? 1) - (b.depth ?? 1) || (a.id < b.id ? -1 : 1));
  for (const m of steps) m.apply(mods);
  let bounty = 0;
  const done = new Set<string>();
  for (const id of whims) {
    const m = Mutators.find(id);
    if (m === undefined || m.kind !== 'whim' || done.has(id)) continue;
    done.add(id);
    m.apply(mods);
    bounty += m.bounty ?? 0;
  }
  return { mods, bounty };
}

const deep = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** 콘텐츠가 스스로 걸어 둔 보정 ('<kind>:<id>#<key>' 꼴의 출처) */
function keptMods(p: SimPlayer): Record<string, StatMod[]> {
  const out: Record<string, StatMod[]> = {};
  // '#~' 는 잠깐 드는 보정(ctx.buff)이다 — 길목을 넘기지도, 저장에 싣지도 않는다
  for (const id of p.stats.sourceIds()) if (id.indexOf('#') > 0 && id.indexOf(BUFF_MARK) < 0) out[id] = p.stats.modsOf(id).slice();
  return out;
}

export class Run implements RunState {
  readonly config: RunConfig;
  readonly world: World;
  readonly mods: RunMods;
  act = 1;
  /** 지나온 길목 수 */
  depth = 0;
  /** 싸움터에서 흐른 시간(초) */
  time = 0;
  xp = 0;
  level = 1;
  map: RunMap = { act: 1, nodes: [], at: -1 };
  /** 지금 경의 무대 */
  biomeId = '';
  result: RunResult | null = null;
  /** 이번 판에 잡은 우두머리 (잡은 순서) */
  readonly bossKills: string[] = [];
  /** 이번 판에 밤손님들이 잡은 닭의 수 */
  kills = 0;

  private _phase: RunPhase = 'map';
  private readonly hooks: RunHooks;
  private readonly seats: Seat[] = [];
  private readonly unlocked: Set<string>;
  private readonly bounty: number;
  private readonly solo: boolean;
  /** 만드는 동안에는 훅을 부르지 않는다 (부르는 쪽이 아직 이 객체를 쥐지 못했다) */
  private live = false;
  private readonly streams = new Map<string, Rng>();

  private stories: string[] = [];
  private afterStory: (() => void) | null = null;
  private afterOffers: (() => void) | null = null;
  private waiting: number[] = [];

  private pendingLevels = 0;
  private flagCleared = false;
  private flagWiped = false;
  private killedBy: string | null = null;
  private fights = 0;
  private combatFrom: 'fight' | 'hunt' | 'boss' = 'fight';
  private combatBoss: string | null = null;
  /** 이 우두머리 싸움에 선 우두머리들 (선 차례. 우두머리 둘이면 둘째가 서는 대로 붙는다) */
  private combatBosses: string[] = [];
  /** 지금 싸움터의 우두머리 개체 번호 (world.combat.bossId). 바뀌면 둘째가 선 것이다 */
  private bossEntity = -1;
  private hurtAtStart = 0;
  private pendingFight: { elite: boolean; enemy?: string } | null = null;

  private readonly seenEvents = new Set<string>();
  private readonly storyShown = new Set<string>();
  private readonly bossSeen: string[] = [];
  private readonly counters: Record<string, number> = {};
  private nodeFeathers = 0;
  private bonusFeathers = 0;
  private bonusEggs = 0;
  private actBossKills = 0;
  private actsCleared = 0;
  private noHitBosses = 0;

  /** 함께하기 손님 기기의 판: 스스로 나아가지 않고 방장의 흐름(follow)을 따른다 */
  readonly guest: boolean;
  /** 함께하기(net)로 이어진 판: 고르기마다 남의 기기를 기다리고, 흐름(RunFlow)을 낸다 */
  private readonly net: boolean;
  /** 고르기 국면을 연 횟수 (함께하기에서 방장과 손님이 같은 고르기를 가리키는 번호) */
  private round = 0;
  /** [손님] 마쳤다고 알린 고르기 번호 · 방장이 넘어가라고 한 고르기 번호 */
  private doneRound = 0;
  private released = 0;
  /** [손님] 방장의 말을 따르는 중 (지도 · 사건을 이 기기가 스스로 고르지 못하게 막는 문을 연다) */
  private following = false;
  /** [손님] 받았으나 아직 받을 때가 아닌 흐름 (차례대로) */
  private readonly inbox: RunFlow[] = [];
  private draining = false;
  /** 만드는 동안 낸 흐름 (live 가 된 뒤 내보낸다) */
  private readonly unsent: RunFlow[] = [];
  /** 지금 길목에 들어서기 전의 자리 · 그때의 싸움 수 (방장이 나가 혼자 이어 갈 때 이 길목의 처음으로 돌아간다) */
  private nodeFrom = -1;
  private nodeAt = -1;
  private fightsFrom = 0;
  /**
   * 지금 열린 고르기를 마치면 길목을 떠난다 (싸움 뒤의 보상 · 장터 · 쉼터 · 보따리).
   * 방장이 나갈 때 handoff 가 이 길목을 다시 세우지 않고 남은 고르기부터 이어 가게 한다
   */
  private leavesAfter = false;
  /** 판을 스스로 그만뒀다 (함께하기에서는 끝이 아니라 방을 떠난 것이다) */
  private quitting = false;
  /**
   * 숨은 우두머리 싸움의 이어하기 (enterHidden 이 뜬다). 그 싸움은 지도를 거치지 않고 서므로, 끝 우두머리 길목을 지나온 셈을
   * 한 지도(첫닭 길목에 서서 어미 길목만 남은)를 남겨 둔다. 싸움 중에 창을 닫아도 첫닭을 다시 넘지 않고 어미 앞에서 잇는다
   */
  private hiddenSave: unknown = null;

  private constructor(config: RunConfig, hooks: Partial<RunHooks> | undefined, guest = false, net = false) {
    this.config = deep(config);
    this.hooks = {
      phase: hooks?.phase ?? NO_HOOKS.phase,
      counter: hooks?.counter ?? NO_HOOKS.counter,
      bossIntro: hooks?.bossIntro ?? NO_HOOKS.bossIntro,
      saved: hooks?.saved ?? NO_HOOKS.saved,
      ended: hooks?.ended ?? NO_HOOKS.ended,
      seenStory: hooks?.seenStory ?? NO_HOOKS.seenStory,
      flow: hooks?.flow ?? NO_HOOKS.flow,
    };
    this.guest = guest;
    this.net = guest || net;
    this.unlocked = new Set(config.unlocked);
    this.solo = config.players.length === 1;
    const built = buildRunMods(config.depth, config.whims);
    this.mods = built.mods;
    this.bounty = built.bounty;
    this.world = new World({
      seed: hashString(config.seed),
      isHost: !guest,
      hooks: {
        xp: (n) => {
          this.xp += n;
        },
        coins: (_slot, n) => {
          if (n > 0) this.bump('coins', n);
        },
        kill: (ev) => this.onKill(ev),
        counter: (key, n) => this.bump(key, n),
        cleared: () => {
          this.flagCleared = true;
        },
        wiped: (by) => {
          this.flagWiped = true;
          this.killedBy = by;
        },
        pickup: (slot, kind, value) => this.onPickup(slot, kind, value),
      },
    });
    if (config.players.length === 0) throw new Error('[run] 밤손님이 하나도 없다');
    for (const pc of config.players) {
      const weaponId = pc.weaponId !== undefined && Weapons.has(pc.weaponId) ? pc.weaponId : undefined;
      const p = this.world.addPlayer({
        slot: pc.slot,
        name: pc.name,
        charId: pc.charId,
        weaponId,
        local: pc.local,
        metaMods: config.metaMods[pc.slot] ?? [],
        perks: config.perks[pc.slot] ?? [],
      }) as SimPlayer;
      // 판의 보정은 싸움 밖(장터·쉼터)에서도 걸려 있어야 최대 체력이 길목마다 출렁이지 않는다
      p.stats.setMods('run', this.mods.playerMods);
      syncStats(p);
      p.hp = p.maxHp;
      this.seats.push({ slot: pc.slot, queue: [], rerollsUsed: 0, banishesUsed: 0, banished: [], boons: [], notes: [], chests: 0 });
    }
    this.seats.sort((a, b) => a.slot - b.slot);
  }

  // ── 만들기 · 이어하기 ─────────────────────────────────────────────────────

  /**
   * 새 판. 만드는 동안에는 훅이 불리지 않는다 — 돌려받은 뒤 phase 를 읽을 것.
   * opts.guest: 함께하기 손님 기기의 판 (세계는 닭을 굴리지 않고, 판은 방장의 흐름을 follow 로 받는다)
   * opts.net: 함께하기 방장 기기의 판 (고르기마다 손님을 기다리고, 판의 흐름을 hooks.flow 로 낸다)
   */
  static create(config: RunConfig, hooks?: Partial<RunHooks>, opts?: { guest?: boolean; net?: boolean }): Run {
    const run = new Run(config, hooks, opts?.guest === true, opts?.net === true);
    for (const seat of run.seats) {
      const p = run.playerOf(seat);
      if (!p.local) continue;
      const cards = perkRank(p.perks, 'startCard');
      const rng = run.stream(`perk:${seat.slot}`);
      for (let i = 0; i < cards; i++) {
        const pool = Cards.all().filter(
          (c) => c.rank === 'pi' && c.special !== true && isOpen(c, run.unlocked) && cardStacks(p, c.id) < maxStacksOf(c),
        );
        if (pool.length === 0) break;
        run.gainCard(p, rng.pick(pool).id);
      }
      p.coins += 25 * perkRank(p.perks, 'startCoins');
      run.startUps(p);
    }
    run.bump('max:level', 1);
    run.showStories(['intro', ...run.localChars().map((id) => `char:${id}`)], () => run.enterAct(1, true));
    run.live = true;
    for (const f of run.unsent.splice(0)) run.hooks.flow(f);
    return run;
  }

  /** 글방(startSkill:n) · 대장간(startWeapon): 시작 재주 · 연장을 올려 둔다 */
  private startUps(p: SimPlayer): void {
    if (perkRank(p.perks, 'startWeapon') > 0 && p.weapon.level < 2) upgradeWeapon(p);
    const steps = perkRank(p.perks, 'startSkill');
    const start = Characters.find(p.charId)?.startSkill;
    if (steps > 0 && start !== undefined) {
      for (let i = 0; i < steps; i++) {
        const k = p.skills.find((s) => s.defId === start);
        if (k === undefined || k.level >= MAX_LEVEL || !upgradeSkill(p, start)) break;
      }
    }
    syncStats(p);
    p.hp = p.maxHp;
  }

  /**
   * serialize() 가 남긴 것에서 판을 되살린다. 길목 경계(지도)에서 시작한다.
   * 저장이 깨졌거나 그 안의 콘텐츠가 더는 없으면 던진다 — 부르는 쪽은 저장을 버리면 된다.
   */
  static restore(saved: unknown, hooks?: Partial<RunHooks>): Run {
    const s = checkSaved(saved);
    const run = new Run(s.config, hooks);
    run.load(s);
    run.live = true;
    return run;
  }

  // ── 읽기 ──────────────────────────────────────────────────────────────────

  get phase(): RunPhase {
    return this._phase;
  }

  get xpNext(): number {
    return xpToNext(this.level, this.world.players.length);
  }

  /** 이 기기의 밤손님이 지금 골라야 하는 것. 여럿이 한 기기에 있으면 자리 순서대로 하나씩 나온다 */
  get offer(): Offer | null {
    const seat = this.chooser();
    return seat === null ? null : seat.queue[0];
  }

  /** offer 가 누구의 것인가 (자리 번호). 없으면 -1 */
  get offerSlot(): number {
    const seat = this.chooser();
    return seat === null ? -1 : seat.slot;
  }

  get storyId(): string | null {
    return this.stories.length > 0 ? this.stories[0] : null;
  }

  /** 아직 고르는 중인 남의 기기의 밤손님 (자리 번호). 비어야 다음으로 넘어간다 */
  get waitingOn(): readonly number[] {
    return this.waiting;
  }

  /** 지금 서 있는 길목 (출발 전이면 null) */
  get node(): MapNode | null {
    return this.map.at >= 0 ? (this.map.nodes[this.map.at] ?? null) : null;
  }

  /** 지도에서 지금 고를 수 있는 길목들 */
  choices(): MapNode[] {
    return this._phase === 'map' ? nextNodes(this.map) : [];
  }

  /** 이 밤손님이 사건으로 얻은 보정의 설명 (판이 끝날 때까지 간다) */
  notesOf(slot: number): readonly LText[] {
    const seat = this.seats.find((s) => s.slot === slot);
    return seat ? seat.notes : [];
  }

  /** 지금까지 쌓인 통계 카운터 (판이 끝나면 result.counters 로 나간다) */
  counter(key: string): number {
    return this.counters[key] ?? 0;
  }

  /**
   * 망루(특전 scout) 단계. 이 기기 밤손님 가운데 가장 높은 것.
   * 1 이상이면 지도의 우두머리 길목에 그 우두머리를, 2 이상이면 사냥 길목의 eliteId · 사건 길목의 eventId 이름을 보인다.
   */
  get scout(): number {
    let best = 0;
    for (const p of this.world.players) if (p.local) best = Math.max(best, perkRank(p.perks, 'scout'));
    return best;
  }

  /** 판의 겉모습을 평범한 값으로 뜬다 (손님 기기에 보내거나 화면이 읽는다) */
  view(): RunView {
    return deep({
      phase: this._phase,
      mode: this.config.mode,
      act: this.act,
      depth: this.depth,
      time: this.time,
      biomeId: this.biomeId,
      map: this.map,
      mods: this.mods,
      xp: this.xp,
      xpNext: this.xpNext,
      level: this.level,
      storyId: this.storyId,
      waitingOn: this.waiting,
      bossKills: this.bossKills,
      scout: this.scout,
    });
  }

  // ── 싸움 ──────────────────────────────────────────────────────────────────

  /** 한 틱. 싸우는 중(phase 'combat')에만 세계가 간다 */
  step(inputs: ReadonlyArray<InputFrame | null | undefined>): void {
    if (this._phase !== 'combat') return;
    this.world.step(inputs);
    this.time += DT;
    if (this.combatFrom === 'boss') this.watchBoss();
    // 손님: 단계 · 목표 · 쓰러짐은 방장이 정한다 (follow 의 step · end)
    if (this.guest) return;
    if (this.flagWiped) {
      // 숨은 우두머리에게 져도 판은 이긴 판이다: 끝 우두머리는 이미 넘었다
      if (this.combatBoss === HIDDEN_BOSS) this.finish(true, HIDDEN_BOSS);
      else this.finish(false, this.killedBy);
      return;
    }
    const level = this.level;
    this.gainLevels();
    if (this.level !== level || this.flagCleared) {
      this.emit(this.flagCleared ? { t: 'step', level: this.level, cleared: true, crows: this.world.bossCrowsDone } : { t: 'step', level: this.level, cleared: false });
    }
    if (this.pendingLevels > 0) this.openLevelUp();
    else if (this.flagCleared) this.nodeCleared();
  }

  private gainLevels(): void {
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext;
      this.level++;
      this.pendingLevels++;
      this.world.levelUp(this.level);
      this.bump('max:level', this.level);
    }
  }

  private openLevelUp(): void {
    this.world.paused = true;
    this.pendingLevels--;
    const blind = this.mods.flags.blindCards === true;
    this.openOffers(
      'levelup',
      (seat, p) => {
        const offer: Offer = {
          kind: 'levelup',
          options: levelUpOptions(p, this.offerCtx(seat, blind), this.choiceCount(p)),
          rerolls: this.rerollsLeft(seat, p),
          banishes: this.banishesLeft(seat, p),
          pending: this.pendingLevels,
        };
        if (blind) offer.blind = true;
        return [offer];
      },
      () => {
        if (this.pendingLevels > 0) {
          this.openLevelUp();
          return;
        }
        this.world.paused = false;
        if (this.flagCleared) this.nodeCleared();
        else this.setPhase('combat');
      },
    );
  }

  /** 우두머리 둘: 싸움터에 새 우두머리가 서면 기록하고 쪽지(bossIntro)를 띄운다 */
  private watchBoss(): void {
    const id = this.world.combat.bossId;
    if (id < 0 || id === this.bossEntity) return;
    this.bossEntity = id;
    const def = this.world.enemyById.get(id)?.boss?.defId;
    if (def === undefined || !Bosses.has(def)) return;
    this.combatBosses.push(def);
    this.combatBoss = def;
    if (this.live) this.hooks.bossIntro(def);
  }

  private startCombat(kind: CombatSpec['kind'], objective: ObjectiveKind, bossId?: string, eliteId?: string, bossNext?: string): void {
    const node = this.node;
    const spec = combatSpec({
      seed: this.config.seed,
      serial: this.fights++,
      biomeId: this.biomeId,
      act: this.act,
      nodeIndex: node ? node.col : 0,
      nodeId: node ? node.id : 0,
      kind,
      objective,
      bossId,
      bossNext,
      eliteId,
      mods: this.mods,
      players: this.world.players.length,
      depth: this.depth,
      difficulty: this.config.depth,
      // 숨은 우두머리는 판을 이긴 뒤의 싸움이라 깊이 몫이 이긴 몫을 바꾸지 않는다. 체력은 제곱근만 탄다:
      // 몫을 다 타면 200시간 · 깊이 20 에서 어미(172만) 싸움이 사람 손에 480–730초 걸렸다
      depthRoot: bossId === HIDDEN_BOSS,
    });
    this.flagCleared = false;
    this.flagWiped = false;
    this.killedBy = null;
    this.combatFrom = kind;
    this.combatBoss = kind === 'boss' ? (bossId ?? null) : null;
    this.combatBosses = this.combatBoss !== null ? [this.combatBoss] : [];
    this.hurtAtStart = this.damageTaken();
    this.leavesAfter = false;
    this.world.beginCombat(spec);
    this.bossEntity = this.world.combat.bossId;
    this.setPhase('combat');
    if (this.combatBoss !== null && this.live) this.hooks.bossIntro(this.combatBoss);
  }

  /** 길목의 싸움을 넘겼다: 기록하고, 보상을 고르게 한다 */
  private nodeCleared(): void {
    this.flagCleared = false;
    const from = this.combatFrom;
    const node = this.node;
    const bosses = from === 'boss' ? this.combatBosses.slice() : [];
    // 여기서 센다: 이 뒤에 판이 곧장 끝나도(finish) 다시 세지 않게 비운다
    this.combatBosses = [];
    // 쓰러져 있던 손님은 싸움이 끝나면 일어난다
    for (const p of this.world.players) {
      if (p.local && (p.downed || p.hp <= 0)) {
        p.downed = false;
        p.alive = true;
        p.revive = 0;
        p.hp = Math.max(1, Math.round(p.maxHp * 0.3));
      }
    }
    let eggs = 0;
    let quiet = false;
    if (bosses.length > 0) {
      const noHit = this.damageTaken() <= this.hurtAtStart;
      // 경의 우두머리(지도에서 맨 앞에 선 우두머리 길목)만 황금알을 센다. 우두머리 둘이면 저마다 (meta.md 2장)
      const actBosses = this.creditBosses(bosses, node);
      if (noHit) {
        for (let i = 0; i < bosses.length; i++) {
          this.noHitBosses++;
          this.bump('max:noHitBoss', this.noHitBosses);
        }
      }
      if (this.config.depth >= 1) eggs = actBosses;
      // 끝 우두머리가 울음을 한 번도 다 울지 못한 채 쓰러졌다 (world.bossCrowsDone 은 다음 싸움을 열 때까지 남는다)
      if (bosses[0] === FINAL_BOSS && this.world.bossCrowsDone === 0) {
        quiet = true;
        this.bump('quietCheotdak', 1);
      }
    }
    const stories = bosses.map((id) => `boss:${id}`);
    // 숨은 우두머리: 끝 우두머리 뒤에 길목 하나로 이어 붙고, 이야기꾼의 두 줄 뒤에 곧바로 싸움이 선다
    if (quiet && node !== null && this.hiddenOpen(node)) {
      const hidden = this.appendHidden(node);
      this.showStories(stories, () => this.enterHidden(hidden), [OMEN_STORY]);
      return;
    }
    const after = (): void => {
      this.showStories(stories, () => this.leaveNode());
    };
    // 판의 마지막 싸움 뒤에는 고를 것이 없다
    if (node !== null && this.endsRun(node)) {
      after();
      return;
    }
    const blind = this.mods.flags.blindCards === true;
    this.leavesAfter = true;
    this.openOffers(
      'offer',
      (seat, p) => {
        const coins = this.payCoins(p, rewardCoins(from, this.act));
        const options = rewardOptions(p, this.offerCtx(seat, blind), from);
        const first: Offer = { kind: 'reward', options, coins, from, skipCoins: this.coinsFor(p, skipCoins(this.act)) };
        if (blind) first.blind = true;
        if (from === 'boss') {
          first.heal = Math.round(healOutside(p, p.maxHp * bossHealShare(p), this.mods));
          if (eggs > 0) first.eggs = eggs;
        }
        return [first];
      },
      after,
    );
  }

  /** 쓰러뜨린 우두머리를 판의 기록에 올린다. 그 가운데 경의 우두머리(황금알을 세는 것)의 수를 돌려준다 */
  private creditBosses(ids: readonly string[], node: MapNode | null): number {
    for (const bossId of ids) {
      this.bossKills.push(bossId);
      if (this.bossSeen.indexOf(bossId) < 0) this.bossSeen.push(bossId);
      this.bump(`boss:${bossId}`, 1);
      this.bump('bossKills', 1);
    }
    if (node === null || node.col !== actBossCol(this.map)) return 0;
    this.actBossKills += ids.length;
    return ids.length;
  }

  /** 숨은 우두머리 길목이 붙었다 = 끝 우두머리를 이미 넘었다 (여기서 지거나 그만둬도 이긴 판이다) */
  private hiddenReached(): boolean {
    return this.config.mode !== 'endless' && this.map.nodes.some((n) => n.bossId === HIDDEN_BOSS);
  }

  /** 숨은 우두머리를 이 길목 뒤에 이어 붙일 수 있는가: 판의 끝 길목이고, 풀려 있고, 아직 붙지 않았다 */
  private hiddenOpen(node: MapNode): boolean {
    if (this.config.mode === 'endless' || node.next.length > 0) return false;
    if (!Bosses.has(HIDDEN_BOSS) || !this.unlocked.has(HIDDEN_BOSS)) return false;
    return !this.map.nodes.some((n) => n.bossId === HIDDEN_BOSS);
  }

  private appendHidden(node: MapNode): MapNode {
    const hidden: MapNode = {
      id: this.map.nodes.length,
      kind: 'boss',
      col: node.col + 1,
      row: node.row,
      next: [],
      objective: 'boss',
      bossId: HIDDEN_BOSS,
      visited: false,
    };
    this.map.nodes.push(hidden);
    node.next.push(hidden.id);
    return hidden;
  }

  /** 끝 우두머리 길목을 지나(보상 · 지도 없이) 숨은 우두머리 길목으로 곧장 들어선다 */
  private enterHidden(hidden: MapNode): void {
    this.passNode();
    // 경은 끝 우두머리가 쓰러질 때 이미 넘었다 (숨은 우두머리 길목을 떠날 때 다시 세지 않는다)
    this.actsCleared++;
    this.betweenNodes();
    // 이어하기: 아직 첫닭 길목에 선 지도. 되살리면 지도에서 어미 길목 하나만 고를 수 있고, 고르면 이 싸움이 그대로 선다
    this.hiddenSave = this.snapshot();
    this.map.at = hidden.id;
    hidden.visited = true;
    this.pendingFight = null;
    this.startCombat('boss', 'boss', HIDDEN_BOSS);
    if (this.live) this.hooks.saved();
  }

  // ── 지도 ──────────────────────────────────────────────────────────────────

  /** 지도에서 다음 길목을 고른다 */
  pickNode(nodeId: number): boolean {
    if (this._phase !== 'map') return false;
    const node = nextNodes(this.map).find((n) => n.id === nodeId);
    if (node === undefined) return false;
    // 손님은 길목을 고르지 않는다: 바라는 길목을 방장에게 알릴 뿐이다
    if (this.guest && !this.following) {
      this.emit({ t: 'wish', id: nodeId });
      return false;
    }
    this.emit({ t: 'node', id: nodeId });
    this.nodeFrom = this.map.at;
    this.nodeAt = node.id;
    this.fightsFrom = this.fights;
    this.map.at = node.id;
    node.visited = true;
    this.pendingFight = null;
    this.leavesAfter = node.kind === 'shop' || node.kind === 'rest';
    switch (node.kind) {
      case 'fight':
        this.startCombat('fight', node.objective ?? 'purge');
        break;
      case 'hunt': {
        const elite = node.eliteId !== undefined && Enemies.has(node.eliteId) ? node.eliteId : this.pickElite(node);
        if (elite === null) this.startCombat('fight', 'purge');
        else this.startCombat('hunt', 'hunt', undefined, elite);
        break;
      }
      case 'boss': {
        const next = node.bossNext !== undefined && Bosses.has(node.bossNext) ? node.bossNext : undefined;
        this.startCombat('boss', 'boss', node.bossId ?? this.pickBosses(this.act)[0], undefined, next);
        break;
      }
      case 'event':
        this.openEvent(node);
        break;
      case 'shop':
        this.openOffers('offer', (seat, p) => [this.shopOffer(seat, p)], () => this.leaveNode());
        break;
      case 'rest':
        this.openOffers('offer', (_seat, p) => [this.restOffer(p)], () => this.leaveNode());
        break;
      case 'chest':
        this.openChest();
        break;
    }
    return true;
  }

  private openChest(): void {
    this.bump('chests', 1);
    this.leavesAfter = true;
    this.openOffers('offer', (seat, p) => [this.chestOffer(seat, p)], () => this.leaveNode());
  }

  private openEvent(node: MapNode): void {
    // 지도를 지을 때 미리 정해 둔 사건이 있으면 그것 (이미 나온 것이면 들어선 이때 다시 고른다)
    const fixed = node.eventId !== undefined && !this.seenEvents.has(node.eventId) ? Events.find(node.eventId) : undefined;
    const def = fixed ?? pickEvent(new Rng(`${this.config.seed}/event/${this.act}/${node.id}`), this.act, this.seenEvents);
    if (def === null) {
      // 꺼낼 사건이 떨어졌다: 보따리로 갈음한다
      this.openChest();
      return;
    }
    this.seenEvents.add(def.id);
    // 사건은 무리의 일이다. 이 기기의 첫 밤손님이 고른다
    const first = this.seats.find((s) => this.playerOf(s).local);
    this.openOffers(
      'offer',
      (seat, p) => (seat === first ? [{ kind: 'event', eventId: def.id, open: this.choicesOpen(def.id, p), resolved: null, after: null }] : []),
      () => {
        const fight = this.pendingFight;
        this.pendingFight = null;
        if (fight === null) {
          this.leaveNode();
          return;
        }
        // 사건이 집어 부른 닭이 있으면 그 닭을, 아니면 정예면 그 경의 정예 하나를 사냥한다
        const named = fight.enemy !== undefined && Enemies.has(fight.enemy) ? fight.enemy : null;
        const elite = named ?? (fight.elite ? this.pickElite(node) : null);
        if (elite !== null) this.startCombat('hunt', 'hunt', undefined, elite);
        else this.startCombat('fight', 'purge');
      },
      // 사건은 방장 쪽에서 한 번 고르면 끝난다: 남의 기기를 기다리지 않는다 (함께하기(net)에서는 손님이 결과를 읽을 때까지 기다린다)
      false,
    );
  }

  /** 사건의 말마다 지금 고를 수 있는가 (엽전 · 쥔 패) */
  private choicesOpen(eventId: string, p: SimPlayer): boolean[] {
    const def = Events.find(eventId);
    return def === undefined ? [] : def.choices.map((c) => choiceOpen(c, p.coins, p.cards.length));
  }

  /** 길목을 떠난다: 지나온 수를 세고, 경의 끝이면 다음 경으로(또는 판을 끝낸다) */
  private leaveNode(): void {
    const node = this.node;
    this.leavesAfter = false;
    this.passNode();
    if (node !== null && node.next.length === 0) {
      // 숨은 우두머리 길목은 끝 우두머리가 쓰러질 때 이미 경을 넘은 셈이다
      if (node.bossId !== HIDDEN_BOSS) this.actsCleared++;
      if (this.endsRun(node)) {
        this.finish(true, null);
        return;
      }
      this.enterAct(this.act + 1);
      return;
    }
    this.enterMap();
  }

  /** 길목 하나를 지나온 셈을 한다 */
  private passNode(): void {
    this.depth++;
    this.nodeFeathers += nodeFeathers(this.act);
    if (this.config.mode === 'endless') this.bump('max:endless', this.depth);
  }

  private endsRun(node: MapNode): boolean {
    return this.config.mode !== 'endless' && this.act >= LAST_ACT && node.next.length === 0;
  }

  /** opening: 판의 첫 경이면 이야기 뒤, 지도 앞에 판을 여는 고르기(특전 startKkut)를 연다 */
  private enterAct(act: number, opening = false): void {
    this.act = act;
    this.bump('max:act', act);
    this.biomeId = this.pickBiome(act);
    const biome = Biomes.get(this.biomeId);
    const flags = this.mods.flags;
    this.map = generateMap(new Rng(`${this.config.seed}/map/${act}`), {
      act,
      events: eventPool(act, this.seenEvents).length,
      hunts: biome.elites.some((id) => Enemies.has(id)),
      bosses: this.pickBosses(act),
      extraHunt: flags.extraHunt === true,
      cols: flags.shortActs === true ? SHORT_MAP_COLS : MAP_COLS,
      noShops: flags.noShops === true,
      allSilence: flags.allSilence === true,
    });
    this.foresee(act);
    this.showStories([`act:${act}`], () => (opening ? this.openOpening(() => this.enterMap()) : this.enterMap()));
  }

  /**
   * 지도를 지은 뒤 씨앗으로 미리 정해 두는 것: 사냥 길목의 정예, 사건 길목의 사건, 우두머리 둘의 둘째.
   * 망루(scout)가 있으면 화면이 이것을 보인다. 지도의 난수와 따로 흘러 지도 모양은 그대로다.
   */
  private foresee(act: number): void {
    const elites = Biomes.get(this.biomeId).elites.filter((id) => Enemies.has(id));
    const taken = new Set(this.seenEvents);
    for (const n of this.map.nodes) {
      if (n.kind === 'hunt' && elites.length > 0) {
        n.eliteId = new Rng(`${this.config.seed}/elite/${act}/${n.id}`).pick(elites);
      } else if (n.kind === 'event') {
        const def = pickEvent(new Rng(`${this.config.seed}/event/${act}/${n.id}`), act, taken);
        if (def !== null) {
          n.eventId = def.id;
          taken.add(def.id);
        }
      }
    }
    if (this.mods.flags.doubleBoss === true) {
      const col = actBossCol(this.map);
      const first = this.map.nodes.find((n) => n.kind === 'boss' && n.col === col);
      if (first !== undefined && first.bossId !== undefined) {
        const second = this.pickPartner(act, first.bossId);
        if (second !== null) first.bossNext = second;
      }
    }
  }

  /** 길목과 길목 사이: 싸움터를 비우고, 이 기기 밤손님의 구성을 정해진 차례로 다시 세운다 */
  private betweenNodes(): void {
    this.world.paused = false;
    this.world.endCombat();
    for (const seat of this.seats) {
      seat.chests = 0;
      const p = this.playerOf(seat);
      if (p.local) this.settle(seat, p, p);
    }
  }

  private enterMap(): void {
    this.betweenNodes();
    if (this.net) this.emit({ t: 'sync', act: this.act, depth: this.depth, biomeId: this.biomeId, map: deep(this.map), level: this.level, xp: this.xp });
    this.setPhase('map');
    if (this.live) this.hooks.saved();
  }

  /** 판을 여는 고르기 (반닫이 startKkut: 풀린 열끗 셋 가운데 하나. 넘길 수 있다). 고를 것이 없으면 곧장 then */
  private openOpening(then: () => void): void {
    this.openOffers(
      'offer',
      (seat, p) => {
        if (perkRank(p.perks, 'startKkut') <= 0) return [];
        const options = kkutOptions(p, this.offerCtx(seat));
        return options.length > 0 ? [{ kind: 'reward', options, coins: 0, from: 'chest', opening: true }] : [];
      },
      then,
      false,
    );
  }

  /** 그 경의 무대. 그 경의 것이 없으면 가장 가까운 경의 것을 빌린다 (콘텐츠가 덜 찬 동안에도 판이 돈다) */
  private pickBiome(act: number): string {
    const a = baseAct(act);
    const all = Biomes.all();
    if (all.length === 0) throw new Error('[run] 경(biome)이 하나도 없다');
    let best = Infinity;
    for (const b of all) best = Math.min(best, Math.abs(b.act - a));
    const pool = all.filter((b) => Math.abs(b.act - a) === best);
    return new Rng(`${this.config.seed}/biome/${act}`).pick(pool).id;
  }

  /** 그 경에서 고를 수 있는 우두머리 (끝 우두머리 · 숨은 우두머리 빼고, 풀린 것) */
  private bossPool(act: number): string[] {
    const biome = Biomes.get(this.biomeId);
    const a = baseAct(act);
    const usable = (id: string): boolean => {
      const def = Bosses.find(id);
      return def !== undefined && id !== FINAL_BOSS && def.act !== 0 && isOpen(def, this.unlocked);
    };
    let pool = biome.bosses.filter(usable);
    if (pool.length === 0) pool = Bosses.all().filter((b) => b.act === a && usable(b.id)).map((b) => b.id);
    if (pool.length === 0) pool = Bosses.ids().filter(usable);
    return pool;
  }

  /**
   * 그 경의 우두머리 열. 같은 판에서 이미 만난 우두머리는 되도록 피한다.
   * 마지막 경은 끝 우두머리가 뒤따른다. 숨은 우두머리(act 0)는 지도에 미리 서지 않는다 — 끝 우두머리 싸움 뒤에 이어 붙는다.
   */
  private pickBosses(act: number): string[] {
    let pool = this.bossPool(act);
    const fresh = pool.filter((id) => this.bossSeen.indexOf(id) < 0);
    if (fresh.length > 0) pool = fresh;
    const out: string[] = [];
    if (pool.length > 0) out.push(new Rng(`${this.config.seed}/boss/${act}`).pick(pool));
    if (act === LAST_ACT && this.config.mode !== 'endless' && Bosses.has(FINAL_BOSS)) out.push(FINAL_BOSS);
    return out;
  }

  /** 우두머리 둘(doubleBoss): 경의 우두머리 first 와 함께 설 다른 우두머리. 그 경에 다른 것이 없으면 null */
  private pickPartner(act: number, first: string): string | null {
    let pool = this.bossPool(act).filter((id) => id !== first);
    if (pool.length === 0) return null;
    const fresh = pool.filter((id) => this.bossSeen.indexOf(id) < 0);
    if (fresh.length > 0) pool = fresh;
    return new Rng(`${this.config.seed}/boss2/${act}`).pick(pool);
  }

  private pickElite(node: MapNode): string | null {
    const pool = Biomes.get(this.biomeId).elites.filter((id) => Enemies.has(id));
    if (pool.length === 0) return null;
    return new Rng(`${this.config.seed}/elite/${this.act}/${node.id}/${this.fights}`).pick(pool);
  }

  // ── 고르기 ────────────────────────────────────────────────────────────────

  /** 단계 올림·보상에서 index 번째를 고른다 */
  choose(index: number): boolean {
    const seat = this.chooser();
    const offer = seat?.queue[0];
    if (!seat || !offer || (offer.kind !== 'levelup' && offer.kind !== 'reward')) return false;
    const opt = offer.options[index];
    // 그새 받을 수 없게 된 것(다 겹친 패 따위)은 고를 수 없다 — 다른 것을 고르거나 넘기면 된다
    if (opt === undefined || !this.applyPick(seat, this.playerOf(seat), opt)) return false;
    this.closeOffer(seat);
    return true;
  }

  /** 다시 뽑기. 단계 올림에서는 남은 횟수를, 장터에서는 엽전을 쓴다 */
  reroll(): boolean {
    const seat = this.chooser();
    const offer = seat?.queue[0];
    if (!seat || !offer) return false;
    const p = this.playerOf(seat);
    if (offer.kind === 'levelup') {
      if (this.rerollsLeft(seat, p) <= 0) return false;
      seat.rerollsUsed++;
      offer.options = levelUpOptions(p, this.offerCtx(seat, offer.blind === true), offer.options.length);
      offer.rerolls = this.rerollsLeft(seat, p);
      this.refresh();
      return true;
    }
    if (offer.kind === 'shop') {
      if (p.coins < offer.rerollPrice) return false;
      p.coins -= offer.rerollPrice;
      const keep = offer.items.filter((it) => it.option.kind === 'heal' || it.option.kind === 'removeCard');
      offer.items = [...shopGoods(p, this.offerCtx(seat), this.shopTerms(p)), ...keep];
      offer.rerollPrice = Math.max(offer.rerollPrice + 1, Math.round(offer.rerollPrice * REROLL_STEP));
      this.refresh();
      return true;
    }
    return false;
  }

  /** 치우기: 단계 올림에서 index 번째 패·새 재주를 이번 판에서 빼고, 그 자리를 다른 것으로 채운다 */
  banish(index: number): boolean {
    const seat = this.chooser();
    const offer = seat?.queue[0];
    if (!seat || !offer || offer.kind !== 'levelup') return false;
    const p = this.playerOf(seat);
    const opt = offer.options[index];
    if (opt === undefined || (opt.kind !== 'card' && opt.kind !== 'skill') || this.banishesLeft(seat, p) <= 0) return false;
    seat.banishesUsed++;
    seat.banished.push(`${opt.kind}:${opt.id}`);
    const others = offer.options.filter((_, i) => i !== index);
    offer.options[index] = replacementOption(p, this.offerCtx(seat, offer.blind === true), others);
    offer.banishes = this.banishesLeft(seat, p);
    this.refresh();
    return true;
  }

  /** 아무것도 고르지 않고 넘긴다 (단계 올림·보상). 장터·쉼터·끝난 사건에서는 떠나기와 같다 */
  skipOffer(): boolean {
    const seat = this.chooser();
    const offer = seat?.queue[0];
    if (!seat || !offer) return false;
    if (offer.kind === 'levelup' || offer.kind === 'reward') {
      // 보상을 통째로 넘기면 엽전 몇 닢을 받는다 (값은 깔 때 정해 offer.skipCoins 에 적어 두었다)
      if (offer.kind === 'reward' && (offer.skipCoins ?? 0) > 0) {
        const n = offer.skipCoins!;
        this.playerOf(seat).coins += n;
        this.bump('coins', n);
      }
      this.closeOffer(seat);
      return true;
    }
    return this.leaveOffer();
  }

  /**
   * 장터에서 index 번째를 산다. 패 버리기(removeCard)는 버릴 패의 id 를 함께 준다.
   * 엽전이 모자라거나 살 수 없는 것이면 아무 일도 없다.
   */
  buy(index: number, cardId?: string): boolean {
    const seat = this.chooser();
    const offer = seat?.queue[0];
    if (!seat || !offer || offer.kind !== 'shop') return false;
    const item = offer.items[index];
    const p = this.playerOf(seat);
    if (item === undefined || item.sold || p.coins < item.price) return false;
    const opt = item.option;
    if (opt.kind === 'heal') {
      syncStats(p);
      if (p.hp >= p.maxHp) return false;
      healOutside(p, (p.maxHp * opt.level) / 100, this.mods);
    } else if (opt.kind === 'removeCard') {
      if (cardId === undefined || !removeCard(p, cardId)) return false;
      syncStats(p);
    } else if (opt.kind === 'reroll') {
      return false;
    } else if (!this.applyPick(seat, p, opt as UpgradeOption)) {
      return false;
    }
    p.coins -= item.price;
    item.sold = true;
    this.refresh();
    return true;
  }

  /**
   * 장터·쉼터를 떠난다. 사건은 고른 뒤에만 떠날 수 있다 —
   * 다만 엽전이 모자라 고를 수 있는 말이 하나도 없으면 그냥 지나칠 수 있다(막히지 않게).
   */
  leaveOffer(): boolean {
    const seat = this.chooser();
    const offer = seat?.queue[0];
    if (!seat || !offer) return false;
    if (offer.kind === 'event' && offer.resolved === null) {
      // 손님의 사건은 방장이 고른다: 방장이 고르지 않고 지나갔을 때(follow event -1)만 닫힌다
      if (this.guest && !this.following) return false;
      if (!this.guest && this.choicesOpen(offer.eventId, this.playerOf(seat)).some((ok) => ok)) return false;
      this.emit({ t: 'event', index: -1 });
      this.closeOffer(seat);
      return true;
    }
    if (offer.kind === 'shop' || offer.kind === 'rest' || offer.kind === 'event') {
      this.closeOffer(seat);
      return true;
    }
    return false;
  }

  /** 사건에서 index 번째 말을 고른다. 결과는 offer.resolved · after · gains 에 남는다 */
  eventChoose(index: number): boolean {
    const seat = this.chooser();
    const offer = seat?.queue[0];
    if (!seat || !offer || offer.kind !== 'event' || offer.resolved !== null) return false;
    // 손님의 사건은 방장이 고른 말(follow event)로만 풀린다. 값(엽전)은 고른 방장이 치른다
    if (this.guest && !this.following) return false;
    const def = Events.find(offer.eventId);
    const choice = def?.choices[index];
    if (def === undefined || choice === undefined) return false;
    const chooser = this.playerOf(seat);
    if (!this.guest) {
      if (!choiceOpen(choice, chooser.coins, chooser.cards.length)) return false;
      chooser.coins -= choice.cost ?? 0;
    }
    this.emit({ t: 'event', index });
    const node = this.node;
    const rng = new Rng(`${this.config.seed}/outcome/${this.act}/${node ? node.id : 0}/${index}`);
    const said: LText[] = [];
    const plain = rollOutcomes(choice.outcome, rng, [], said);
    const gains: RunGain[] = [];
    for (const o of plain) {
      // 무리 전체의 일은 한 번만
      if (o.type === 'feathers') {
        this.bonusFeathers += o.add;
        gains.push({ type: 'feathers', n: o.add });
      } else if (o.type === 'lore') {
        this.bump(`lore:${o.id}`, 1);
        gains.push({ type: 'lore', id: o.id });
      } else if (o.type === 'fight') {
        const named = o.enemy !== undefined && Enemies.has(o.enemy);
        this.pendingFight = named ? { elite: o.elite === true, enemy: o.enemy } : { elite: o.elite === true };
        gains.push({ type: 'fight', elite: o.elite === true || named });
      } else {
        for (const s of this.seats) {
          const p = this.playerOf(s);
          if (!p.local) continue;
          const gain = this.applyOutcome(s, p, o, rng);
          if (s === seat && gain !== null) gains.push(gain);
        }
      }
    }
    offer.resolved = index;
    // 걸린 쪽의 한 줄(chance 의 winAfter · loseAfter)이 있으면 그것이, 없으면 그 말의 after 가 남는다
    offer.after = said.length > 0 ? said[said.length - 1] : (choice.after ?? null);
    offer.gains = gains;
    this.bump('events', 1);
    this.refresh();
    return true;
  }

  /** 사건의 결과를 읽고 넘어간다 */
  eventDone(): boolean {
    const seat = this.chooser();
    const offer = seat?.queue[0];
    if (!seat || !offer || offer.kind !== 'event' || offer.resolved === null) return false;
    this.closeOffer(seat);
    return true;
  }

  /** 쉼터: 쉰다(체력) 또는 단련한다(연장, 다 올랐으면 재주) */
  restChoose(what: 'heal' | 'train'): boolean {
    const seat = this.chooser();
    const offer = seat?.queue[0];
    if (!seat || !offer || offer.kind !== 'rest') return false;
    const p = this.playerOf(seat);
    if (what === 'heal') {
      if (!offer.canHeal) return false;
      healOutside(p, p.maxHp * restShare(p), this.mods);
    } else {
      const opt = trainOption(p);
      if (!offer.canTrain || opt === null || !this.applyPick(seat, p, opt)) return false;
    }
    this.closeOffer(seat);
    return true;
  }

  /** 이야기 토막을 다 읽었다 */
  ackStory(): boolean {
    if (this._phase !== 'story' || this.stories.length === 0) return false;
    const id = this.stories.shift()!;
    this.storyShown.add(id);
    if (this.stories.length > 0) {
      this.refresh();
      return true;
    }
    const then = this.afterStory;
    this.afterStory = null;
    if (then !== null) then();
    return true;
  }

  /** 남의 기기의 밤손님이 다 골랐다 (또는 시간이 다 됐다). net 이 부른다 */
  remoteDone(slot: number): void {
    const i = this.waiting.indexOf(slot);
    if (i < 0) return;
    this.waiting.splice(i, 1);
    this.advance();
  }

  /** 판을 그만둔다. 진 판으로 끝난다 — 다만 끝 우두머리를 넘겨 숨은 우두머리 길목에 섰으면 이긴 판이다 */
  abandon(): void {
    if (this._phase === 'ended') return;
    this.quitting = true;
    this.finish(this.hiddenReached(), null);
  }

  // ── 함께하기 (net 이 부른다) ──────────────────────────────────────────────

  /** 지금 열린(또는 마지막으로 연) 고르기의 번호. 방장과 손님이 같은 번호로 같은 고르기를 가리킨다 */
  get offerRound(): number {
    return this.round;
  }

  /** [손님] 방장의 흐름을 받는다. 지금 받을 때가 아닌 것(고르기를 마치기 전의 node 따위)은 차례를 지켜 기다린다 */
  follow(f: RunFlow): void {
    if (!this.guest || this.result !== null) return;
    this.inbox.push(f);
    this.pumpFlows();
  }

  /** [손님] 기다리던 흐름을 받을 수 있게 됐으면 받는다 (net 이 매 틱 부른다) */
  pumpFlows(): void {
    if (!this.guest || this.draining) return;
    this.draining = true;
    try {
      while (this.inbox.length > 0 && this.result === null) {
        if (!this.applyFlow(this.inbox[0])) break;
        this.inbox.shift();
      }
      // 방장이 이미 넘어간 고르기에 뒤늦게 닿았다: 기다리게 하지 않고 첫 것으로 마저 끝낸다
      if (this.released >= this.round && this.chooser() !== null) this.settleLocal();
    } finally {
      this.draining = false;
    }
  }

  /** 흐름 하나를 받는다. 아직 받을 때가 아니면 false (다음에 다시) */
  private applyFlow(f: RunFlow): boolean {
    if (f.t === 'node' || f.t === 'sync') this.skipStories();
    const choosing = this._phase === 'levelup' || this._phase === 'offer';
    switch (f.t) {
      case 'node': {
        if (choosing) return false;
        if (this._phase !== 'map') return true;
        this.following = true;
        try {
          this.pickNode(f.id);
        } finally {
          this.following = false;
        }
        return true;
      }
      case 'step': {
        if (choosing || this._phase === 'story') return false;
        if (this._phase !== 'combat') return true;
        while (this.level < f.level) {
          this.level++;
          this.pendingLevels++;
          this.world.levelUp(this.level);
          this.bump('max:level', this.level);
        }
        this.flagCleared = f.cleared;
        if (f.crows !== undefined) this.world.bossCrowsDone = f.crows;
        if (this.pendingLevels > 0) this.openLevelUp();
        else if (this.flagCleared) this.nodeCleared();
        return true;
      }
      case 'event': {
        const offer = this.chooser()?.queue[0];
        if (offer === undefined || offer.kind !== 'event' || offer.resolved !== null) return this._phase !== 'story';
        this.following = true;
        try {
          if (f.index >= 0) this.eventChoose(f.index);
          else this.leaveOffer();
        } finally {
          this.following = false;
        }
        return true;
      }
      case 'wait':
        if (choosing && f.n === this.round) {
          this.waiting = f.slots.filter((s) => this.world.bySlot[s]?.local !== true);
          this.refresh();
        }
        return true;
      case 'go':
        this.released = Math.max(this.released, f.n);
        // 시간이 다 돼 방장이 넘어갔다: 이 기기 몫을 첫 것으로 마저 끝낸다
        if (this.round === f.n) this.settleLocal();
        this.advance();
        return true;
      case 'end':
        this.finish(f.won, f.killedBy);
        return true;
      case 'sync':
        if (choosing) return false;
        if (this._phase === 'map') {
          this.act = f.act;
          this.depth = f.depth;
          this.biomeId = f.biomeId;
          this.map = deep(f.map);
          this.xp = f.xp;
          while (this.level < f.level) {
            this.level++;
            this.world.levelUp(this.level);
          }
          this.refresh();
        }
        return true;
      default:
        return true;
    }
  }

  /** 함께하기에는 이야기가 없지만, 혹시 떠 있으면 방장을 따라가려고 접는다 */
  private skipStories(): void {
    for (let i = 0; i < 32 && this._phase === 'story'; i++) this.ackStory();
  }

  /**
   * 이 기기 몫의 고르기를 마저 끝낸다: 첫 것을 고르고, 고를 수 없으면 넘기고, 장터·쉼터는 떠난다.
   * 함께하기에서 시간이 다 됐을 때 net 이 부른다. 지금 열린 고르기 안에서만 (다음 고르기가 열리면 멈춘다)
   */
  settleLocal(): void {
    const n = this.round;
    for (let i = 0; i < 64 && this.round === n; i++) {
      const seat = this.chooser();
      const offer = seat?.queue[0];
      if (seat === null || offer === undefined) break;
      const before = seat.queue.length;
      const head = offer;
      this.settleOne(offer);
      // 아무것도 닫히지 않았으면 억지로 닫는다 (막히지 않게)
      if (this.round === n && seat.queue[0] === head && seat.queue.length === before) this.closeOffer(seat);
    }
  }

  private settleOne(offer: Offer): void {
    switch (offer.kind) {
      case 'levelup':
      case 'reward':
        for (let i = 0; i < offer.options.length; i++) if (this.choose(i)) return;
        this.skipOffer();
        return;
      case 'rest':
        if (!this.restChoose('heal')) this.leaveOffer();
        return;
      case 'event': {
        if (offer.resolved !== null) {
          this.eventDone();
          return;
        }
        if (!this.guest) {
          const open = this.choicesOpen(offer.eventId, this.playerOf(this.chooser()!));
          const i = open.indexOf(true);
          if (i >= 0 && this.eventChoose(i)) return;
        }
        this.following = true;
        try {
          this.leaveOffer();
        } finally {
          this.following = false;
        }
        return;
      }
      default:
        this.leaveOffer();
    }
  }

  /** 함께하기에서 남의 기기의 밤손님이 나갔다: 자리를 치우고, 그를 기다리던 고르기는 넘어간다 */
  dropSeat(slot: number): void {
    const i = this.seats.findIndex((s) => s.slot === slot);
    if (i < 0 || this.playerOf(this.seats[i])?.local === true) return;
    this.seats.splice(i, 1);
    this.world.removePlayer(slot);
    const w = this.waiting.indexOf(slot);
    if (w >= 0) this.waiting.splice(w, 1);
    if (!this.guest) this.advance();
  }

  /**
   * [손님] 방장이 나갔다: 이 기기의 밤손님만으로 이어 갈 판을 뜬다. Run.restore(save) 로 되살린 뒤
   *  - resume 이 있으면 run.resume(resume): 싸움이 이미 닫혔거나(남은 단계 올림 · 싸움의 보상부터) 보상 · 장터 · 쉼터 · 보따리를
   *    고르는 중이면, 이 길목을 다시 세우지 않고 남은 고르기를 그대로 열고 다 고르면 길목을 떠난다.
   *  - 아니면 node 가 0 이상일 때 pickNode(node) 로 지금 길목을 처음부터 다시 세운다 (-1 이면 지도에서 잇는다).
   *    구성 · 단계는 지금 그대로, 지도와 싸움 번호는 이 길목에 들어서기 전으로 돌린다. 열린 고르기는 첫 것으로 마저 끝낸다.
   */
  handoff(): { save: unknown; node: number; resume?: RunResume } {
    const resume = this.resumePoint();
    if (resume === null) this.settleLocal();
    const phase = this._phase;
    let s: SavedState;
    this._phase = 'map';
    try {
      s = this.serialize() as SavedState;
    } finally {
      this._phase = phase;
    }
    let node = -1;
    const cur = this.map.at;
    if (resume === null && phase !== 'map' && cur >= 0) {
      node = cur;
      // 숨은 우두머리 길목은 지도에서 고르지 않고 곧장 들어선다: 그 앞의 끝 우두머리 길목에서 다시 고른다
      const from = cur === this.nodeAt ? this.nodeFrom : (s.map.nodes.find((n) => n.next.indexOf(cur) >= 0)?.id ?? this.nodeFrom);
      s.map.at = from;
      const here = s.map.nodes[cur];
      if (here !== undefined) {
        here.visited = false;
        if (here.eventId !== undefined) s.seenEvents = s.seenEvents.filter((id) => id !== here.eventId);
      }
      if (cur === this.nodeAt) s.fights = this.fightsFrom;
    }
    const mine = s.config.players.filter((p) => p.local);
    const slotOf = new Map(mine.map((p, i) => [p.slot, i]));
    s.config = {
      ...s.config,
      players: mine.map((p, i) => ({ ...p, slot: i, local: true })),
      metaMods: mine.map((p) => s.config.metaMods[p.slot] ?? []),
      perks: mine.map((p) => s.config.perks[p.slot] ?? []),
    };
    s.seats = s.seats
      .filter((seat) => slotOf.has(seat.slot))
      .map((seat) => {
        const p = this.world.bySlot[seat.slot];
        const hp = p !== undefined && (p.downed || !p.alive) ? Math.max(seat.hp, Math.round(p.maxHp * 0.3)) : seat.hp;
        return { ...seat, slot: slotOf.get(seat.slot)!, hp };
      });
    const streams: SavedState['streams'] = {};
    for (const name of Object.keys(s.streams)) {
      const m = /^(.*:)(\d+)$/.exec(name);
      if (m === null) streams[name] = s.streams[name];
      else if (slotOf.has(Number(m[2]))) streams[`${m[1]}${slotOf.get(Number(m[2]))}`] = s.streams[name];
    }
    s.streams = streams;
    if (resume === null) return { save: deep(s), node };
    // 남은 고르기는 저장에 없다: 새 자리 번호의 차례로 따로 싣는다
    resume.queues = mine.map(() => []);
    resume.chests = mine.map(() => 0);
    for (const seat of this.seats) {
      const i = slotOf.get(seat.slot);
      if (i === undefined) continue;
      resume.queues[i] = deep(seat.queue);
      resume.chests[i] = seat.chests;
    }
    return { save: deep(s), node: -1, resume };
  }

  /** handoff: 이 길목을 다시 세우지 않고 이어 갈 자리. 없으면 null (길목을 처음부터) */
  private resumePoint(): RunResume | null {
    if (this.map.at < 0 || this.result !== null) return null;
    const phase = this._phase;
    let level = this.level;
    let crows = this.world.bossCrowsDone;
    let cleared = false;
    const combat: CombatState = { ...this.world.combat, bossId: -1, flocks: 0 };
    if (phase === 'offer') {
      if (!this.leavesAfter) return null;
      return { phase: 'offer', queues: [], chests: [], level, levels: 0, reward: false, from: this.combatFrom, bosses: [], hurt: 0, crows, combat };
    }
    if (phase === 'combat') {
      // 방장의 싸움은 닫혔고 (싸움의 모습으로 왔다) 그 말(step)만 아직 닿지 않았다
      cleared = this.world.combat.cleared && !this.flagWiped;
    } else if (phase === 'levelup') {
      cleared = this.flagCleared;
      // 싸움 중 단계 올림을 고르는 사이 방장의 싸움이 닫혔다: 그 말(step)은 고르기를 마칠 때까지 받지 않고 기다리는 중이다
      for (const f of this.inbox) {
        if (f.t !== 'step') continue;
        level = Math.max(level, f.level);
        if (f.cleared) {
          cleared = true;
          if (f.crows !== undefined) crows = f.crows;
        }
      }
    }
    if (!cleared) return null;
    return {
      phase: phase === 'levelup' ? 'levelup' : 'cleared',
      queues: [],
      chests: [],
      level,
      levels: phase === 'levelup' ? this.pendingLevels : 0,
      reward: true,
      from: this.combatFrom,
      bosses: this.combatBosses.slice(),
      hurt: Math.max(0, this.damageTaken() - this.hurtAtStart),
      crows,
      combat: { ...combat, cleared: true },
    };
  }

  /**
   * [혼자 이어 가는 판] handoff 의 resume 을 받는다 (Run.restore 바로 뒤, 지도에서 부른다). 이 길목을 다시 세우지 않고
   * 남은 고르기(단계 올림 → 싸움의 보상 → 보따리, 또는 열려 있던 장터 · 쉼터)를 열고, 다 고르면 길목을 떠난다.
   * 받을 수 없는 때면 false
   */
  resume(r: RunResume): boolean {
    if (this._phase !== 'map' || this.map.at < 0 || this.result !== null) return false;
    this.seats.forEach((seat, i) => {
      seat.queue = deep(r.queues[i] ?? []);
      seat.chests = Math.max(0, r.chests[i] ?? 0);
    });
    this.combatFrom = r.from;
    this.combatBosses = r.bosses.slice();
    this.hurtAtStart = this.damageTaken() - r.hurt;
    this.world.bossCrowsDone = r.crows;
    if (r.combat !== undefined) Object.assign(this.world.combat, r.combat);
    this.flagCleared = r.reward;
    this.leavesAfter = !r.reward;
    if (r.reward) {
      while (this.level < r.level) {
        this.level++;
        this.pendingLevels++;
        this.world.levelUp(this.level);
        this.bump('max:level', this.level);
      }
      this.pendingLevels += Math.max(0, r.levels);
    }
    const then = (): void => {
      // 남은 단계 올림 → 싸움의 보상 (openLevelUp 이 다 고른 뒤 nodeCleared 로 간다) → 길목을 떠난다
      if (this.pendingLevels > 0) {
        this.openLevelUp();
        return;
      }
      this.world.paused = false;
      if (this.flagCleared) this.nodeCleared();
      else this.leaveNode();
    };
    if (this.seats.some((s) => s.queue.length > 0)) this.openOffers(r.phase === 'levelup' ? 'levelup' : 'offer', () => [], then);
    else then();
    return true;
  }

  /** 함께하기의 흐름을 내보낸다. 손님은 done · wish 만 낸다 (나머지는 방장의 몫) */
  private emit(f: RunFlow): void {
    if (!this.net || (this.guest && f.t !== 'done' && f.t !== 'wish')) return;
    if (!this.live) {
      this.unsent.push(f);
      return;
    }
    this.hooks.flow(f);
  }

  // ── 고르기 안쪽 ───────────────────────────────────────────────────────────

  private chooser(): Seat | null {
    if (this._phase !== 'levelup' && this._phase !== 'offer') return null;
    for (const seat of this.seats) if (seat.queue.length > 0) return seat;
    return null;
  }

  /**
   * 고르기 국면을 연다. build 는 이 기기의 밤손님마다 불려 그 손님이 차례로 고를 것들을 돌려준다.
   * 모두 고르고 나면(waitRemote 면 남의 기기의 밤손님까지) then 으로 넘어간다.
   */
  private openOffers(phase: 'levelup' | 'offer', build: (seat: Seat, p: SimPlayer) => Offer[], then: () => void, waitRemote = true): void {
    this.waiting = [];
    this.round++;
    for (const seat of this.seats) {
      const p = this.playerOf(seat);
      if (p.local) {
        syncStats(p);
        seat.queue.push(...build(seat, p));
      } else if (waitRemote || this.net) {
        // 함께하기(net)에서는 늘 남의 기기를 기다린다: 같은 번호의 고르기를 모두 마쳐야 함께 넘어간다 (손님에게는 보여 주기용)
        this.waiting.push(seat.slot);
      }
    }
    this.afterOffers = then;
    this._phase = phase;
    this.advance();
  }

  private closeOffer(seat: Seat): void {
    seat.queue.shift();
    // 싸움터에서 주운 보따리는 싸움의 보상을 고른 뒤에 하나씩 연다 (그때의 구성에 맞춰 짓는다)
    if (seat.queue.length === 0 && seat.chests > 0 && this._phase === 'offer') {
      seat.chests--;
      seat.queue.push(this.chestOffer(seat, this.playerOf(seat)));
    }
    this.advance();
  }

  private advance(): void {
    if (this._phase !== 'levelup' && this._phase !== 'offer') return;
    if (this.guest) {
      // 손님: 제 몫을 마치면 알리고, 방장이 이 고르기를 놓아 줄 때(go)까지 기다린다
      if (this.chooser() === null && this.doneRound !== this.round) {
        this.doneRound = this.round;
        this.emit({ t: 'done', n: this.round });
      }
      if (this.chooser() !== null || this.released < this.round) {
        this.refresh();
        return;
      }
    } else if (this.chooser() !== null || this.waiting.length > 0) {
      this.refresh();
      return;
    } else if (this.net) {
      this.emit({ t: 'go', n: this.round });
    }
    const then = this.afterOffers;
    this.afterOffers = null;
    if (then !== null) then();
  }

  /** blind: 엎어 둔 패(blindCards)로 짓는다 — 단계 올림 · 보상 · 보따리만 (장은 그대로) */
  private offerCtx(seat: Seat, blind = false): OfferCtx {
    const ctx: OfferCtx = { rng: this.stream(`offer:${seat.slot}`), unlocked: this.unlocked, banished: new Set(seat.banished), act: this.act, mods: this.mods };
    if (blind) ctx.blind = true;
    return ctx;
  }

  private choiceCount(p: SimPlayer): number {
    const n = 3 + (perkRank(p.perks, 'extraChoice') > 0 ? 1 : 0) - (this.mods.flags.fewerChoices === true ? 1 : 0);
    return Math.max(2, n);
  }

  /** 남은 다시 뽑기 = 스탯 − 이번 판에 쓴 횟수 */
  private rerollsLeft(seat: Seat, p: SimPlayer): number {
    return Math.max(0, Math.floor(p.stats.get('rerolls') + 1e-9) - seat.rerollsUsed);
  }

  private banishesLeft(seat: Seat, p: SimPlayer): number {
    return Math.max(0, Math.floor(p.stats.get('banishes') + 1e-9) - seat.banishesUsed);
  }

  private shopTerms(p: SimPlayer): ShopTerms {
    return { discount: Math.min(0.4, 0.08 * perkRank(p.perks, 'shopDiscount')), costly: this.mods.flags.costlyShop === true };
  }

  private shopOffer(seat: Seat, p: SimPlayer): Offer {
    // 곗돈(interest:n): 장에 들어서며 가진 엽전에 이자가 붙는다
    const interest = interestOn(p.coins, perkRank(p.perks, 'interest'));
    if (interest > 0) {
      p.coins += interest;
      this.bump('coins', interest);
    }
    const ctx = this.offerCtx(seat);
    const terms = this.shopTerms(p);
    const items: ShopItem[] = [...shopGoods(p, ctx, terms), ...shopServices(ctx, terms)];
    const offer: Offer = { kind: 'shop', items, rerollPrice: price(REROLL_PRICE, this.act, terms.discount, terms.costly) };
    if (interest > 0) offer.gains = [{ type: 'coins', n: interest }];
    return offer;
  }

  private restOffer(p: SimPlayer): Offer {
    const train = trainOption(p);
    syncStats(p);
    const canHeal = this.mods.flags.noRestHeal !== true && p.hp < p.maxHp;
    const offer: Offer = { kind: 'rest', canHeal, canTrain: train !== null, train };
    if (canHeal) offer.heal = Math.round(Math.min(p.maxHp - p.hp, p.maxHp * restShare(p) * this.mods.healing));
    return offer;
  }

  private chestOffer(seat: Seat, p: SimPlayer): Offer {
    const blind = this.mods.flags.blindCards === true;
    const offer: Offer = {
      kind: 'reward',
      options: rewardOptions(p, this.offerCtx(seat, blind), 'chest'),
      coins: 0,
      from: 'chest',
      skipCoins: this.coinsFor(p, skipCoins(this.act)),
    };
    if (blind) offer.blind = true;
    return offer;
  }

  /** 고른 것을 들인다. 통계도 여기서 센다 */
  private applyPick(seat: Seat, p: SimPlayer, opt: UpgradeOption): boolean {
    if (opt.kind === 'card') return this.gainCard(p, opt.id);
    if (opt.kind === 'boon' && opt.id === 'maxHp') {
      seat.boons.push({ stat: 'maxHp', add: opt.level });
      this.applyBoons(seat, p);
      return true;
    }
    if (opt.kind === 'boon' && opt.id === 'coins') {
      this.bump('coins', Math.max(0, Math.round(opt.level)));
    }
    const ok = applyOption(p, opt, this.mods);
    if (ok && (opt.kind === 'awakenWeapon' || opt.kind === 'awakenSkill')) this.bump('awakens', 1);
    return ok;
  }

  private gainCard(p: SimPlayer, id: string): boolean {
    if (!Cards.has(id) || !giveCard(p, id)) return false;
    syncStats(p);
    this.bump('cards', 1);
    this.bump('max:cardsHeld', cardCount(p));
    return true;
  }

  private applyBoons(seat: Seat, p: SimPlayer): void {
    p.stats.setMods('boon', seat.boons);
    syncStats(p);
  }

  /** 배율(판의 보정 · 밤손님의 coinGain)을 붙인 엽전. 주지는 않는다 */
  private coinsFor(p: SimPlayer, base: number): number {
    if (!(base > 0)) return 0;
    return Math.max(1, Math.round(base * this.mods.coins * p.stats.get('coinGain')));
  }

  /** 엽전을 준다 (엽전 배율 적용). 실제로 준 양을 돌려준다 */
  private payCoins(p: SimPlayer, base: number): number {
    const n = this.coinsFor(p, base);
    if (n <= 0) return 0;
    p.coins += n;
    this.bump('coins', n);
    return n;
  }

  /** 사건의 결과 하나를 밤손님 하나에게 들인다. 실제로 일어난 일을 돌려준다 */
  private applyOutcome(seat: Seat, p: SimPlayer, o: PlainOutcome, rng: Rng): RunGain | null {
    switch (o.type) {
      case 'heal': {
        const n = Math.round(healOutside(p, p.maxHp * o.pct, this.mods));
        return { type: 'heal', n };
      }
      case 'hurt': {
        // 사건은 밤손님을 쓰러뜨리지 않는다: 체력 1 은 남긴다
        syncStats(p);
        const n = Math.max(0, Math.min(Math.ceil(p.hp) - 1, Math.round(p.maxHp * o.pct)));
        p.hp -= n;
        return { type: 'hurt', n };
      }
      case 'maxHp':
        seat.boons.push({ stat: 'maxHp', add: o.add });
        this.applyBoons(seat, p);
        return { type: 'maxHp', n: o.add };
      case 'coins': {
        const before = p.coins;
        p.coins = Math.max(0, p.coins + Math.round(o.add));
        const n = p.coins - before;
        if (n > 0) this.bump('coins', n);
        return { type: 'coins', n };
      }
      case 'card': {
        let id = o.id;
        if (id === undefined) {
          const pool = Cards.all().filter(
            (c) =>
              c.special !== true &&
              isOpen(c, this.unlocked) &&
              cardStacks(p, c.id) < maxStacksOf(c) &&
              (o.rank === undefined || c.rank === o.rank) &&
              (o.suit === undefined || c.suit === o.suit),
          );
          if (pool.length > 0) id = rng.pick(pool).id;
        }
        if (id !== undefined && this.gainCard(p, id)) return { type: 'card', id };
        return { type: 'coins', n: this.payCoins(p, 15) };
      }
      case 'loseCard': {
        if (p.cards.length === 0) return null;
        const id = rng.pick(p.cards).defId;
        removeCard(p, id);
        syncStats(p);
        return { type: 'loseCard', id };
      }
      case 'skillUp':
      case 'weaponUp': {
        const skills = p.skills.filter((s) => s.level < MAX_LEVEL);
        const weaponFirst = o.type === 'weaponUp';
        if (weaponFirst && upgradeWeapon(p)) return { type: 'weaponUp', id: p.weapon.defId };
        if (skills.length > 0) {
          const s = rng.pick(skills);
          upgradeSkill(p, s.defId);
          return { type: 'skillUp', id: s.defId };
        }
        if (!weaponFirst && upgradeWeapon(p)) return { type: 'weaponUp', id: p.weapon.defId };
        return { type: 'coins', n: this.payCoins(p, 15) };
      }
      case 'mods':
        seat.boons.push(...o.mods);
        seat.notes.push(o.note);
        this.applyBoons(seat, p);
        return { type: 'mods', note: o.note };
      default:
        return null;
    }
  }

  // ── 이야기 ────────────────────────────────────────────────────────────────

  /**
   * 때에 맞는 이야기 토막이 있으면 보여 주고, 다 읽으면 then 으로 간다. 이야기는 혼자일 때만 나온다.
   * omens 는 이야기꾼의 줄(OMEN_LINES 의 id)로, 본 적이 있어도 늘 토막들 뒤에 나온다.
   */
  private showStories(whens: readonly string[], then: () => void, omens: readonly string[] = []): void {
    if (this.solo) {
      const seen = (id: string): boolean => this.storyShown.has(id) || this.stories.indexOf(id) >= 0 || this.hooks.seenStory(id);
      for (const when of whens) {
        const id = storyDue(when, seen);
        if (id !== null) this.stories.push(id);
      }
      this.stories.push(...omens);
    }
    if (this.stories.length === 0) {
      then();
      return;
    }
    this.afterStory = then;
    this.setPhase('story');
  }

  // ── 세계에서 오는 일 ──────────────────────────────────────────────────────

  private onKill(ev: KillEvent): void {
    // 깨진 알(ev.egg)은 닭을 잡은 것이 아니다: defId 는 그 알에서 나올 병아리의 id 다
    if (ev.egg === true) return;
    this.kills++;
    if (ev.boss) return;
    this.bump(`kill:${ev.defId}`, 1);
    if (ev.elite) this.bump('eliteKills', 1);
  }

  private onPickup(slot: number, kind: PickupKind, value: number): void {
    if (kind === 'chest') {
      const seat = this.seats.find((s) => s.slot === slot);
      if (seat) seat.chests += 1;
      this.bump('chests', 1);
    } else if (kind === 'egg') {
      this.bonusEggs += value;
    } else if (kind === 'feather') {
      this.bonusFeathers += value;
    }
  }

  // ── 끝 ────────────────────────────────────────────────────────────────────

  private finish(won: boolean, killedBy: string | null): void {
    if (this.result !== null) return;
    // 함께하기: 방장의 판이 끝나면 손님의 판도 끝난다. 스스로 그만둔 것은 끝이 아니라 방을 떠난 것이다
    if (this.net && !this.quitting) this.emit({ t: 'end', won, killedBy });
    // 우두머리 싸움 가운데 끝났다: 이미 쓰러뜨린 우두머리는 잡은 것으로 센다
    // (우두머리 둘에서 다음 우두머리가 선 앞의 것, 또는 싸움을 넘기고 단계 올림을 고르던 중이면 전부)
    if ((this._phase === 'combat' || this._phase === 'levelup') && this.combatFrom === 'boss') {
      const downed = this.flagCleared ? this.combatBosses : this.combatBosses.slice(0, -1);
      if (downed.length > 0) {
        this.creditBosses(downed, this.node);
        this.combatBosses = this.combatBosses.slice(downed.length);
      }
    }
    this.world.paused = false;
    this.world.endCombat();
    for (const seat of this.seats) seat.queue.length = 0;
    this.stories.length = 0;
    this.waiting = [];
    this.afterOffers = null;
    this.afterStory = null;

    const lp = (this.world.localPlayer() ?? this.world.players[0]) as SimPlayer;
    const config = this.config;
    const c: Record<string, number> = { ...this.counters };
    c.runs = 1;
    c[won ? 'wins' : 'dawns'] = 1;
    c.kills = this.kills;
    c.playSeconds = Math.round(this.time * 100) / 100;
    c[`char:${lp.charId}`] = 1;
    c['max:act'] = this.act;
    c['max:level'] = this.level;
    if (config.mode === 'endless') c['max:endless'] = this.depth;
    // 이 판에서 연 각성 · 비기의 수
    if ((this.counters.awakens ?? 0) > 0) c['max:awakensRun'] = this.counters.awakens;
    if (won) {
      c[`win:${lp.charId}`] = 1;
      c[`weapon:${lp.weapon.defId}`] = 1;
      c['max:depthWon'] = config.depth;
      if (config.mode === 'daily') c.daily = 1;
      const whims = this.whimCount();
      if (whims > 0) c['max:whimsWon'] = whims;
      if (config.players.length >= 2) c.coopWins = 1;
    }
    const idle = this.quitting && !won && this.depth === 0;
    this.result = {
      won,
      act: this.act,
      reach: this.reach(won),
      idle,
      depth: config.depth,
      time: this.time,
      kills: this.kills,
      bossKills: this.bossKills.slice(),
      killedBy,
      level: this.level,
      feathers: feathersFor({
        nodes: this.depth,
        nodeFeathers: this.nodeFeathers,
        bonusFeathers: this.bonusFeathers,
        bossKills: this.bossKills.length,
        won,
        depth: config.depth,
        bounty: this.bounty,
      }),
      eggs: eggsFor(config.depth, this.actBossKills, won, this.bonusEggs),
      accountXp: accountXpFor(this.time, this.actsCleared, won),
      counters: c,
      build: deep({ charId: lp.charId, weapon: lp.weapon, skills: lp.skills, cards: lp.cards, sets: lp.sets }),
    };
    this.setPhase('ended');
    if (this.live) this.hooks.ended(this.result);
  }

  /**
   * 실제로 나아간 만큼 (RunResult.reach): 넘긴 경 + 지금 경에서 끝낸 길목 ÷ 경의 열 수.
   * 서 있는 길목은 끝내야 센다(지도에 돌아와 있을 때만 끝낸 것이다). finish 안에서, 국면을 'ended' 로 바꾸기 전에 부른다
   */
  private reach(won: boolean): number {
    // 이겼거나 숨은 우두머리 길목에 섰다: 지금 경은 이미 넘긴 경에 들어 있다
    if (won || this.actsCleared >= this.act) return this.actsCleared;
    const m = this.map;
    let done = 0;
    let cols = 1;
    for (const n of m.nodes) {
      if (n.visited) done++;
      if (n.col + 1 > cols) cols = n.col + 1;
    }
    if (m.at >= 0 && this._phase !== 'map') done--;
    return this.actsCleared + Math.min(cols - 1, Math.max(0, done)) / cols;
  }

  /** 이 판에 켠 변덕의 수 (등록된 whim 만, 겹친 것은 한 번) */
  private whimCount(): number {
    const ids = new Set<string>();
    for (const id of this.config.whims) if (Mutators.find(id)?.kind === 'whim') ids.add(id);
    return ids.size;
  }

  // ── 저장 ──────────────────────────────────────────────────────────────────

  /** 이어하기용으로 판을 뜬다. 길목 경계(지도)에서만 — 그 밖에서는 던진다. 결과는 JSON 으로 그대로 저장된다 */
  serialize(): unknown {
    if (this._phase !== 'map') throw new Error('[run] 길목 경계(지도)에서만 저장할 수 있다');
    return this.snapshot();
  }

  /**
   * 지금 남길 이어하기. 지도에서는 serialize() 와 같고, 숨은 우두머리 싸움(과 그 안의 고르기) 동안은 그 싸움 앞의 지도.
   * 그 밖(싸움 · 고르기 · 이야기)에서는 null: 지난 길목 경계의 저장을 그대로 둔다
   */
  savePoint(): unknown {
    if (this._phase === 'map') return this.snapshot();
    if (this.hiddenSave !== null && this._phase !== 'ended') return deep(this.hiddenSave);
    return null;
  }

  private snapshot(): unknown {
    const streams: SavedState['streams'] = {};
    for (const [name, rng] of this.streams) {
      // 부호 없는 수로 맞춘다: 같은 상태가 늘 같은 글자로 저장되게
      const [x, y, z, w] = rng.getState();
      streams[name] = [x >>> 0, y >>> 0, z >>> 0, w >>> 0];
    }
    const s: SavedState = {
      v: RUN_SAVE_VERSION,
      config: this.config,
      act: this.act,
      depth: this.depth,
      time: this.time,
      xp: this.xp,
      level: this.level,
      biomeId: this.biomeId,
      map: this.map,
      fights: this.fights,
      streams,
      seats: this.seats.map((seat) => {
        const p = this.playerOf(seat);
        return {
          slot: seat.slot,
          hp: p.hp,
          coins: p.coins,
          weapon: { defId: p.weapon.defId, level: p.weapon.level, awakened: p.weapon.awakened },
          skills: p.skills.map((k) => ({ defId: k.defId, level: k.level, awakened: k.awakened })),
          cards: p.cards.map((k) => ({ defId: k.defId, stacks: k.stacks })),
          counters: p.counters,
          revivesUsed: p.revivesUsed,
          kills: p.kills,
          damageDealt: p.damageDealt,
          damageTaken: p.damageTaken,
          rerollsUsed: seat.rerollsUsed,
          banishesUsed: seat.banishesUsed,
          banished: seat.banished,
          boons: seat.boons,
          notes: seat.notes,
          kept: keptMods(p),
        };
      }),
      seenEvents: [...this.seenEvents],
      storyShown: [...this.storyShown],
      bossKills: this.bossKills,
      bossSeen: this.bossSeen,
      counters: this.counters,
      kills: this.kills,
      nodeFeathers: this.nodeFeathers,
      bonusFeathers: this.bonusFeathers,
      bonusEggs: this.bonusEggs,
      actBossKills: this.actBossKills,
      actsCleared: this.actsCleared,
      noHitBosses: this.noHitBosses,
    };
    return deep(s);
  }

  private load(s: SavedState): void {
    this.act = s.act;
    this.depth = s.depth;
    this.time = s.time;
    this.xp = s.xp;
    this.level = s.level;
    this.biomeId = s.biomeId;
    this.map = deep(s.map);
    this.fights = s.fights;
    for (const name of Object.keys(s.streams)) this.stream(name).setState(s.streams[name]);
    for (const id of s.seenEvents) this.seenEvents.add(id);
    for (const id of s.storyShown) this.storyShown.add(id);
    this.bossKills.push(...s.bossKills);
    this.bossSeen.push(...s.bossSeen);
    Object.assign(this.counters, s.counters);
    this.kills = s.kills;
    this.nodeFeathers = s.nodeFeathers;
    this.bonusFeathers = s.bonusFeathers;
    this.bonusEggs = s.bonusEggs;
    this.actBossKills = s.actBossKills;
    this.actsCleared = s.actsCleared;
    this.noHitBosses = s.noHitBosses;
    for (const seat of this.seats) {
      const from = s.seats.find((x) => x.slot === seat.slot);
      const p = this.playerOf(seat);
      p.level = this.level;
      if (from === undefined) continue;
      seat.rerollsUsed = from.rerollsUsed;
      seat.banishesUsed = from.banishesUsed;
      seat.banished = from.banished.slice();
      seat.boons = deep(from.boons);
      seat.notes = deep(from.notes);
      p.counters = deep(from.counters);
      p.revivesUsed = from.revivesUsed;
      p.kills = from.kills;
      p.damageDealt = from.damageDealt;
      p.damageTaken = from.damageTaken;
      p.coins = from.coins;
      this.settle(seat, p, from, from.kept);
      p.hp = Math.min(p.maxHp, Math.max(1, from.hp));
    }
    this._phase = 'map';
  }

  /**
   * 길목 경계에서 밤손님의 구성과 보정치를 정해진 차례로 다시 세운다.
   * 이어서 하는 판과 저장에서 되살린 판이 같은 길을 밟게 하려는 것이다 — 보정치는 건 차례대로 더해지므로
   * 차례까지 같아야 다음 싸움이 한 치도 어긋나지 않는다.
   *  차례: char · meta · run · boon · revivesUsed · 콘텐츠가 건 것(이름순) · card:* · set:*
   * 콘텐츠가 스스로 건 보정('card:<id>#<key>')은 그대로 둔다(판 내내 자라는 최대 체력 같은 것이 길목마다 출렁이면 안 된다).
   * 다만 주인(그 패·족보·재주·연장)을 더는 들고 있지 않은 것은 여기서 걷는다.
   */
  private settle(
    seat: Seat,
    p: SimPlayer,
    build: Pick<SavedSeat, 'weapon' | 'skills' | 'cards'>,
    kept: Record<string, StatMod[]> = keptMods(p),
  ): void {
    const snapshot = deep({
      weapon: build.weapon,
      skills: build.skills.filter((k) => Skills.has(k.defId)),
      cards: build.cards.filter((k) => Cards.has(k.defId)),
    });
    const held = (owner: string): boolean => {
      const cut = owner.indexOf(':');
      const kind = owner.slice(0, cut);
      const id = owner.slice(cut + 1);
      if (kind === 'card') return snapshot.cards.some((k) => k.defId === id);
      if (kind === 'skill') return snapshot.skills.some((k) => k.defId === id);
      if (kind === 'weapon') return snapshot.weapon.defId === id;
      return true;
    };
    const hp = p.hp;
    for (const id of p.stats.sourceIds()) if (id !== 'char' && id !== 'meta') p.stats.clearMods(id);
    p.stats.setMods('run', this.mods.playerMods);
    p.stats.setMods('boon', seat.boons);
    if (p.revivesUsed > 0) p.stats.setMods('revivesUsed', [{ stat: 'revives', add: -p.revivesUsed }]);
    for (const id of Object.keys(kept).sort()) {
      if (held(id.slice(0, id.indexOf('#')))) p.stats.setMods(id, kept[id]);
    }
    restoreBuild(p, snapshot);
    for (const id of p.stats.sourceIds()) {
      const cut = id.indexOf('#');
      if (cut > 0 && id.startsWith('set:') && p.sets.indexOf(id.slice(4, cut)) < 0) p.stats.clearMods(id);
    }
    syncStats(p);
    // 다시 세우는 동안 최대 체력이 잠깐 줄었다 늘어도 체력은 그대로다
    p.hp = Math.min(p.maxHp, hp);
  }

  // ── 그 밖 ─────────────────────────────────────────────────────────────────

  private setPhase(p: RunPhase): void {
    this._phase = p;
    if (this.live) this.hooks.phase(p);
  }

  private refresh(): void {
    if (this.live) this.hooks.phase(this._phase);
  }

  private bump(key: string, n: number): void {
    if (key.startsWith('max:')) {
      if (n <= (this.counters[key] ?? -Infinity)) return;
      this.counters[key] = n;
    } else {
      if (n === 0) return;
      this.counters[key] = (this.counters[key] ?? 0) + n;
    }
    if (this.live) this.hooks.counter(key, n);
  }

  /** 이름 붙은 난수 줄기. 줄기마다 따로 흐르고, 상태가 저장된다 */
  private stream(name: string): Rng {
    let r = this.streams.get(name);
    if (r === undefined) {
      r = new Rng(`${this.config.seed}/${name}`);
      this.streams.set(name, r);
    }
    return r;
  }

  private playerOf(seat: Seat): SimPlayer {
    return this.world.bySlot[seat.slot] as SimPlayer;
  }

  private localChars(): string[] {
    const out: string[] = [];
    for (const p of this.world.players) if (p.local && out.indexOf(p.charId) < 0) out.push(p.charId);
    return out;
  }

  private damageTaken(): number {
    let n = 0;
    for (const p of this.world.players) n += p.damageTaken;
    return n;
  }
}

/** 저장된 판이 되살릴 만한 꼴인지 본다. 아니면 까닭을 적어 던진다 */
function checkSaved(saved: unknown): SavedState {
  const bad = (why: string): never => {
    throw new Error(`[run] 이어할 수 없는 저장이다: ${why}`);
  };
  if (typeof saved !== 'object' || saved === null) return bad('비어 있다');
  const s = deep(saved) as SavedState;
  if (READABLE_SAVES.indexOf(s.v) < 0) return bad(`판 저장 꼴이 다르다 (${String(s.v)})`);
  const c = s.config;
  if (typeof c !== 'object' || c === null || typeof c.seed !== 'string' || !Array.isArray(c.players) || c.players.length === 0) return bad('설정이 없다');
  if (!Array.isArray(c.metaMods) || !Array.isArray(c.perks) || !Array.isArray(c.unlocked) || !Array.isArray(c.whims)) return bad('설정이 덜 찼다');
  for (const p of c.players) if (!Characters.has(p.charId)) return bad(`없는 밤손님 ${String(p.charId)}`);
  for (const k of ['act', 'depth', 'time', 'xp', 'level', 'fights', 'kills'] as const) {
    if (typeof s[k] !== 'number' || !Number.isFinite(s[k]) || s[k] < 0) return bad(`${k} 가 수가 아니다`);
  }
  if (s.act < 1 || s.level < 1) return bad('경이나 단계가 1 보다 작다');
  if (!Biomes.has(s.biomeId)) return bad(`없는 경 ${String(s.biomeId)}`);
  const map = s.map;
  if (typeof map !== 'object' || map === null || !Array.isArray(map.nodes) || map.nodes.length === 0) return bad('지도가 없다');
  if (!Number.isInteger(map.at) || map.at < -1 || map.at >= map.nodes.length) return bad('지도 위의 자리가 틀렸다');
  for (let i = 0; i < map.nodes.length; i++) {
    const n = map.nodes[i];
    if (typeof n !== 'object' || n === null || n.id !== i || !Array.isArray(n.next)) return bad(`길목 ${i} 이 깨졌다`);
    for (const id of n.next) if (!Number.isInteger(id) || id <= i || id >= map.nodes.length) return bad(`길목 ${i} 의 길이 틀렸다`);
    if (n.kind === 'boss' && (typeof n.bossId !== 'string' || !Bosses.has(n.bossId))) return bad(`없는 우두머리 ${String(n.bossId)}`);
    // 2 에서 붙은 미리 정한 것들: 콘텐츠가 사라졌으면 들어설 때 다시 고르게 걷는다
    if (n.bossNext !== undefined && (typeof n.bossNext !== 'string' || !Bosses.has(n.bossNext))) delete n.bossNext;
    if (n.eliteId !== undefined && (typeof n.eliteId !== 'string' || !Enemies.has(n.eliteId))) delete n.eliteId;
    if (n.eventId !== undefined && (typeof n.eventId !== 'string' || !Events.has(n.eventId))) delete n.eventId;
  }
  if (!Array.isArray(s.seats) || typeof s.streams !== 'object' || s.streams === null) return bad('자리가 없다');
  for (const seat of s.seats) {
    if (typeof seat !== 'object' || seat === null || !Weapons.has(seat.weapon?.defId)) return bad('연장이 없다');
    if (!Array.isArray(seat.skills) || !Array.isArray(seat.cards) || !Array.isArray(seat.boons)) return bad('구성이 깨졌다');
    seat.banished = Array.isArray(seat.banished) ? seat.banished : [];
    seat.notes = Array.isArray(seat.notes) ? seat.notes : [];
    seat.counters = typeof seat.counters === 'object' && seat.counters !== null ? seat.counters : {};
    seat.kept = typeof seat.kept === 'object' && seat.kept !== null ? seat.kept : {};
  }
  for (const k of ['seenEvents', 'storyShown', 'bossKills', 'bossSeen'] as const) if (!Array.isArray(s[k])) return bad(`${k} 가 없다`);
  if (typeof s.counters !== 'object' || s.counters === null) return bad('통계가 없다');
  for (const k of ['nodeFeathers', 'bonusFeathers', 'bonusEggs', 'actBossKills', 'actsCleared', 'noHitBosses'] as const) {
    if (typeof s[k] !== 'number' || !Number.isFinite(s[k])) s[k] = 0;
  }
  return s;
}

export type { NodeKind };
