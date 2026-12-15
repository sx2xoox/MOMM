import type { RunMods } from './types';

/** 아무 조정도 없는 판의 수치 (깊이 0, 변덕 없음). 난이도·변덕은 이 값을 고쳐 쓴다 */
export function baseRunMods(): RunMods {
  return {
    enemyHp: 1,
    enemyDamage: 1,
    enemySpeed: 1,
    spawnRate: 1,
    eliteChance: 0,
    bossHp: 1,
    xp: 1,
    coins: 1,
    healing: 1,
    extraAffixes: 0,
    crowSpeed: 1,
    playerMods: [],
    flags: {},
  };
}

/**
 * 싸움 엔진이 읽는 규칙 깃발 (RunMods.flags). 싸움터에는 CombatSpec.mods 로 들어와 world.mods.flags 에서 읽는다.
 * 판 진행 층이 읽는 깃발(지도·고르기·장터)은 src/sim/run/run.ts 의 RUN_FLAGS 에 함께 적혀 있다.
 */
export const COMBAT_FLAGS = [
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
] as const;

export type CombatFlag = (typeof COMBAT_FLAGS)[number];

/** 이 깃발이 켜져 있는가 */
export function hasFlag(mods: RunMods, flag: CombatFlag): boolean {
  return mods.flags[flag] === true;
}
