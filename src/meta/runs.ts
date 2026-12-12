/**
 * 한 판의 결과를 굴에 들인다. 여기 함수들은 넘겨받은 사본(d)만 고친다 — 저장하고 알리는 일은 index.ts 가 한다.
 */
import { Rng } from '@/core/rng';
import { Mutators } from '@/sim/registry';
import type { RunMode, RunResult } from '@/sim/types';
import { ACCOUNT_XP_MAX, accountLevelAt } from './account';
import type { RunInfo } from './contract';
import { DEPTH_MAX } from './defaults';
import { freshMastery, masteryGain, masteryLevelAt } from './mastery';
import { bump, grant, raise, settle } from './progress';
import { DAILY_KEEP, isId, num } from './sanitize';
import type { Counters, RunRewards, SaveData } from './types';

const MODES: readonly RunMode[] = ['story', 'endless', 'daily', 'custom'];
const DAILY_SEED = /^daily-(\d{4}-\d{2}-\d{2})$/;

/**
 * 한 판이 줄 수 있는 것의 울타리. 평소 값은 여기 한참 못 미친다(이긴 판의 깃털이 몇백, 밤눈 경험치가 몇천).
 * 엔진이 잘못된 값을 내도 저장이 망가지지 않게 막아 둔다.
 */
const RUN_FEATHERS_MAX = 1_000_000;
const RUN_EGGS_MAX = 1_000;
const RUN_ACCOUNT_XP_MAX = 50_000;

const whole = (v: unknown, max = Infinity): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0;
const two = (v: number): string => String(v).padStart(2, '0');

/** 'YYYY-MM-DD', 그 기기의 날짜로 */
export function localDate(date: Date): string {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export const dailySeedOf = (date: Date): string => `daily-${localDate(date)}`;

/**
 * 오늘 밤의 변덕: 날짜 씨앗으로 어려운 변덕(bounty > 0) 하나와 옆으로 비킨 변덕(bounty 0) 하나를 켠다.
 * 잠긴 변덕도 나온다(맛보기). 이겨도 열리지는 않는다 — 여는 것은 업적(MutatorDef.unlock)뿐이다.
 * 같은 씨앗이면 어느 기기에서나 같다(등록 차례가 아니라 id 순으로 고른다).
 */
export function dailyWhims(seed: string): string[] {
  const whims = Mutators.all()
    .filter((m) => m.kind === 'whim')
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const hard = whims.filter((m) => (m.bounty ?? 0) > 0);
  const side = whims.filter((m) => (m.bounty ?? 0) === 0);
  const rng = new Rng(`${seed}/whims`);
  const out: string[] = [];
  if (hard.length > 0) out.push(rng.pick(hard).id);
  if (side.length > 0) out.push(rng.pick(side).id);
  return out;
}

const DAY_MS = 86_400_000;

/** 'YYYY-MM-DD' 의 하루 전 (달력 날짜로만 센다: 기기의 시간대와 상관없다) */
function dayBefore(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y!, m! - 1, d!) - DAY_MS);
  return `${t.getUTCFullYear()}-${two(t.getUTCMonth() + 1)}-${two(t.getUTCDate())}`;
}

/** date 까지 하루도 빠짐없이 오늘 밤 판을 한 날의 수 (기록이 있는 날을 거꾸로 센다. 이기지 않아도 센다) */
export function dailyStreak(records: ReadonlyArray<{ date: string }>, date: string): number {
  const days = new Set(records.map((r) => r.date));
  let n = 0;
  for (let at = date; days.has(at) && n <= DAILY_KEEP; at = dayBefore(at)) n++;
  return n;
}

/** 오늘 밤 기록에 남는 값: 그 판에서 잡은 닭의 수 */
export function dailyScore(result: RunResult): number {
  return whole(result.kills);
}

/** 설정처럼 생긴 것에서 방식·깊이·씨앗을 읽는다. 아니면 null */
export function runInfoFrom(config: unknown): RunInfo | null {
  if (typeof config !== 'object' || config === null) return null;
  const c = config as { mode?: unknown; depth?: unknown; seed?: unknown };
  if (!MODES.includes(c.mode as RunMode) || typeof c.depth !== 'number' || !Number.isFinite(c.depth)) return null;
  const info: RunInfo = { mode: c.mode as RunMode, depth: clampDepth(c.depth) };
  if (typeof c.seed === 'string') info.seed = c.seed;
  return info;
}

