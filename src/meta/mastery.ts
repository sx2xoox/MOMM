/**
 * 숙련 — 밤손님마다 따로 쌓인다.
 * 능력은 주지 않는다. 밤손님은 그대로이고, 들고 나갈 수 있는 연장만 늘어난다.
 */
import type { CharMastery } from './types';
import type { LevelInfo } from './contract';

export const MASTERY_MAX = 20;

/** 이 단계마다 다른 시작 연장이 하나씩 풀린다 (3, 6, 9 …) */
export const ALT_WEAPON_EVERY = 3;

/** level → level + 1 에 드는 양. 3단계까지 240, 20단계까지 8,740 */
export function masteryNeed(level: number): number {
  return 60 + 40 * Math.max(1, Math.floor(level));
}

const STARTS: number[] = [0];
for (let l = 1; l < MASTERY_MAX; l++) STARTS.push(STARTS[l - 1]! + masteryNeed(l));

export function masteryXpAt(level: number): number {
  const l = Math.min(MASTERY_MAX, Math.max(1, Math.floor(level)));
  return STARTS[l - 1]!;
}

export function masteryLevelAt(xp: number): number {
  const x = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  let level = 1;
  while (level < MASTERY_MAX && STARTS[level]! <= x) level++;
  return level;
}

/** 끝 단계에서는 into = need 로 돌려준다 (막대가 꽉 찬 채로 보인다) */
export function masteryLevelInfo(xp: number): LevelInfo {
  const x = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  const level = masteryLevelAt(x);
  if (level >= MASTERY_MAX) {
    const need = masteryNeed(MASTERY_MAX - 1);
    return { level, into: need, need };
  }
  return { level, into: x - masteryXpAt(level), need: masteryNeed(level) };
}

/**
 * 한 판이 주는 숙련. 실제로 나아간 만큼(넘긴 경 + 지금 경에서 끝낸 길목의 몫)에 30, 이기면 60 더, 깊이 하나에 10%씩 더.
 * 깊이 0 에서 이경에 막 들어서 쓰러지면 30, 이경 한가운데면 45 남짓, 오경까지 이기면 210.
 * 시작하자마자 접은 판은 0 이다(나아간 것이 없다). reach 가 없는 예전 결과는 act - 1 경을 넘긴 것으로 본다.
 */
export function masteryGain(run: { act: number; won: boolean; reach?: number; idle?: boolean }, depth: number): number {
  if (run.idle === true) return 0;
  const act = Number.isFinite(run.act) ? Math.max(0, run.act) : 0;
  const reach = typeof run.reach === 'number' && Number.isFinite(run.reach) ? Math.max(0, run.reach) : Math.max(0, act - (run.won ? 0 : 1));
  const d = Number.isFinite(depth) ? Math.max(0, depth) : 0;
  return Math.round((reach * 30 + (run.won ? 60 : 0)) * (1 + d * 0.1));
}

/** 그 숙련 단계에서 풀려 있는 다른 시작 연장의 수 (3 · 6 · 9 에 하나씩. CharacterDef.altWeapons 는 셋까지다) */
export function altWeaponSlots(level: number): number {
  return Math.floor(Math.max(0, level) / ALT_WEAPON_EVERY);
}

/** 칭호가 붙는 숙련 단계 (CharacterDef.titles 의 차례와 같다) */
export const TITLE_LEVELS: readonly [number, number, number] = [12, 15, 20];

/** 그 숙련 단계에서 보이는 칭호의 번호 (titles[i]). 아직 없으면 -1 */
export function titleIndex(level: number): number {
  let at = -1;
  TITLE_LEVELS.forEach((need, i) => {
    if (level >= need) at = i;
  });
  return at;
}

export const freshMastery = (): CharMastery => ({ xp: 0, level: 1, runs: 0, wins: 0, bestDepth: -1 });
