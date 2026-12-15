/**
 * 굴 — 판과 판 사이에 남는 모든 것.
 * 밖에서는 `meta` 하나만 쓰면 된다. 저장은 읽기 전용 신호(meta.save)로 내보내고, 고칠 때는 여기 함수로만 고친다.
 *
 * 파일 나눔
 *   store      저장소 읽고 쓰기 (막힌 저장소, 쓰기 간격, 탭 닫힘)
 *   migrate    저장의 판 올림            sanitize   틀린 칸 버리기
 *   codec      내보내는 글               defaults   처음 상태
 *   account    밤눈 곡선과 보정치        mastery    숙련
 *   upgrades   살림                      progress   업적·이야기 조각·해금
 *   runs       판 결과 들이기
 */
import { signal } from '@preact/signals';
import type { ReadonlySignal } from '@preact/signals';
import { setLang, tx } from '@/i18n';
import { Achievements, Characters, Lores, MetaUpgrades, Mutators } from '@/sim/registry';
import type { LText, RunConfig, RunResult, StatMod } from '@/sim/types';
import { accountGainAt, accountLevelInfo, accountModsAt } from './account';
import { decodeCode, encodeCode } from './codec';
import type { LevelInfo, MetaApi, RunInfo } from './contract';
import { DEPTH_MAX, freshSave } from './defaults';
import { altWeaponSlots, masteryLevelInfo } from './mastery';
import { migrate } from './migrate';
import { bump, met, owns, settle, UNLOCKABLE } from './progress';
import { applyResult, clampDepth, dailySeedOf, dailyWhims, depthCeiling, localDate, runInfoFrom } from './runs';
import { isId, mergeSettings, num, sanitizeSave } from './sanitize';
import { BROKEN_KEY, REPLACED_KEY, SaveStore } from './store';
import type { StorageLike, StoreEnv } from './store';
import { SAVE_VERSION } from './types';
import type { RunRewards, SaveData, SavedRun, Settings } from './types';
import {
  mergeMods,
  priceOf,
  rankOf,
  requirementMet,
  stepCost,
  upgradeMods,
  upgradePerks,
} from './upgrades';

/** MetaApi 에 더해 굴이 내놓는 것 */
export interface MetaExtras {
  /** 숙련으로 풀린 다른 시작 연장 (CharacterDef.altWeapons 중에서, 숙련 3·6·9… 에 하나씩) */
  altWeaponsUnlocked(charId: string): string[];
  /** 그 밤눈 단계에 오르며 붙는 것을 한 줄씩 (결과 화면에서 "밤눈이 올랐다" 아래에) */
  accountGainLines(level: number): string[];
  /** 고를 수 있는 가장 높은 깊이 */
  maxDepth(): number;
  /** 밀린 저장을 지금 쓴다 (다시 불러오기 직전 등) */
  flush(): void;
  /** 가져오기·초기화로 덮인 직전의 저장으로 되돌린다. 남겨 둔 것이 없으면 false */
  restoreReplaced(): boolean;
  /**
   * 저장을 읽고 쓸 곳을 바꿔 끼운다. load() 전에 부른다(그 뒤라면 다음 load() 부터 따른다).
   * null 이면 저장소가 없는 것으로 친다. 개발용 견본 화면이 진짜 저장을 건드리지 않게 할 때 쓴다.
   */
  useStorage(storage: StorageLike | null): void;
}

export type Meta = MetaApi & MetaExtras;

export type MetaEnv = StoreEnv;

/** 한 번에 이보다 긴 놀이 시간은 믿지 않는다(초) */
const PLAY_CHUNK_MAX = 3600;
/** 놀이 시간은 이만큼 모였을 때 저장에 넣는다(초). 싸움 중에 저장 신호가 자주 바뀌지 않게 */
const PLAY_POUR_SECONDS = 5;

const DEV = ((): boolean => {
  try {
    return import.meta.env?.DEV === true;
  } catch {
    return false;
  }
})();

/**
 * 개발 중에는 저장을 얼린다. 화면이 meta.save.value 를 제자리에서 고치면(저장도 안 되고 화면도 안 바뀐다)
 * 그 자리에서 던져서 알려 준다. 이어하기 판(run)은 엔진의 것이라 건드리지 않는다.
 */
