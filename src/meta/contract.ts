/**
 * 굴(메타 진행)이 밖에 내놓는 것. 구현은 src/meta/index.ts 가 `export const meta: MetaApi` 로.
 */
import type { ReadonlySignal } from '@preact/signals';
import type { RunConfig, RunResult, StatMod } from '@/sim/types';
import type { RunRewards, SaveData, SavedRun, Settings } from './types';

/** 끝난 판이 어떤 판이었는지. RunConfig 가 그대로 들어맞는다 */
export interface RunInfo {
  mode: RunConfig['mode'];
  /** 깊이 0..20 */
  depth: number;
  seed?: string;
}

export interface LevelInfo {
  level: number;
  /** 이번 단계에서 쌓인 양 / 다음 단계까지 필요한 양 */
  into: number;
  need: number;
}

export interface MetaApi {
  /** 저장 데이터. 읽기 전용 신호 — 바뀌면 화면이 따라 바뀐다. 고칠 때는 아래 함수로만 */
  readonly save: ReadonlySignal<SaveData>;
  /** 저장소를 쓸 수 있는가 (false 면 이번 방문 동안만 기억한다) */
  readonly persistent: boolean;

  load(): void;
  /** 설정 일부를 바꾸고 저장 */
  setSettings(patch: Partial<Settings>): void;
  setLast(patch: Partial<SaveData['last']>): void;

  // 밤눈
  accountInfo(): LevelInfo;
  /** 밤눈 단계가 주는 보정치 */
  accountMods(level?: number): StatMod[];
  /** 밤눈 다음 단계에서 오르는 것 한 줄 */
  accountNextPerk(): string;

  // 살림
  upgradeRank(id: string): number;
  /** 다음 단계 값. 더 올릴 수 없으면 null */
  upgradeCost(id: string): number | null;
  canBuyUpgrade(id: string): boolean;
  buyUpgrade(id: string): boolean;
  /** 살림 전부를 깃털로 되돌린다 */
  refundUpgrades(): void;

  // 해금·도감
  /** 콘텐츠가 풀려 있는가 (def.unlock 이 없거나, 그 업적을 달성했으면 true) */
  isUnlocked(def: { id: string; unlock?: string }): boolean;
  /** 풀린 콘텐츠 id 전부 (RunConfig.unlocked 에 넣는다) */
  unlockedIds(): string[];
  hasSeen(id: string): boolean;
  markSeen(ids: string[]): void;
  /** 새 소식(알림 점)을 확인 처리 */
  clearFresh(id?: string): void;
  achievementProgress(id: string): { value: number; goal: number; done: boolean };
  loreUnlocked(id: string): boolean;
  storySeen(id: string): boolean;
  markStory(id: string): void;

  // 숙련
  masteryInfo(charId: string): LevelInfo;

  // 판
  /** 출발 설정으로 RunConfig 를 만든다(솔로). 살림·밤눈 보정과 해금 목록이 들어간다 */
  buildRunConfig(opts: {
    charId: string;
    weaponId?: string | null;
    depth: number;
    whims: string[];
    mode: RunConfig['mode'];
    seed?: string;
    name?: string;
  }): RunConfig;
  /**
   * 판이 끝났을 때. 깃털·밤눈·업적·통계를 반영하고 결과 화면에 보여 줄 것을 돌려준다.
   * config 에는 그 판의 RunConfig 를 그대로 넘기면 된다(방식·깊이·씨앗만 읽는다). 생략하면 마지막
   * buildRunConfig / saveRun 의 것을 쓴다 — 손님으로 낀 판처럼 굴이 설정을 만든 적 없는 판은 꼭 넘길 것.
   */
  applyRunResult(result: RunResult, config?: RunInfo): RunRewards;
  /** 깊이 n 을 고를 수 있는가 */
  depthUnlocked(n: number): boolean;
  /** 오늘 밤의 씨앗 */
  dailySeed(date?: Date): string;
  dailyDone(date?: Date): boolean;

  // 이어하기
  saveRun(run: SavedRun | null): void;
  savedRun(): SavedRun | null;

  // 내보내기
  exportCode(): string;
  importCode(code: string): boolean;
  reset(): void;
  /** 놀이 시간 누적(초) — 게임 루프가 가끔 부른다 */
  addPlayTime(seconds: number): void;
}