export const clampDepth = (v: number): number =>
  Number.isFinite(v) ? Math.max(0, Math.min(DEPTH_MAX, Math.round(v))) : 0;

/** 고를 수 있는 가장 높은 깊이. 깊이 n 은 n - 1 을 이겨야 열린다 */
export function depthCeiling(counters: Counters): number {
  const won = num(counters, 'max:depthWon');
  return won === undefined ? 0 : Math.max(0, Math.min(DEPTH_MAX, Math.floor(won) + 1));
}

/**
 * 카운터 증가분을 합친다. max: 로 시작하면 더 큰 값만 남기고, 나머지는 더한다.
 * (max: 는 0 이어도 적는다 — "깊이 0 을 이겼다"와 "아직 못 이겼다"가 달라야 한다)
 */
export function mergeCounters(into: Counters, delta: Record<string, number>): void {
  for (const key of Object.keys(delta)) {
    const v = delta[key];
    if (!isId(key) || typeof v !== 'number' || !Number.isFinite(v)) continue;
    if (key.startsWith('max:')) raise(into, key, v);
    else bump(into, key, v);
  }
}

/** 판 결과의 다른 칸에서 알 수 있는 카운터. 결과의 counters 에 같은 이름이 없을 때만 쓴다 */
function impliedCounters(result: RunResult, info: RunInfo, charId: string): Record<string, number> {
  const out: Record<string, number> = { runs: 1, kills: whole(result.kills) };
  out[result.won ? 'wins' : 'dawns'] = 1;
  out[`char:${charId}`] = 1;
  out['max:act'] = whole(result.act);
  out['max:level'] = whole(result.level);
  const bosses = Array.isArray(result.bossKills) ? result.bossKills.filter(isId) : [];
  if (bosses.length > 0) out.bossKills = bosses.length;
  for (const id of bosses) out[`boss:${id}`] = (out[`boss:${id}`] ?? 0) + 1;
  if (result.won) {
    out[`win:${charId}`] = 1;
    out['max:depthWon'] = info.depth;
    const weapon = result.build?.weapon?.defId;
    if (isId(weapon)) out[`weapon:${weapon}`] = 1;
    if (info.mode === 'daily') out.daily = 1;
  }
  return out;
}

/** 이 이름들 뒤에 붙은 id 는 "만났다"는 뜻이다 */
const SEEN_KEYS = ['kill:', 'boss:', 'char:', 'win:', 'set:', 'weapon:'] as const;

/** 판 결과에 나온 것들 — 도감에 올린다 */
export function seenIn(result: RunResult, delta: Record<string, number>): string[] {
  const ids = new Set<string>();
  const add = (id: unknown): void => {
    if (isId(id)) ids.add(id);
  };
  for (const key of Object.keys(delta)) {
    if (!(delta[key]! > 0)) continue;
    for (const head of SEEN_KEYS) if (key.startsWith(head)) add(key.slice(head.length));
  }
  for (const id of result.bossKills ?? []) add(id);
  add(result.killedBy);
  const build = result.build;
  if (build) {
    add(build.charId);
    add(build.weapon?.defId);
    for (const s of build.skills ?? []) add(s?.defId);
    for (const c of build.cards ?? []) add(c?.defId);
    for (const id of build.sets ?? []) add(id);
  }
  return [...ids];
}

/**
 * 길목 하나도 끝내지 않고 접은 판(RunResult.idle)이 세지 않는 카운터: "한 판을 했다"는 기록들.
 * 시작하자마자 접기를 되풀이해 판 수 · 새벽 업적을 채우지 못하게 한다. 그 싸움에서 실제로 한 일(잡은 닭, 맞춘 족보)은 남는다
 */
const IDLE_DROPS = new Set(['runs', 'wins', 'dawns', 'daily', 'max:act', 'max:level', 'max:depthWon']);
const isIdleDrop = (key: string): boolean => IDLE_DROPS.has(key) || key.startsWith('char:') || key.startsWith('win:') || key.startsWith('lostTo:');

/**
 * 판 결과를 사본 d 에 반영하고 결과 화면에 보여 줄 것을 돌려준다.
 * info 는 그 판의 방식·깊이. at 은 지금 시각(ms).
 */