function freeze(save: SaveData): void {
  const walk = (v: unknown): void => {
    if (typeof v !== 'object' || v === null || Object.isFrozen(v)) return;
    Object.freeze(v);
    for (const child of Object.values(v)) walk(child);
  };
  for (const key of Object.keys(save) as Array<keyof SaveData>) if (key !== 'run') walk(save[key]);
  Object.freeze(save);
}

type Parsed = { save: SaveData; newer: boolean };

export function createMeta(env: MetaEnv = {}): Meta {
  const now = env.now ?? Date.now;
  const state = signal<SaveData>(freshSave(now()));
  /** 지금 도는 판의 방식·깊이 (판 결과에는 이게 없다) */
  let active: RunInfo | null = null;
  /** 아직 저장에 넣지 않은 놀이 시간(초) */
  let playBuffer = 0;
  const applied = new WeakMap<RunResult, RunRewards>();

  // 저장소는 load() 때 찾는다. useStorage 가 그 전에 바꿔 끼울 수 있게 사본을 쥔다
  const storeEnv: StoreEnv = { ...env };
  const store = new SaveStore(
    storeEnv,
    (slim) => JSON.stringify(slim ? { ...state.value, run: null } : state.value),
    (text) => {
      // 다른 탭이 저장했다. 이쪽에 밀린 변화가 없고 저쪽이 더 새것이면 따라간다
      const parsed = parse(text);
      if (parsed && !parsed.newer && !store.pending && parsed.save.updatedAt >= state.value.updatedAt) {
        show(parsed.save);
        setLang(parsed.save.settings.lang);
      }
    },
    () => pourPlayTime(),
  );

  /** 저장을 바꿔 끼운다 (쓰지는 않는다) */
  function show(next: SaveData): void {
    if (DEV) freeze(next);
    state.value = next;
  }

  /** 저장을 바꿔 끼우고 저장소에 쓴다. next 는 이 함수에 넘긴 뒤 고치지 않는다 */
  function commit(next: SaveData, lazy = false): void {
    next.updatedAt = now();
    show(next);
    store.touch(lazy);
  }

  /** 고쳐 써도 되는 사본. 자주 바뀌는 가지만 새로 뜬다 */
  function draft(): SaveData {
    const s = state.value;
    return {
      ...s,
      account: { ...s.account },
      upgrades: { ...s.upgrades },
      achievements: { ...s.achievements },
      fresh: [...s.fresh],
      codex: { seen: { ...s.codex.seen }, lore: { ...s.codex.lore } },
      mastery: { ...s.mastery },
      counters: { ...s.counters },
      ledger: s.ledger ? { ...s.ledger } : undefined,
    };
  }

  /** 글(JSON 또는 내보낸 글)을 저장으로. 저장이 아니면 null */
  function parse(text: string): Parsed | null {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      const decoded = decodeCode(text);
      if (!decoded.ok) return null;
      raw = decoded.data;
    }
    const moved = migrate(raw);
    if (moved.ok) return { save: sanitizeSave(moved.data, now()), newer: false };
    // 이 게임보다 새 판의 저장: 아는 칸만 읽어서 보여 주되, 덮어쓰지는 않는다
    if (moved.why === 'newer') return { save: sanitizeSave(raw, now()), newer: true };
    return null;
  }

  /** 저장을 통째로 바꾼다 (불러오기, 가져오기, 초기화) */
  function replace(save: SaveData, write: boolean): void {
    active = null;
    playBuffer = 0;
    const d: SaveData = {
      ...save,
      achievements: { ...save.achievements },
      fresh: [...save.fresh],
      codex: { seen: { ...save.codex.seen }, lore: { ...save.codex.lore } },
      counters: { ...save.counters },
    };
    // 그 사이 게임에 새로 들어온 업적 중 이미 채운 것을 거둔다
    const gains = settle(d, now());
    if (write || gains.changed) commit(d);
    else show(d);
    setLang(d.settings.lang);
  }

  function load(): void {
    const opened = store.open();
    let parsed = opened.text === null ? null : parse(opened.text);
    let write = opened.from === 'host';
    if (opened.text !== null && opened.from === 'storage' && !parsed) {
      // 읽을 수 없는 저장은 치워 두고 새로 시작한다. 호스트 주머니에 성한 것이 있으면 그것을 쓴다
      store.keep(BROKEN_KEY, opened.text);
      const hosted = store.hostText();
      parsed = hosted ? parse(hosted) : null;
      write = true;
    }
    if (parsed?.newer) store.lock();
    replace(parsed?.save ?? freshSave(now()), write);
  }

  // ── 설정 ───────────────────────────────────────────────────────────────────

  function setSettings(patch: Partial<Settings>): void {
    const s = state.value;
    const next = mergeSettings(s.settings, patch);
    if (JSON.stringify(next) === JSON.stringify(s.settings)) return;
    commit({ ...s, settings: next });
    setLang(next.lang);
  }

  function setLast(patch: Partial<SaveData['last']>): void {
    const s = state.value;
    const next = { ...s.last, whims: [...s.last.whims] };
    if (isId(patch.charId)) next.charId = patch.charId;
    if (patch.weaponId === null || isId(patch.weaponId)) next.weaponId = patch.weaponId;
    if (typeof patch.depth === 'number') next.depth = clampDepth(patch.depth);
    if (Array.isArray(patch.whims)) next.whims = [...new Set(patch.whims.filter(isId))];
    if (JSON.stringify(next) === JSON.stringify(s.last)) return;
    commit({ ...s, last: next });
  }

  // ── 밤눈 ───────────────────────────────────────────────────────────────────

  const accountInfo = (): LevelInfo => accountLevelInfo(state.value.account.xp);
  const accountMods = (level?: number): StatMod[] => accountModsAt(level ?? state.value.account.level);
  const accountGainLines = (level: number): string[] => accountGainAt(level).lines.map((l: LText) => tx(l));
  const accountNextPerk = (): string => accountGainLines(state.value.account.level + 1).join(' ');

  // ── 살림 ───────────────────────────────────────────────────────────────────

  function upgradeRank(id: string): number {
    const def = MetaUpgrades.find(id);
    return def ? rankOf(state.value.upgrades, def) : Math.max(0, Math.floor(num(state.value.upgrades, id) ?? 0));
  }

  function upgradeCost(id: string): number | null {
    const def = MetaUpgrades.find(id);
    return def ? stepCost(def, rankOf(state.value.upgrades, def)) : null;
  }

  function canBuyUpgrade(id: string): boolean {
    const def = MetaUpgrades.find(id);
    const cost = upgradeCost(id);
    const s = state.value;
    return !!def && cost !== null && requirementMet(s.upgrades, def) && s[def.currency] >= cost;
  }

  function buyUpgrade(id: string): boolean {
    if (!canBuyUpgrade(id)) return false;
    const def = MetaUpgrades.get(id);
    const d = draft();
    const rank = rankOf(d.upgrades, def);
    const cost = stepCost(def, rank)!;
    // 장부가 없던 저장이면 지금 값표로 한 번 세어 둔다
    const ledger = d.ledger ?? { ...priceOf(d.upgrades), play: 0 };
    ledger[def.currency] += cost;
    d.ledger = ledger;
    d[def.currency] -= cost;
    d.upgrades[id] = rank + 1;
    settle(d, now());
    commit(d);
    return true;
  }

  function refundUpgrades(): void {
    const s = state.value;
    if (Object.keys(s.upgrades).length === 0) return;
    // 낸 만큼 그대로 돌려준다. 장부가 없으면 지금 값표로 센다
    const spent = s.ledger ?? priceOf(s.upgrades);
    commit({
      ...s,
      feathers: s.feathers + spent.feathers,
      eggs: s.eggs + spent.eggs,
      upgrades: {},
      ledger: { feathers: 0, eggs: 0, play: s.ledger?.play ?? 0 },
    });
  }

  // ── 해금·도감 ──────────────────────────────────────────────────────────────

  function isUnlocked(def: { id: string; unlock?: string }): boolean {
    return !def.unlock || owns(state.value.achievements, def.unlock);
  }

  function unlockedIds(): string[] {
    const ids = new Set<string>();
    for (const registry of UNLOCKABLE) for (const def of registry.all()) if (isUnlocked(def)) ids.add(def.id);
    return [...ids];
  }

  const hasSeen = (id: string): boolean => owns(state.value.codex.seen, id);

  function markSeen(ids: string[]): void {
    const s = state.value;
    const add = ids.filter((id) => isId(id) && !owns(s.codex.seen, id));
    if (add.length === 0) return;
    const d = draft();
    for (const id of add) d.codex.seen[id] = true;
    settle(d, now());
    commit(d);
  }

  function clearFresh(id?: string): void {
    const s = state.value;
    const fresh = id === undefined ? [] : s.fresh.filter((f) => f !== id);
    if (fresh.length === s.fresh.length) return;
    commit({ ...s, fresh });
  }

  function achievementProgress(id: string): { value: number; goal: number; done: boolean } {
    const s = state.value;
    const done = owns(s.achievements, id);
    const def = Achievements.find(id);
    // 목표가 0 이하인 조건("깊이 0 을 이겼다")은 했다/안 했다로만 보인다
    if (!def || def.goal.gte <= 0) return { value: done ? 1 : 0, goal: 1, done };
    const goal = def.goal.gte;
    const value = done ? goal : Math.max(0, Math.min(goal, num(s.counters, def.goal.counter) ?? 0));
    return { value, goal, done };
  }

  function loreUnlocked(id: string): boolean {
    const s = state.value;
    if (s.codex.lore[id] === true) return true;
    const def = Lores.find(id);
    return !!def && met(s.counters, def.when);
  }

  const storySeen = (id: string): boolean => state.value.story[id] === true;

  function markStory(id: string): void {
    const s = state.value;
    if (!isId(id) || s.story[id] === true) return;
    commit({ ...s, story: { ...s.story, [id]: true } });
  }

  // ── 숙련 ───────────────────────────────────────────────────────────────────

  const masteryInfo = (charId: string): LevelInfo =>
    masteryLevelInfo(owns(state.value.mastery, charId) ? state.value.mastery[charId]!.xp : 0);

  function altWeaponsUnlocked(charId: string): string[] {
    const alts = Characters.find(charId)?.altWeapons ?? [];
    return alts.slice(0, altWeaponSlots(masteryInfo(charId).level));
  }

  // ── 판 ─────────────────────────────────────────────────────────────────────

  const maxDepth = (): number => depthCeiling(state.value.counters);
  const depthUnlocked = (n: number): boolean => n <= 0 || (n <= DEPTH_MAX && n <= maxDepth());

  const dailySeed = (date?: Date): string => dailySeedOf(date ?? new Date(now()));

  function dailyDone(date?: Date): boolean {
    const day = localDate(date ?? new Date(now()));
    return state.value.daily.some((r) => r.date === day && r.done);
  }

  function buildRunConfig(opts: {
    charId: string;
    weaponId?: string | null;
    depth: number;
    whims: string[];
    mode: RunConfig['mode'];
    seed?: string;
    name?: string;
  }): RunConfig {
    const s = state.value;
    // 아직 열리지 않은 깊이는 열린 데까지만. 직접 짠 판(custom)은 묻지 않는다
    let depth = clampDepth(opts.depth);
    if (opts.mode !== 'custom') depth = Math.min(depth, maxDepth());
    // 변덕은 풀린 것만 (직접 짠 판은 묻지 않는다). 오늘 밤은 아래에서 날짜 씨앗으로 정한다
    const picked = [...new Set(opts.whims)].filter((id) => {
      const def = Mutators.find(id);
      return def?.kind === 'whim' && (opts.mode === 'custom' || isUnlocked(def));
    });
    // 시작 연장은 그 밤손님의 기본 연장이거나 숙련으로 푼 것이어야 한다. 아니면 기본으로
    const char = Characters.find(opts.charId);
    const weaponId =
      opts.weaponId &&
      opts.weaponId !== char?.weapon &&
      (opts.mode === 'custom' || altWeaponsUnlocked(opts.charId).includes(opts.weaponId))
        ? opts.weaponId
        : null;
    const seed =
      opts.seed ??
      (opts.mode === 'daily'
        ? dailySeed()
        : `${now().toString(36)}-${Math.floor(Math.random() * 0x7fffffff).toString(36)}`);

    // 오늘 밤: 사람이 고르지 않는다. 그날의 씨앗이 어려운 변덕 하나와 비킨 변덕 하나를 켠다 (잠긴 것도)
    const whims = opts.mode === 'daily' ? dailyWhims(seed) : picked;
    const config: RunConfig = {
      seed,
      mode: opts.mode,
      depth,
      whims,
      players: [
        {
          slot: 0,
          name: opts.name ?? s.settings.nickname,
          charId: opts.charId,
          local: true,
          ...(weaponId ? { weaponId } : {}),
        },
      ],
      metaMods: [mergeMods([...accountModsAt(s.account.level), ...upgradeMods(s.upgrades)])],
      perks: [upgradePerks(s.upgrades)],
      unlocked: unlockedIds(),
    };
    active = { mode: config.mode, depth, seed };
    // 오늘 밤은 모두 같은 판이라 고른 것이 없다. 평소 고른 것을 덮지 않는다
    if (opts.mode !== 'daily') setLast({ charId: opts.charId, weaponId, depth, whims: picked });
    return config;
  }

  function applyRunResult(result: RunResult, config?: RunInfo): RunRewards {
    // 같은 결과를 두 번 넘겨도 한 번만 반영한다
    const before = applied.get(result);
    if (before) return before;
    pourPlayTime();
    const s = state.value;
    const info: RunInfo = runInfoFrom(config) ??
      active ??
      runInfoFrom(s.run?.config) ?? { mode: 'story', depth: clampDepth(result.depth) };
    const d = draft();
    const rewards = applyResult(d, result, info, now());
    active = null;
    commit(d);
    applied.set(result, rewards);
    return rewards;
  }

  /** 모아 둔 놀이 시간을 저장에 넣는다 */
  function pourPlayTime(): void {
    if (playBuffer <= 0) return;
    const seconds = Math.round(playBuffer * 100) / 100;
    playBuffer = 0;
    const d = draft();
    bump(d.counters, 'playSeconds', seconds);
    d.counters.playSeconds = Math.round(d.counters.playSeconds! * 100) / 100;
    const ledger = d.ledger ?? { ...priceOf(d.upgrades), play: 0 };
    ledger.play = Math.round((ledger.play + seconds) * 100) / 100;
    d.ledger = ledger;
    settle(d, now());
    commit(d, true);
  }

  function addPlayTime(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    playBuffer += Math.min(seconds, PLAY_CHUNK_MAX);
    // 프레임마다 불려도 저장과 화면은 몇 초에 한 번만 바뀐다. 탭이 닫힐 때는 모으던 것까지 쓴다
    if (playBuffer >= PLAY_POUR_SECONDS) pourPlayTime();
  }

  // ── 이어하기 ───────────────────────────────────────────────────────────────

  function saveRun(run: SavedRun | null): void {
    const s = state.value;
    if (run === null) {
      if (s.run !== null) commit({ ...s, run: null });
      return;
    }
    if (typeof run !== 'object' || run.config == null || run.state == null) return;
    active = runInfoFrom(run.config) ?? active;
    commit({
      ...s,
      run: {
        v: Number.isFinite(run.v) ? run.v : 0,
        config: run.config,
        state: run.state,
        savedAt: Number.isFinite(run.savedAt) && run.savedAt > 0 ? run.savedAt : now(),
      },
    });
  }

  const savedRun = (): SavedRun | null => state.value.run;

  // ── 내보내기 ───────────────────────────────────────────────────────────────

  /** 이어하기 판은 싣지 않는다 (글이 길어지고, 옮겨 간 곳에서 이어 갈 수 있다는 보장이 없다) */
  function exportCode(): string {
    pourPlayTime();
    return encodeCode({ ...state.value, run: null });
  }

  function importCode(code: string): boolean {
    const decoded = decodeCode(code);
    if (!decoded.ok) return false;
    const raw = decoded.data;
    // 판 번호가 없거나 이 게임보다 새 판이면 받지 않는다
    const v = typeof raw === 'object' && raw !== null ? (raw as { v?: unknown }).v : undefined;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > SAVE_VERSION) return false;
    const moved = migrate(raw);
    if (!moved.ok) return false;
    swapIn({ ...sanitizeSave(moved.data, now()), run: null });
    return true;
  }

  function reset(): void {
    const s = state.value;
    // 지우는 것은 진행이다. 소리 크기와 키 배정은 이 기기의 것이라 남긴다
    swapIn({ ...freshSave(now()), settings: { ...s.settings, seenGuide: false } });
  }

  /** 지금 저장을 곁자리에 남기고 새 저장으로 바꾼다 */
  function swapIn(next: SaveData): void {
    playBuffer = 0;
    store.keep(REPLACED_KEY, JSON.stringify(state.value));
    replace(next, true);
    store.flush();
  }

  function restoreReplaced(): boolean {
    const text = store.read(REPLACED_KEY);
    const parsed = text ? parse(text) : null;
    if (!parsed || parsed.newer) return false;
    swapIn(parsed.save);
    return true;
  }

  return {
    save: state as ReadonlySignal<SaveData>,
    get persistent() {
      return store.persistent;
    },
    load,
    setSettings,
    setLast,
    accountInfo,
    accountMods,
    accountNextPerk,
    upgradeRank,
    upgradeCost,
    canBuyUpgrade,
    buyUpgrade,
    refundUpgrades,
    isUnlocked,
    unlockedIds,
    hasSeen,
    markSeen,
    clearFresh,
    achievementProgress,
    loreUnlocked,
    storySeen,
    markStory,
    masteryInfo,
    buildRunConfig,
    applyRunResult,
    depthUnlocked,
    dailySeed,
    dailyDone,
    saveRun,
    savedRun,
    exportCode,
    importCode,
    reset,
    addPlayTime,
    altWeaponsUnlocked,
    accountGainLines,
    maxDepth,
    flush: () => store.flush(),
    restoreReplaced,
    useStorage: (storage) => {
      storeEnv.storage = storage;
    },
  };
}

