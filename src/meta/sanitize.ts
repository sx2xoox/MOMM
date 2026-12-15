/**
 * 저장을 믿지 않는다. 어디서 왔든(저장소, 내보낸 글, 옛 판) 여기를 거쳐야 SaveData 가 된다.
 * 틀린 칸은 버리고 기본값으로 메운다. 던지지 않는다.
 */
import { ACCOUNT_XP_MAX, accountLevelAt } from './account';
import {
  DEFAULT_CHAR,
  DEFAULT_NICKNAME,
  DEPTH_MAX,
  GAME_ACTIONS,
  NICKNAME_MAX,
  UI_SCALE_MAX,
  UI_SCALE_MIN,
  defaultSettings,
  freshSave,
} from './defaults';
import { freshMastery, masteryLevelAt } from './mastery';
import { SAVE_VERSION } from './types';
import type { CharMastery, Counters, DailyRecord, SaveData, SavedRun, Settings } from './types';

type Bag = Record<string, unknown>;

/** 오늘 밤 기록을 이만큼만 남긴다 (오래된 것부터 버린다) */
export const DAILY_KEEP = 180;
const FRESH_KEEP = 300;
const KEY_BINDS_MAX = 4;

const ID = /^[A-Za-z][A-Za-z0-9_.:-]{0,79}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KEY_CODE = /^[A-Za-z][A-Za-z0-9]{0,31}$/;

const isBag = (v: unknown): v is Bag => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);

/** 깃털·황금알·횟수가 이보다 클 일은 없다. 망가진 값을 막는 울타리 */
const COUNT_MAX = 1e12;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const count = (v: unknown, fallback = 0): number => (isNum(v) ? clamp(Math.round(v), 0, COUNT_MAX) : fallback);

/** 객체에 그 이름의 "자기" 숫자 칸이 있으면 그 값. (constructor 같은 이름에 속지 않는다) */
export function num(rec: Record<string, number>, key: string): number | undefined {
  if (!Object.prototype.hasOwnProperty.call(rec, key)) return undefined;
  const v = rec[key];
  return isNum(v) ? v : undefined;
}

