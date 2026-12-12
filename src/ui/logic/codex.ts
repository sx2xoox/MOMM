/**
 * 도감의 셈: 뒷이야기가 열리는 수, 이야기 토막의 이름표.
 */
import type { EnemyTier } from '@/sim/types';

/** 닭의 뒷이야기 줄이 열리는 잡은 수. 흔한 닭일수록 많이 잡아야 한다. */
export const LORE_KILLS: Readonly<Record<EnemyTier, readonly [number, number, number]>> = {
  fodder: [50, 300, 1500],
  grunt: [25, 150, 600],
  heavy: [10, 60, 250],
  elite: [3, 15, 50],
};

/** 우두머리의 뒷이야기 줄이 열리는 쓰러뜨린 횟수 */
export const LORE_BOSS: readonly [number, number, number] = [1, 3, 10];

export interface LoreLine {
  open: boolean;
  /** 닫혀 있다면 앞으로 더 필요한 수 */
  left: number;
}

/** lines 줄짜리 뒷이야기가 count 번 만난 지금 어디까지 열렸는가 */
export function loreProgress(lines: number, count: number, steps: readonly number[]): LoreLine[] {
  const out: LoreLine[] = [];
  for (let i = 0; i < lines; i++) {
    const need = steps[Math.min(i, steps.length - 1)]! * (i >= steps.length ? i - steps.length + 2 : 1);
    out.push({ open: count >= need, left: Math.max(0, need - count) });
  }
  return out;
}

export type TaleLabel =
  | { kind: 'intro' }
  | { kind: 'act'; act: number }
  | { kind: 'boss'; id: string }
  | { kind: 'dawn'; n: number }
  | { kind: 'win'; n: number }
  | { kind: 'char'; id: string }
  | { kind: 'other' };

/** StoryDef.when('intro', 'act:2', 'boss:<id>', 'dawn:3', 'win:1', 'char:<id>')을 풀어 읽는다 */
export function parseWhen(when: string): TaleLabel {
  if (when === 'intro') return { kind: 'intro' };
  const [head, ...rest] = when.split(':');
  const arg = rest.join(':');
  const n = Number(arg);
  if (head === 'act' && Number.isInteger(n) && n > 0) return { kind: 'act', act: n };
  if (head === 'dawn' && Number.isInteger(n) && n > 0) return { kind: 'dawn', n };
  if (head === 'win' && Number.isInteger(n) && n > 0) return { kind: 'win', n };
  if (head === 'boss' && arg) return { kind: 'boss', id: arg };
  if (head === 'char' && arg) return { kind: 'char', id: arg };
  return { kind: 'other' };
}

/** 1,280 꼴 */
export const comma = (n: number): string => Math.round(n).toLocaleString('en-US');

/**
 * 장부 · 도감에 놓는 차례: order 가 있는 것을 작은 순으로 먼저, 없는 것은 그 뒤에 id 순으로.
 * (StoryDef · LoreDef · AchievementDef.order. 같은 order 면 id 순)
 */
export function byOrder<T extends { id: string; order?: number }>(defs: readonly T[]): T[] {
  const rank = (d: T): number => (typeof d.order === 'number' && Number.isFinite(d.order) ? d.order : Infinity);
  return defs.slice().sort((a, b) => rank(a) - rank(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** 시간을 세는 카운터(초)인가: 화면은 시간 단위로 읽는다 */
export const isSecondsCounter = (counter: string): boolean => counter === 'playSeconds';
