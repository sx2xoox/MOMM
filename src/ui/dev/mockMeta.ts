/**
 * 개발용 굴. MetaApi 를 기억 속에서만 흉내 낸다(저장하지 않는다).
 * 화면을 혼자 띄워 볼 때 쓴다: src/ui/meta.ts 한 줄을 이쪽으로 돌리면 된다. 게임은 실제 굴(@/meta)을 쓴다.
 * 주소에 ?save=veteran 을 붙이면 오래 논 저장으로 시작한다.
 */
import { signal } from '@preact/signals';
import type { LevelInfo, MetaApi } from '@/meta/contract';
import { SAVE_VERSION } from '@/meta/types';
import type { CharMastery, RunRewards, SaveData, SavedRun, Settings } from '@/meta/types';
import { Achievements, Bosses, Cards, Characters, Lores, MetaUpgrades, Skills, Weapons } from '@/sim/registry';
import type { RunConfig, RunResult, StatMod } from '@/sim/types';

export const DEFAULT_SETTINGS: Settings = {
  lang: 'ko',
  master: 0.8,
  music: 0.6,
  sfx: 0.8,
  shake: 0.8,
  reduceFlash: false,
  damageNumbers: true,
  autoAim: false,
  autoFire: false,
  boldBullets: false,
  uiScale: 1,
  showTimer: true,
  keys: {
    up: ['KeyW', 'ArrowUp'],
    down: ['KeyS', 'ArrowDown'],
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    fire: ['Mouse0', 'KeyJ'],
    dash: ['Space', 'Mouse2', 'ShiftLeft'],
    skill: ['KeyQ', 'KeyE'],
    interact: ['KeyF'],
    pause: ['Escape', 'KeyP'],
    detail: ['Tab'],
  },
  nickname: '밤손님',
  seenGuide: false,
};

function freshSave(): SaveData {
  return {
    v: SAVE_VERSION,
    createdAt: 0,
    updatedAt: 0,
    account: { xp: 0, level: 1 },
    feathers: 0,
    eggs: 0,
    upgrades: {},
    achievements: {},
    fresh: [],
    codex: { seen: {}, lore: {} },
    mastery: {},
    counters: {},
    story: {},
    daily: [],
    settings: structuredClone(DEFAULT_SETTINGS),
    last: { charId: '', weaponId: null, depth: 0, whims: [] },
    run: null,
  };
}

/** 단계 n 에서 다음 단계까지 필요한 양 */
const accountNeed = (level: number): number => 200 + level * 90;
const masteryNeed = (level: number): number => 80 + level * 40;

function levelFrom(xp: number, need: (l: number) => number, cap = Infinity): LevelInfo {
  let level = 1;
  let rest = xp;
  while (level < cap && rest >= need(level)) {
    rest -= need(level);
    level++;
  }
  return { level, into: rest, need: need(level) };
}

function xpForLevel(level: number, into = 0): number {
  let xp = into;
  for (let l = 1; l < level; l++) xp += accountNeed(l);
  return xp;
}

const dateKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** 오래 논 저장: 화면이 꽉 찼을 때를 보려고 */
function veteranSave(): SaveData {
  const s = freshSave();
  s.account = { xp: xpForLevel(23, 1310), level: 23 };
  s.feathers = 1280;
  s.eggs = 3;
  s.counters = {
    runs: 64,
    wins: 9,
    dawns: 55,
    kills: 18422,
    usurps: 311,
    crowCuts: 140,
    bossKills: 37,
    playSeconds: 61200,
    'max:depthWon': 3,
    'max:act': 5,
  };
  s.last = { charId: '', weaponId: null, depth: 2, whims: [] };
  return s;
}

export type MockPreset = 'new' | 'veteran';

