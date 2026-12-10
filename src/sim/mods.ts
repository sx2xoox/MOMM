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
