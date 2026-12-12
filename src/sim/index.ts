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
  swapSkill,
  swapWeapon,
  upgradeSkill,
  upgradeWeapon,
} from './build';
export { Stats, STAT_IDS, ELEMENT_STAT } from './stats';
export { baseRunMods } from './mods';
export { worldHash } from './hash';
export { NetOutbox } from './net';
export type {
  NetAllySpawn,
  NetAllyState,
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
export { MIN_WINDUP, SCRIPT_CAP } from './enemies';
/** 기절 틈의 길이(초): 화면이 e.lockImmune / LOCK_IMMUNE 로 남은 몫을 그린다. 부축·되살아나기의 체력 몫 */
export { LOCK_IMMUNE, REVIVE_SHARE } from './damage';
export { ENTER_MAX, PATTERN_MAX } from './boss';
export { PROP_BURST_WARN } from './projectiles';
export { MIN_ENEMY_ZONE_DELAY } from './zones';
export { PROMOTE_DELAY } from './flocks';
