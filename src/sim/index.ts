/**
 * 시뮬레이션의 바깥 문. 판 진행 층·게임 루프·함께하기는 여기서 가져다 쓴다.
 * (콘텐츠 파일은 './types' 와 './registry' 만 본다.)
 */
export { World } from './world';
export type { WorldHooks } from './world';
export type { PlayerInit } from './players';
export { MIN_CHARGE } from './players';
export {
  awakenSkill,
  awakenWeapon,
  BASE_SKILL_SLOTS,
  canAwaken,
  cardCount,
  cardStacks,
  findSkill,
  giveCard,
  giveSkill,
  MAX_LEVEL,
  maxStacksOf,
  recomputeSets,
  removeCard,
  removeSkill,
  restoreBuild,
  skillSlots,
  swapWeapon,
  upgradeSkill,
  upgradeWeapon,
} from './build';
export { Stats, STAT_IDS, ELEMENT_STAT } from './stats';
export { baseRunMods } from './mods';
export { worldHash } from './hash';
export { NetOutbox } from './net';
export type {
  NetBossState,
  NetEnemyDeath,
  NetEnemySpawn,
  NetEnemyState,
  NetFlockEvent,
  NetHit,
  NetPickup,
  NetPlayerState,
  NetShot,
  NetStatus,
  NetStrike,
  NetZone,
} from './net';
export { MIN_WINDUP } from './enemies';
export { MIN_ENEMY_ZONE_DELAY } from './zones';
export { PROMOTE_DELAY } from './flocks';
