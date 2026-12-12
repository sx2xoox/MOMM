/**
 * 굴(메타 진행) 규격. 저장 데이터의 꼴과 설정.
 * 저장은 판과 판 사이에 남는 모든 것이다 — 밤눈, 깃털, 강화, 해금, 도감, 업적, 통계, 설정.
 */
import type { CardStack, SkillInstance, WeaponInstance } from '@/sim/types';

export const SAVE_VERSION = 1;
export const SAVE_KEY = 'cheotdak.save.v1';

export type GameAction =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'fire'
  | 'dash'
  | 'skill'
  | 'interact'
  | 'pause'
  | 'detail'; // 더 보기(누르고 있는 동안 자세한 설명)

export interface Settings {
  lang: 'ko' | 'en';
  /** 0..1 */
  master: number;
  music: number;
  sfx: number;
  /** 화면 흔들림 0..1 */
  shake: number;
  /** 번쩍임 줄이기 */
  reduceFlash: boolean;
  damageNumbers: boolean;
  /** 가까운 닭을 알아서 겨눈다 */
  autoAim: boolean;
  /** 알아서 쏜다 */
  autoFire: boolean;
  /** 닭의 탄에 흰 테두리를 둘러 더 또렷하게 */
  boldBullets: boolean;
  /** 화면 글씨 크기 배율 0.85..1.3 */
  uiScale: number;
  /** 싸움 중 시간 표시 */
  showTimer: boolean;
  /** 키 배정: 동작 → KeyboardEvent.code 또는 'Mouse0' */
  keys: Record<GameAction, string[]>;
  /** 함께하기에서 보일 이름 */
  nickname: string;
  /** 함께하기 중계 주소 (ws:// · wss://). 없거나 빈 값이면 게임을 내준 페이지의 /relay */
  relay?: string;
  /** 처음 안내를 봤는가 */
  seenGuide: boolean;
}

export interface CharMastery {
  xp: number;
  level: number;
  runs: number;
  wins: number;
  /** 이 밤손님으로 깬 가장 높은 깊이 (-1 = 아직) */
  bestDepth: number;
}

/**
 * 통계 카운터 이름 규칙 (업적·도감·이야기 조건이 이 이름을 쓴다):
 *  더하는 값   runs · wins · dawns(진 횟수) · kills · usurps(찬탈) · crowCuts(울음 끊기) · playSeconds
 *              bossKills · coins · cards · awakens · revives · eliteKills · chests · events
 *              kill:<enemyId> · boss:<bossId> · char:<charId>(그 밤손님으로 한 판 수) · win:<charId>
 *              set:<setId>(완성 횟수) · weapon:<weaponId>(들고 이긴 횟수) · daily(오늘 밤 완주 횟수)
 *  최댓값      max: 로 시작하는 이름은 더하지 않고 더 큰 값만 남긴다.
 *              max:act(가장 멀리 간 경) · max:depthWon(이긴 가장 높은 깊이, 기본 깊이는 0) · max:endless(끝없는 밤 최고 길목 수)
 *              max:level · max:usurpChain · max:cardsHeld · max:noHitBoss(안 맞고 잡은 우두머리 수, 한 판)
 *  굴이 적는 값 판 결과에 없어도 굴(src/meta)이 스스로 채운다. 업적·이야기 조건에 그대로 쓸 수 있다.
 *              earned:feathers · earned:eggs(지금까지 번 것 전부, 업적 보상 포함)
 *              max:account(밤눈 단계) · max:mastery(가장 높은 숙련) · max:mastery:<charId>
 *              max:upgrades(한꺼번에 들고 있던 살림 단계 수) · max:seen(도감에 든 것의 수)
 */
export type Counters = Record<string, number>;

/** 길목 사이에서 저장해 두는 진행 중인 판 (이어하기) */
export interface SavedRun {
  v: number;
  /** RunConfig 를 그대로 */
  config: unknown;
  /** 엔진이 직렬화한 판 상태 */
  state: unknown;
  savedAt: number;
}

export interface DailyRecord {
  /** 'YYYY-MM-DD' (그 기기의 날짜) */
  date: string;
  /** 그날 가장 잘한 판에서 잡은 닭의 수 */
  best: number;
  /** 그날의 판을 끝까지 지켰는가 */
  done: boolean;
}

export interface SaveData {
  v: number;
  createdAt: number;
  updatedAt: number;
  /** 밤눈: 놀수록 쌓이는 계정 경험치 */
  account: { xp: number; level: number };
  feathers: number;
  eggs: number;
  /** 굴 강화 id → 단계 */
  upgrades: Record<string, number>;
  /** 달성한 업적 id → 달성 시각 */
  achievements: Record<string, number>;
  /** 아직 확인하지 않은 새 해금·업적 (굴에서 알림 점) */
  fresh: string[];
  codex: {
    /** 만난 것들의 id (닭·우두머리·패·연장·재주…) */
    seen: Record<string, true>;
    /** 읽은 이야기 조각 */
    lore: Record<string, true>;
  };
  mastery: Record<string, CharMastery>;
  counters: Counters;
  /** 본 이야기 토막 id */
  story: Record<string, true>;
  daily: DailyRecord[];
  settings: Settings;
  /** 마지막으로 고른 출발 설정 */
  last: { charId: string; weaponId: string | null; depth: number; whims: string[] };
  run: SavedRun | null;
  /**
   * 굴이 혼자 쓰는 장부. 화면은 읽지 않는다.
   *  feathers · eggs  살림에 실제로 낸 값 (값이 바뀐 뒤에도 낸 만큼 그대로 돌려주려고 적어 둔다)
   *  play             addPlayTime 으로 이미 센 초 (판 결과의 playSeconds 와 겹쳐 세지 않으려고 적어 둔다)
   */
  ledger?: { feathers: number; eggs: number; play: number };
}

/** 결과 화면에 보여 줄, 한 판이 굴에 남긴 것 */
export interface RunRewards {
  /** 이번 결과로 늘어난 깃털 전부 (새로 달성한 업적의 보상 포함) */
  feathers: number;
  /** 이번 결과로 늘어난 황금알 전부 (처음 잡은 우두머리의 알, 업적 보상 포함) */
  eggs: number;
  accountXp: number;
  levelBefore: number;
  levelAfter: number;
  /** 새로 달성한 업적 id */
  achievements: string[];
  /** 새로 풀린 콘텐츠 id */
  unlocks: string[];
  /** 새로 열린 이야기 조각 id */
  lore: string[];
  masteryBefore: number;
  masteryAfter: number;
  /** 이번에 처음 잡은 우두머리 id (하나에 황금알 1개가 eggs 에 들어 있다) */
  firstKills?: string[];
  /** 이번에 새로 고를 수 있게 된 가장 높은 깊이. 없으면 생략 */
  depthOpened?: number;
}

/** 결과 화면용 요약에 쓰는 구성 */
export interface BuildSummary {
  charId: string;
  weapon: WeaponInstance;
  skills: SkillInstance[];
  cards: CardStack[];
  sets: string[];
}
