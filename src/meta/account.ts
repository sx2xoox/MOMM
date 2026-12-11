/**
 * 밤눈 — 놀수록 쌓이는 계정 단계.
 *
 * 단계는 끝이 없다. 처음에는 빨리 오르고, 66단계부터는 여섯 시간에 한 단계씩 오른다.
 * 단계마다 기본 능력이 아주 조금 붙는다. 표를 적어 두지 않고 규칙으로 만들어 낸다 —
 * 줄기(STEADY)나 덤(BONUS_*)에 한 줄을 더하면 그 뒤 단계 전부가 따라 바뀐다.
 */
import type { LText, StatId, StatMod } from '@/sim/types';
import type { LevelInfo } from './contract';

/**
 * 곡선을 맞출 때 쓴 가정: 한 시간 놀면 밤눈 경험치가 이만큼 쌓인다.
 * (판 결과의 accountXp 는 4초에 1 꼴이다. 경을 넘기거나 이기면 조금 더 붙는다)
 */
export const ACCOUNT_XP_PER_HOUR = 900;

/** 한 단계에 드는 양의 끝. 여기부터는 6시간에 한 단계 */
export const ACCOUNT_NEED_CAP = 5400;

/** 저장이 믿는 경험치의 끝 (18만 단계 남짓, 백만 시간). 망가진 값이 계산을 붙들지 못하게 하는 울타리일 뿐이다 */
export const ACCOUNT_XP_MAX = 1e9;

/**
 * level → level + 1 에 드는 양.
 * 가정대로 놀면: 1시간 6단계 · 20시간 30단계 · 100시간 57단계 · 400시간 108단계 · 그 뒤 6시간에 한 단계.
 */
export function accountNeed(level: number): number {
  const l = Math.max(1, Math.floor(level));
  return Math.min(ACCOUNT_NEED_CAP, l * l + 15 * l + 100);
}

/** STARTS[n] = n + 1 단계에 막 올랐을 때의 누적량. 필요량이 끝에 닿는 단계까지만 적어 둔다 */
const STARTS: number[] = [0];
while (accountNeed(STARTS.length) < ACCOUNT_NEED_CAP) {
  STARTS.push(STARTS[STARTS.length - 1]! + accountNeed(STARTS.length));
}
/** 필요량이 끝에 닿는 첫 단계 */
const FLAT_FROM = STARTS.length;

/** 그 단계에 막 올랐을 때의 누적 경험치 */
export function accountXpAt(level: number): number {
  const l = Math.max(1, Math.floor(level));
  if (l <= FLAT_FROM) return STARTS[l - 1]!;
  return STARTS[FLAT_FROM - 1]! + (l - FLAT_FROM) * ACCOUNT_NEED_CAP;
}

const fenced = (xp: number): number => (Number.isFinite(xp) ? Math.min(ACCOUNT_XP_MAX, Math.max(0, xp)) : 0);

