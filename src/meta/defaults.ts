/**
 * 처음 상태. 새 저장과 기본 설정.
 */
import { SAVE_VERSION } from './types';
import type { GameAction, SaveData, Settings } from './types';

export const GAME_ACTIONS: readonly GameAction[] = [
  'up',
  'down',
  'left',
  'right',
  'fire',
  'dash',
  'skill',
  'interact',
  'pause',
  'detail',
];

export const DEFAULT_KEYS: Readonly<Record<GameAction, readonly string[]>> = {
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
};

export const DEFAULT_NICKNAME = '밤손님';
/** 처음 고르는 밤손님 (명단의 기본) */
export const DEFAULT_CHAR = 'jokjebi';

export const UI_SCALE_MIN = 0.85;
export const UI_SCALE_MAX = 1.3;
export const NICKNAME_MAX = 12;
export const DEPTH_MAX = 20;

export function defaultKeys(): Record<GameAction, string[]> {
  const keys = {} as Record<GameAction, string[]>;
  for (const action of GAME_ACTIONS) keys[action] = [...DEFAULT_KEYS[action]];
  return keys;
}

export function defaultSettings(): Settings {
  return {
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
    keys: defaultKeys(),
    nickname: DEFAULT_NICKNAME,
    seenGuide: false,
  };
}

export function freshSave(now: number): SaveData {
  return {
    v: SAVE_VERSION,
    createdAt: now,
    updatedAt: now,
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
    settings: defaultSettings(),
    last: { charId: DEFAULT_CHAR, weaponId: null, depth: 0, whims: [] },
    run: null,
    ledger: { feathers: 0, eggs: 0, play: 0 },
  };
}
