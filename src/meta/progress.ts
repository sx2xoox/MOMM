/**
 * 업적·이야기 조각·해금.
 * 조건은 전부 "통계 카운터가 값 이상"이다. 카운터가 바뀔 때마다 settle 을 한 번 돌린다.
 */
import { Achievements, Bosses, Cards, Characters, Lores, Mutators, Skills, Weapons } from '@/sim/registry';
import type { Registry } from '@/sim/registry';
import { num } from './sanitize';
import type { Counters, SaveData } from './types';
import { ranksHeld } from './upgrades';

/** 해금 조건(unlock)을 달 수 있는 콘텐츠의 등록소 */
export const UNLOCKABLE: ReadonlyArray<Registry<{ id: string; unlock?: string }>> = [
  Characters,
  Weapons,
  Skills,
  Cards,
  Bosses,
  // 변덕(whim)은 MutatorDef.unlock 의 업적으로 열린다. 깊이(depth)는 unlock 을 달지 않는다(max:depthWon 으로 연다)
  Mutators,
];

export interface Gains {
  /** 새로 달성한 업적 */
  achievements: string[];
  /** 그 업적으로 풀린 콘텐츠 */
  unlocks: string[];
  /** 새로 열린 이야기 조각 */
  lore: string[];
  /** 업적 보상으로 들어온 것 */
  feathers: number;
  eggs: number;
  /** 저장이 바뀌었는가 */
  changed: boolean;
}

export const owns = (rec: object, key: string): boolean => Object.prototype.hasOwnProperty.call(rec, key);

/**
 * 카운터가 조건을 채웠는가.
 * 아직 적힌 적 없는 카운터는, 더하는 값이면 0 으로 보고 max: 값이면 채우지 못한 것으로 본다
 * ("깊이 0 을 이겼다"와 "아직 못 이겼다"가 달라야 한다).
 */
export function met(counters: Counters, cond: { counter: string; gte: number }): boolean {
  const v = num(counters, cond.counter);
  if (v === undefined) return !cond.counter.startsWith('max:') && cond.gte <= 0;
  return v >= cond.gte;
}

/** 더 큰 값만 남긴다. 바뀌었으면 true */
export function raise(counters: Counters, key: string, value: number): boolean {
  const prev = num(counters, key);
  if (prev !== undefined && prev >= value) return false;
  counters[key] = value;
  return true;
}

export function bump(counters: Counters, key: string, by: number): void {
  if (by > 0) counters[key] = (num(counters, key) ?? 0) + by;
}

/** 깃털·황금알을 넣는다. 번 것의 합도 함께 적는다 */
export function grant(d: SaveData, feathers: number, eggs: number): void {
  d.feathers += feathers;
  d.eggs += eggs;
  bump(d.counters, 'earned:feathers', feathers);
  bump(d.counters, 'earned:eggs', eggs);
}

export function pushFresh(d: SaveData, id: string): void {
  if (!d.fresh.includes(id)) d.fresh.push(id);
}

/** 그 업적이 푸는 콘텐츠 id */
export function unlockedBy(achievementId: string): string[] {
  const ids: string[] = [];
  for (const registry of UNLOCKABLE) {
    for (const def of registry.all()) if (def.unlock === achievementId && !ids.includes(def.id)) ids.push(def.id);
  }
  return ids;
}

/** 굴만 아는 값을 카운터에 적는다 (밤눈, 숙련, 살림, 도감) */
function stampOwn(d: SaveData): boolean {
  let changed = raise(d.counters, 'max:account', d.account.level);
  let top = 0;
  for (const id of Object.keys(d.mastery)) {
    const level = d.mastery[id]!.level;
    if (raise(d.counters, `max:mastery:${id}`, level)) changed = true;
    top = Math.max(top, level);
  }
  if (top > 0 && raise(d.counters, 'max:mastery', top)) changed = true;
  const held = ranksHeld(d.upgrades);
  if (held > 0 && raise(d.counters, 'max:upgrades', held)) changed = true;
  const seen = Object.keys(d.codex.seen).length;
  if (seen > 0 && raise(d.counters, 'max:seen', seen)) changed = true;
  // 한 번이라도 이겨 본 밤손님의 수, 한 번이라도 맞춘 족보의 가짓수 (판 결과 뒤에도, 예전 저장을 불러올 때도)
  const roster = Object.keys(d.mastery).filter((id) => (d.mastery[id]?.wins ?? 0) >= 1).length;
  if (roster > 0 && raise(d.counters, 'max:roster', roster)) changed = true;
  const setKinds = Object.keys(d.counters).filter((k) => k.startsWith('set:') && (num(d.counters, k) ?? 0) >= 1).length;
  if (setKinds > 0 && raise(d.counters, 'max:setKinds', setKinds)) changed = true;
  return changed;
}

/**
 * 채워진 조건을 거둔다. d 는 고쳐 써도 되는 사본이어야 한다.
 * 업적 보상이 다른 업적의 조건(번 깃털 등)을 채울 수 있어 더 거둘 것이 없을 때까지 돈다.
 */
export function settle(d: SaveData, at: number): Gains {
  const gains: Gains = { achievements: [], unlocks: [], lore: [], feathers: 0, eggs: 0, changed: false };
  for (let pass = 0; pass < 8; pass++) {
    if (stampOwn(d)) gains.changed = true;
    let found = false;
    for (const def of Achievements.all()) {
      if (owns(d.achievements, def.id) || !met(d.counters, def.goal)) continue;
      d.achievements[def.id] = at;
      const feathers = wholeReward(def.reward?.feathers);
      const eggs = wholeReward(def.reward?.eggs);
      grant(d, feathers, eggs);
      gains.feathers += feathers;
      gains.eggs += eggs;
      gains.achievements.push(def.id);
      pushFresh(d, def.id);
      for (const id of unlockedBy(def.id)) {
        if (!gains.unlocks.includes(id)) gains.unlocks.push(id);
        pushFresh(d, id);
      }
      found = true;
    }
    if (!found) break;
    gains.changed = true;
  }
  for (const def of Lores.all()) {
    if (d.codex.lore[def.id] === true || !met(d.counters, def.when)) continue;
    d.codex.lore[def.id] = true;
    gains.lore.push(def.id);
    gains.changed = true;
  }
  return gains;
}

const wholeReward = (v: number | undefined): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0;