function idList(v: unknown, limit: number): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const item of v) {
    if (isId(item) && !out.includes(item)) out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

function marks(v: unknown): Record<string, true> {
  const out: Record<string, true> = {};
  if (isBag(v)) for (const k of Object.keys(v)) if (isId(k) && v[k]) out[k] = true;
  return out;
}

function numbers(v: unknown, keep: (n: number) => boolean = () => true): Record<string, number> {
  const out: Record<string, number> = {};
  if (isBag(v)) {
    for (const k of Object.keys(v)) {
      const n = v[k];
      if (isId(k) && isNum(n) && keep(n)) out[k] = n;
    }
  }
  return out;
}

export function cleanNickname(v: unknown): string {
  if (typeof v !== 'string') return DEFAULT_NICKNAME;
  // 보이지 않는 글자와 줄바꿈은 뺀다. 길이는 글자(코드 포인트) 수로 잰다
  const text = v
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cut = [...text].slice(0, NICKNAME_MAX).join('').trim();
  return cut || DEFAULT_NICKNAME;
}

/** 중계 주소: 빈칸과 보이지 않는 글자를 빼고 200자까지. 꼴은 쓰는 쪽(함께하기)이 본다 */
export function cleanRelay(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v.replace(/[\s\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\ufeff]/g, '').slice(0, 200);
}

function keyList(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  const out: string[] = [];
  for (const code of v) {
    if (typeof code === 'string' && KEY_CODE.test(code) && !out.includes(code)) out.push(code);
    if (out.length >= KEY_BINDS_MAX) break;
  }
  return out;
}

/**
 * base 위에 patch 를 덮는다. 범위를 벗어난 값은 범위 안으로, 꼴이 틀린 값은 base 것을 그대로 둔다.
 * 키 배정은 동작별로 덮는다 (빈 배열 = 그 동작에서 키를 뗀다).
 */
export function mergeSettings(base: Settings, patch: unknown): Settings {
  const out: Settings = { ...base, keys: { ...base.keys } };
  for (const action of GAME_ACTIONS) out.keys[action] = [...(base.keys[action] ?? [])];
  if (!isBag(patch)) return out;

  if (patch.lang === 'ko' || patch.lang === 'en') out.lang = patch.lang;
  for (const k of ['master', 'music', 'sfx', 'shake'] as const) {
    const v = patch[k];
    if (isNum(v)) out[k] = clamp(v, 0, 1);
  }
  for (const k of [
    'reduceFlash',
    'damageNumbers',
    'autoAim',
    'autoFire',
    'boldBullets',
    'showTimer',
    'seenGuide',
  ] as const) {
    const v = patch[k];
    if (typeof v === 'boolean') out[k] = v;
  }
  if (isNum(patch.uiScale)) out.uiScale = Math.round(clamp(patch.uiScale, UI_SCALE_MIN, UI_SCALE_MAX) * 100) / 100;
  if (typeof patch.nickname === 'string') out.nickname = cleanNickname(patch.nickname);
  if (typeof patch.relay === 'string') {
    // 함께하기 중계 주소: 빈 값은 "이 페이지의 주소"로 되돌린다
    const relay = cleanRelay(patch.relay);
    if (relay) out.relay = relay;
    else delete out.relay;
  }
  if (isBag(patch.keys)) {
    for (const action of GAME_ACTIONS) {
      const list = keyList(patch.keys[action]);
      if (list) out.keys[action] = list;
    }
  }
  return out;
}

function cleanSettings(v: unknown): Settings {
  return mergeSettings(defaultSettings(), v);
}

function cleanMastery(v: unknown): Record<string, CharMastery> {
  const out: Record<string, CharMastery> = {};
  if (!isBag(v)) return out;
  for (const id of Object.keys(v)) {
    const m = v[id];
    if (!isId(id) || !isBag(m)) continue;
    const xp = count(m.xp);
    out[id] = {
      xp,
      level: masteryLevelAt(xp),
      runs: count(m.runs),
      wins: count(m.wins),
      bestDepth: isNum(m.bestDepth) ? clamp(Math.round(m.bestDepth), -1, DEPTH_MAX) : freshMastery().bestDepth,
    };
  }
  return out;
}

function cleanDaily(v: unknown): DailyRecord[] {
  if (!Array.isArray(v)) return [];
  const byDate = new Map<string, DailyRecord>();
  for (const r of v) {
    if (!isBag(r) || typeof r.date !== 'string' || !DATE.test(r.date)) continue;
    const prev = byDate.get(r.date);
    const best = count(r.best);
    byDate.set(r.date, {
      date: r.date,
      best: Math.max(best, prev?.best ?? 0),
      done: r.done === true || prev?.done === true,
    });
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-DAILY_KEEP);
}

function cleanRun(v: unknown): SavedRun | null {
  if (!isBag(v) || !isNum(v.v) || v.config == null || v.state == null) return null;
  return { v: v.v, config: v.config, state: v.state, savedAt: count(v.savedAt) };
}

/** 무엇이 들어오든 온전한 SaveData 를 돌려준다. 단계는 경험치에서 다시 센다 */
export function sanitizeSave(raw: unknown, now: number): SaveData {
  const base = freshSave(now);
  if (!isBag(raw)) return base;

  const account = isBag(raw.account) ? raw.account : {};
  const xp = Math.min(ACCOUNT_XP_MAX, count(account.xp));
  const codex = isBag(raw.codex) ? raw.codex : {};
  const last = isBag(raw.last) ? raw.last : {};
  const counters: Counters = numbers(raw.counters);

  return {
    v: SAVE_VERSION,
    createdAt: isNum(raw.createdAt) && raw.createdAt > 0 ? raw.createdAt : now,
    updatedAt: isNum(raw.updatedAt) && raw.updatedAt > 0 ? raw.updatedAt : now,
    account: { xp, level: accountLevelAt(xp) },
    feathers: count(raw.feathers),
    eggs: count(raw.eggs),
    upgrades: Object.fromEntries(
      Object.entries(numbers(raw.upgrades, (n) => n >= 1)).map(([id, rank]) => [id, Math.floor(rank)]),
    ),
    achievements: numbers(raw.achievements),
    fresh: idList(raw.fresh, FRESH_KEEP),
    codex: { seen: marks(codex.seen), lore: marks(codex.lore) },
    mastery: cleanMastery(raw.mastery),
    counters,
    story: marks(raw.story),
    daily: cleanDaily(raw.daily),
    settings: cleanSettings(raw.settings),
    last: {
      charId: isId(last.charId) ? last.charId : DEFAULT_CHAR,
      weaponId: isId(last.weaponId) ? last.weaponId : null,
      depth: isNum(last.depth) ? clamp(Math.round(last.depth), 0, DEPTH_MAX) : 0,
      whims: idList(last.whims, 64),
    },
    run: cleanRun(raw.run),
    // 장부가 없는 저장은 없는 채로 둔다 — 살림을 되돌릴 때 값표에서 다시 센다
    ledger: isBag(raw.ledger)
      ? {
          feathers: count(raw.ledger.feathers),
          eggs: count(raw.ledger.eggs),
          play: isNum(raw.ledger.play) ? Math.max(0, raw.ledger.play) : 0,
        }
      : undefined,
  };
}