/** 게임이 쓰는 굴. 시작할 때 콘텐츠를 읽어 들인 뒤 meta.load() 를 한 번 부른다 */
export const meta: Meta = createMeta();

/** 숙련으로 풀린 다른 시작 연장 */
export const altWeaponsUnlocked = (charId: string): string[] => meta.altWeaponsUnlocked(charId);

export {
  ACCOUNT_BONUS_EVERY,
  ACCOUNT_NEED_CAP,
  ACCOUNT_XP_MAX,
  ACCOUNT_XP_PER_HOUR,
  accountGainAt,
  accountLevelAt,
  accountLevelInfo,
  accountModsAt,
  accountNeed,
  accountXpAt,
} from './account';
export type { AccountGain } from './account';
export { CODE_FORMAT } from './codec';
export {
  DEFAULT_CHAR,
  DEFAULT_KEYS,
  DEFAULT_NICKNAME,
  DEPTH_MAX,
  GAME_ACTIONS,
  NICKNAME_MAX,
  UI_SCALE_MAX,
  UI_SCALE_MIN,
  defaultKeys,
  defaultSettings,
  freshSave,
} from './defaults';
export {
  ALT_WEAPON_EVERY,
  MASTERY_MAX,
  TITLE_LEVELS,
  altWeaponSlots,
  titleIndex,
  masteryGain,
  masteryLevelAt,
  masteryLevelInfo,
  masteryNeed,
  masteryXpAt,
} from './mastery';
export { STEPS, migrate } from './migrate';
export type { MigrationStep } from './migrate';
export { dailyScore, dailyStreak, dailyWhims, depthCeiling, localDate } from './runs';
export { sanitizeSave } from './sanitize';
export { BROKEN_KEY, REPLACED_KEY, WRITE_GAP_MS } from './store';
export type { StorageLike, StoreEnv } from './store';
export { mergeMods, perkRank } from './upgrades';
export type { LevelInfo, MetaApi, RunInfo } from './contract';
export { SAVE_KEY, SAVE_VERSION } from './types';
export type * from './types';