export function applyResult(d: SaveData, result: RunResult, info: RunInfo, at: number): RunRewards {
  const idle = result.idle === true;
  const reported = result.counters ?? {};
  const charId = isId(result.build?.charId) ? result.build.charId : d.last.charId;
  const ceilingBefore = depthCeiling(d.counters);

  // 통계. 판이 알려 준 값이 먼저고, 빠진 이름만 결과의 다른 칸에서 채운다
  const delta: Record<string, number> = { ...impliedCounters(result, info, charId) };
  for (const key of Object.keys(reported)) delta[key] = reported[key]!;
  // 이긴 판만 깊이를 연다
  if (!result.won) delete delta['max:depthWon'];
  // 아무 길목도 끝내지 않고 접은 판: 판 수에 들지 않는다
  if (idle) for (const key of Object.keys(delta)) if (isIdleDrop(key)) delete delta[key];
  // 진 판: 누구에게 졌는가 (lostTo:<id>)
  if (!result.won && !idle && isId(result.killedBy)) delta[`lostTo:${result.killedBy}`] = (delta[`lostTo:${result.killedBy}`] ?? 0) + 1;
  // 놀이 시간은 addPlayTime 이 이미 센 만큼을 빼고 더한다
  const played = typeof delta.playSeconds === 'number' ? delta.playSeconds : result.time;
  delete delta.playSeconds;

  const firstKills: string[] = [];
  for (const key of Object.keys(delta)) {
    if (!key.startsWith('boss:') || !(delta[key]! > 0)) continue;
    const id = key.slice(5);
    if (isId(id) && !((num(d.counters, key) ?? 0) > 0)) firstKills.push(id);
  }

  mergeCounters(d.counters, delta);
  const ledger = d.ledger ?? { feathers: 0, eggs: 0, play: 0 };
  const unseen = Number.isFinite(played) ? Math.max(0, played - ledger.play) : 0;
  bump(d.counters, 'playSeconds', Math.round(unseen * 100) / 100);
  d.ledger = { ...ledger, play: 0 };

  // 깃털·황금알. 우두머리를 처음 잡으면 황금알이 하나 더 나온다
  const feathers = whole(result.feathers, RUN_FEATHERS_MAX);
  const eggs = whole(result.eggs, RUN_EGGS_MAX) + firstKills.length;
  grant(d, feathers, eggs);

  // 밤눈
  const levelBefore = d.account.level;
  const accountXp = whole(result.accountXp, RUN_ACCOUNT_XP_MAX);
  d.account.xp = Math.min(ACCOUNT_XP_MAX, d.account.xp + accountXp);
  d.account.level = accountLevelAt(d.account.xp);

  // 숙련 (아무 길목도 끝내지 않고 접은 판은 숙련의 판 수에도 들지 않는다)
  const before = d.mastery[charId] ?? freshMastery();
  if (!idle) {
    const xp = before.xp + masteryGain(result, info.depth);
    d.mastery[charId] = {
      xp,
      level: masteryLevelAt(xp),
      runs: before.runs + 1,
      wins: before.wins + (result.won ? 1 : 0),
      bestDepth: result.won ? Math.max(before.bestDepth, info.depth) : before.bestDepth,
    };
  }
  // max:roster · max:setKinds 는 아래 settle(stampOwn)이 적는다 (예전 저장을 불러올 때도 같은 셈)

  // 도감
  for (const id of seenIn(result, delta)) d.codex.seen[id] = true;

  // 오늘 밤 (아무 길목도 끝내지 않고 접은 판은 그날 한 것으로 치지 않는다: 연속 기록을 거저 잇지 못하게)
  if (info.mode === 'daily' && !idle) {
    const date = DAILY_SEED.exec(info.seed ?? '')?.[1] ?? localDate(new Date(at));
    const prev = d.daily.find((r) => r.date === date);
    const record = {
      date,
      best: Math.max(prev?.best ?? 0, dailyScore(result)),
      done: result.won || prev?.done === true,
    };
    d.daily = [...d.daily.filter((r) => r.date !== date), record]
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .slice(-DAILY_KEEP);
    raise(d.counters, 'max:dailyStreak', dailyStreak(d.daily, date));
  }

  d.run = null;

  const gains = settle(d, at);
  const rewards: RunRewards = {
    feathers: feathers + gains.feathers,
    eggs: eggs + gains.eggs,
    accountXp,
    levelBefore,
    levelAfter: d.account.level,
    achievements: gains.achievements,
    unlocks: gains.unlocks,
    lore: gains.lore,
    masteryBefore: before.level,
    masteryAfter: (d.mastery[charId] ?? before).level,
    firstKills,
  };
  const ceiling = depthCeiling(d.counters);
  if (ceiling > ceilingBefore) rewards.depthOpened = ceiling;
  return rewards;
}