export function accountLevelAt(xp: number): number {
  const x = fenced(xp);
  const flatStart = STARTS[FLAT_FROM - 1]!;
  if (x >= flatStart) return FLAT_FROM + Math.floor((x - flatStart) / ACCOUNT_NEED_CAP);
  let lo = 0;
  let hi = FLAT_FROM - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (STARTS[mid]! <= x) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

export function accountLevelInfo(xp: number): LevelInfo {
  const x = fenced(xp);
  const level = accountLevelAt(x);
  return { level, into: x - accountXpAt(level), need: accountNeed(level) };
}

// ── 단계가 주는 것 ───────────────────────────────────────────────────────────

interface Track {
  stat: StatId;
  how: 'add' | 'pct';
  /** 한 번에 오르는 양 */
  step: number;
  /** 몇 번까지 오르는가 */
  max: number;
  /** 오른 양을 받아 한 줄로 */
  say(amount: number): LText;
}

const n = (v: number): string => String(Math.round(v * 10) / 10);
const p = (v: number): string => `${n(v * 100)}%`;

/** 줄기: 단계가 오를 때마다 차례로 하나씩. 다 찬 것은 건너뛴다 */
const STEADY: readonly Track[] = [
  {
    stat: 'damage',
    how: 'pct',
    step: 0.006,
    max: Infinity,
    say: (a) => ({ ko: `피해가 ${p(a)} 는다.`, en: `Damage +${p(a)}.` }),
  },
  {
    stat: 'maxHp',
    how: 'add',
    step: 2,
    max: Infinity,
    say: (a) => ({ ko: `체력이 ${n(a)} 는다.`, en: `Health +${n(a)}.` }),
  },
  {
    stat: 'moveSpeed',
    how: 'pct',
    step: 0.004,
    max: 30, // +12%
    say: (a) => ({ ko: `걸음이 ${p(a)} 빨라진다.`, en: `Move speed +${p(a)}.` }),
  },
  {
    stat: 'xpGain',
    how: 'pct',
    step: 0.005,
    max: 60, // +30%
    say: (a) => ({ ko: `낟알을 ${p(a)} 더 얻는다.`, en: `Grain +${p(a)}.` }),
  },
];

/** 덤: 다섯 단계마다 하나. 이 순서로 돈다 */
const BONUS_CYCLE: readonly Track[] = [
  {
    stat: 'pickupRadius',
    how: 'add',
    step: 5,
    max: 8, // +40
    say: (a) => ({ ko: `줍는 범위가 ${n(a)} 넓어진다.`, en: `Pickup range +${n(a)}.` }),
  },
  {
    stat: 'rerolls',
    how: 'add',
    step: 1,
    max: 3,
    say: (a) => ({ ko: `다시 뽑기가 ${n(a)}번 는다.`, en: `Rerolls +${n(a)}.` }),
  },
  {
    stat: 'coinGain',
    how: 'pct',
    step: 0.03,
    max: 10, // +30%
    say: (a) => ({ ko: `엽전을 ${p(a)} 더 얻는다.`, en: `Coins +${p(a)}.` }),
  },
  {
    stat: 'banishes',
    how: 'add',
    step: 1,
    max: 3,
    say: (a) => ({ ko: `치우기가 ${n(a)}번 는다.`, en: `Banishes +${n(a)}.` }),
  },
];

/** 돌던 덤이 다 차면 그 자리를 이 순서로 메운다. 마지막 줄은 끝이 없다 */
const BONUS_RESERVE: readonly Track[] = [
  {
    stat: 'critChance',
    how: 'add',
    step: 0.005,
    max: 10, // +5%
    say: (a) => ({ ko: `치명타 확률이 ${p(a)} 는다.`, en: `Crit chance +${p(a)}.` }),
  },
  {
    stat: 'skillHaste',
    how: 'add',
    step: 0.01,
    max: 10, // +10%
    say: (a) => ({ ko: `재주 재사용이 ${p(a)} 빨라진다.`, en: `Skill haste +${p(a)}.` }),
  },
  {
    stat: 'maxHp',
    how: 'add',
    step: 4,
    max: Infinity,
    say: (a) => ({ ko: `체력이 ${n(a)} 는다.`, en: `Health +${n(a)}.` }),
  },
];

/** 덤이 붙는 간격 */
export const ACCOUNT_BONUS_EVERY = 5;

const TRACKS: readonly Track[] = [...STEADY, ...BONUS_CYCLE, ...BONUS_RESERVE];
const CYCLE_AT = STEADY.length;
const RESERVE_AT = CYCLE_AT + BONUS_CYCLE.length;

interface Walk {
  /** TRACKS 와 같은 순서. 지금까지 오른 횟수 */
  counts: number[];
  /** 마지막 단계에서 오른 것들 (TRACKS 의 번호) */
  last: number[];
}

const walks = new Map<number, Walk>();
/** ACCOUNT_XP_MAX 로 닿을 수 있는 단계보다 조금 위 */
const LEVEL_FENCE = 200_000;

/** 2단계부터 level 까지 걸으며 무엇이 몇 번 올랐는지 센다 */
function walk(level: number): Walk {
  const target = Math.min(LEVEL_FENCE, Math.max(1, Math.floor(Number.isFinite(level) ? level : 1)));
  const hit = walks.get(target);
  if (hit) return hit;

  const counts = TRACKS.map(() => 0);
  let last: number[] = [];
  let turn = 0;
  for (let l = 2; l <= target; l++) {
    last = [];
    for (let tries = 0; tries < STEADY.length; tries++) {
      const i = turn++ % STEADY.length;
      if (counts[i]! < TRACKS[i]!.max) {
        counts[i]!++;
        last.push(i);
        break;
      }
    }
    if (l % ACCOUNT_BONUS_EVERY === 0) {
      let i = CYCLE_AT + ((l / ACCOUNT_BONUS_EVERY - 1) % BONUS_CYCLE.length);
      if (counts[i]! >= TRACKS[i]!.max) {
        i = RESERVE_AT;
        while (i < TRACKS.length - 1 && counts[i]! >= TRACKS[i]!.max) i++;
      }
      counts[i]!++;
      last.push(i);
    }
  }
  const out = { counts, last };
  if (walks.size > 64) walks.clear();
  walks.set(target, out);
  return out;
}

const round = (v: number): number => Math.round(v * 1e6) / 1e6;

function toMods(picks: Array<{ track: Track; times: number }>): StatMod[] {
  const byStat = new Map<StatId, StatMod>();
  for (const { track, times } of picks) {
    if (times <= 0) continue;
    let mod = byStat.get(track.stat);
    if (!mod) byStat.set(track.stat, (mod = { stat: track.stat }));
    mod[track.how] = round((mod[track.how] ?? 0) + track.step * times);
  }
  return [...byStat.values()];
}

/** 그 단계까지 쌓인 보정치 전부. 1단계는 아무것도 없다 */
export function accountModsAt(level: number): StatMod[] {
  const { counts } = walk(level);
  return toMods(TRACKS.map((track, i) => ({ track, times: counts[i]! })));
}

export interface AccountGain {
  /** 이 단계에 오르며 붙는 보정치 */
  mods: StatMod[];
  /** 같은 내용을 한 줄씩 */
  lines: LText[];
}

/** 그 단계에 오르는 순간 붙는 것. 다섯 단계마다 덤이 하나 더 있다 */
export function accountGainAt(level: number): AccountGain {
  const { last } = walk(level);
  // 같은 스탯이 두 번 오르면(줄기의 체력 + 덤의 체력) 한 줄로 합친다
  const merged = new Map<StatId, { track: Track; amount: number }>();
  for (const i of last) {
    const track = TRACKS[i]!;
    const prev = merged.get(track.stat);
    if (prev) prev.amount = round(prev.amount + track.step);
    else merged.set(track.stat, { track, amount: track.step });
  }
  return {
    mods: toMods(last.map((i) => ({ track: TRACKS[i]!, times: 1 }))),
    lines: [...merged.values()].map(({ track, amount }) => track.say(amount)),
  };
}

/**
 * 그 단계까지 밤눈이 준 것 전부를 한 줄씩 (같은 스탯은 합친다). 많이 오른 것부터. 1단계는 빈 목록.
 * 굴의 밤눈 풍선(더 보기)이 "지금까지 는 것"으로 보인다.
 */
export function accountTotalsAt(level: number): LText[] {
  const { counts } = walk(level);
  const merged = new Map<StatId, { track: Track; amount: number; times: number }>();
  TRACKS.forEach((track, i) => {
    const times = counts[i]!;
    if (times <= 0) return;
    const prev = merged.get(track.stat);
    if (prev) {
      prev.amount = round(prev.amount + track.step * times);
      prev.times += times;
    } else merged.set(track.stat, { track, amount: round(track.step * times), times });
  });
  return [...merged.values()].sort((a, b) => b.times - a.times).map(({ track, amount }) => track.say(amount));
}