export function createMockMeta(preset: MockPreset = 'new'): MetaApi & { patch(fn: (s: SaveData) => void): void } {
  const save = signal<SaveData>(preset === 'veteran' ? veteranSave() : freshSave());

  const patch = (fn: (s: SaveData) => void): void => {
    const next = structuredClone(save.value);
    fn(next);
    next.updatedAt++;
    save.value = next;
  };

  const counter = (k: string): number => save.value.counters[k] ?? 0;

  const api: MetaApi & { patch(fn: (s: SaveData) => void): void } = {
    save,
    persistent: false,
    patch,

    load() {},
    setSettings(p) {
      patch((s) => Object.assign(s.settings, p));
    },
    setLast(p) {
      patch((s) => Object.assign(s.last, p));
    },

    accountInfo: () => levelFrom(save.value.account.xp, accountNeed),
    accountMods(level = api.accountInfo().level): StatMod[] {
      return [
        { stat: 'damage', pct: Math.floor((level + 2) / 3) * 0.006 },
        { stat: 'maxHp', add: Math.floor((level + 1) / 3) * 2 },
        { stat: 'moveSpeed', pct: Math.min(0.12, Math.floor(level / 3) * 0.004) },
      ];
    },
    accountNextPerk() {
      const next = api.accountInfo().level + 1;
      if (next % 5 === 0) return '다시 뽑기가 한 번 는다.';
      return ['피해가 조금 는다.', '체력이 2 는다.', '걸음이 조금 빨라진다.'][next % 3]!;
    },

    upgradeRank: (id) => save.value.upgrades[id] ?? 0,
    upgradeCost(id) {
      const def = MetaUpgrades.find(id);
      if (!def) return null;
      const rank = api.upgradeRank(id);
      return rank >= def.maxRank ? null : def.cost(rank);
    },
    canBuyUpgrade(id) {
      const def = MetaUpgrades.find(id);
      const cost = api.upgradeCost(id);
      if (!def || cost == null) return false;
      if (def.requires && api.upgradeRank(def.requires.id) < def.requires.rank) return false;
      return (def.currency === 'eggs' ? save.value.eggs : save.value.feathers) >= cost;
    },
    buyUpgrade(id) {
      if (!api.canBuyUpgrade(id)) return false;
      const def = MetaUpgrades.get(id);
      const cost = api.upgradeCost(id)!;
      patch((s) => {
        if (def.currency === 'eggs') s.eggs -= cost;
        else s.feathers -= cost;
        s.upgrades[id] = (s.upgrades[id] ?? 0) + 1;
      });
      return true;
    },
    refundUpgrades() {
      patch((s) => {
        for (const [id, rank] of Object.entries(s.upgrades)) {
          const def = MetaUpgrades.find(id);
          if (!def) continue;
          let spent = 0;
          for (let r = 0; r < rank; r++) spent += def.cost(r);
          if (def.currency === 'eggs') s.eggs += spent;
          else s.feathers += spent;
        }
        s.upgrades = {};
      });
    },

    isUnlocked: (def) => !def.unlock || def.unlock in save.value.achievements,
    unlockedIds() {
      const out: string[] = [];
      for (const reg of [Weapons, Skills, Cards, Characters, Bosses]) {
        for (const d of reg.all()) if (api.isUnlocked(d)) out.push(d.id);
      }
      return out;
    },
    hasSeen: (id) => id in save.value.codex.seen,
    markSeen(ids) {
      patch((s) => {
        for (const id of ids) s.codex.seen[id] = true;
      });
    },
    clearFresh(id) {
      if (!save.value.fresh.length) return;
      patch((s) => {
        s.fresh = id ? s.fresh.filter((f) => f !== id) : [];
      });
    },
    achievementProgress(id) {
      const def = Achievements.find(id);
      if (!def) return { value: 0, goal: 1, done: false };
      const done = id in save.value.achievements;
      const value = Math.min(def.goal.gte, counter(def.goal.counter));
      return { value: done ? def.goal.gte : value, goal: def.goal.gte, done };
    },
    loreUnlocked(id) {
      const def = Lores.find(id);
      return !!def && (id in save.value.codex.lore || counter(def.when.counter) >= def.when.gte);
    },
    storySeen: (id) => id in save.value.story,
    markStory(id) {
      patch((s) => {
        s.story[id] = true;
      });
    },

    masteryInfo(charId) {
      const m: CharMastery | undefined = save.value.mastery[charId];
      return levelFrom(m?.xp ?? 0, masteryNeed, 20);
    },

    buildRunConfig(opts): RunConfig {
      const mods = [...api.accountMods()];
      const perks: string[] = [];
      for (const def of MetaUpgrades.all()) {
        const rank = api.upgradeRank(def.id);
        if (rank <= 0) continue;
        if (def.mods) mods.push(...def.mods(rank));
        if (def.perk) perks.push(rank > 1 ? `${def.perk}:${rank}` : def.perk);
      }
      return {
        seed: opts.seed ?? `mock-${save.value.updatedAt}`,
        mode: opts.mode,
        depth: opts.depth,
        whims: opts.whims,
        players: [
          { slot: 0, name: opts.name ?? save.value.settings.nickname, charId: opts.charId, weaponId: opts.weaponId ?? undefined, local: true },
        ],
        metaMods: [mods],
        perks: [perks],
        unlocked: api.unlockedIds(),
      };
    },
    applyRunResult(result: RunResult): RunRewards {
      const before = api.accountInfo().level;
      const mBefore = api.masteryInfo(result.build.charId).level;
      patch((s) => {
        s.feathers += result.feathers;
        s.eggs += result.eggs;
        s.account.xp += result.accountXp;
        for (const [k, v] of Object.entries(result.counters)) {
          s.counters[k] = k.startsWith('max:') ? Math.max(s.counters[k] ?? 0, v) : (s.counters[k] ?? 0) + v;
        }
        const m = (s.mastery[result.build.charId] ??= { xp: 0, level: 1, runs: 0, wins: 0, bestDepth: -1 });
        m.xp += result.act * 30 + (result.won ? 60 : 0);
        m.runs++;
        if (result.won) {
          m.wins++;
          m.bestDepth = Math.max(m.bestDepth, result.depth);
        }
        s.run = null;
      });
      const after = api.accountInfo().level;
      patch((s) => {
        s.account.level = after;
      });
      return {
        feathers: result.feathers,
        eggs: result.eggs,
        accountXp: result.accountXp,
        levelBefore: before,
        levelAfter: after,
        achievements: [],
        unlocks: [],
        lore: [],
        masteryBefore: mBefore,
        masteryAfter: api.masteryInfo(result.build.charId).level,
      };
    },
    depthUnlocked: (n) => n <= 0 || (n <= 20 && (save.value.counters['max:depthWon'] ?? -1) >= n - 1 && counter('wins') > 0),
    dailySeed: (date = new Date()) => `daily-${dateKey(date)}`,
    dailyDone: (date = new Date()) => save.value.daily.some((d) => d.date === dateKey(date) && d.done),

    saveRun(run: SavedRun | null) {
      patch((s) => {
        s.run = run;
      });
    },
    savedRun: () => save.value.run,

    exportCode: () => btoa(unescape(encodeURIComponent(JSON.stringify(save.value)))),
    importCode(code) {
      try {
        const data = JSON.parse(decodeURIComponent(escape(atob(code.trim())))) as SaveData;
        if (data.v !== SAVE_VERSION || !data.settings) return false;
        save.value = data;
        return true;
      } catch {
        return false;
      }
    },
    reset() {
      save.value = freshSave();
    },
    addPlayTime(seconds) {
      patch((s) => {
        s.counters.playSeconds = (s.counters.playSeconds ?? 0) + seconds;
      });
    },
  };
  return api;
}

const preset: MockPreset =
  typeof location !== 'undefined' && new URLSearchParams(location.search).get('save') === 'veteran' ? 'veteran' : 'new';

export const meta = createMockMeta(preset);
