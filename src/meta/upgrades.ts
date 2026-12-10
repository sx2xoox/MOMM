/**
 * 살림 — 깃털과 황금알로 사는 영구 강화.
 * 무엇이 있는지는 모른다. MetaUpgrades 등록소에 든 것을 그대로 다룬다.
 */
import { MetaUpgrades } from '@/sim/registry';
import type { MetaUpgradeDef, StatMod } from '@/sim/types';
import { num } from './sanitize';

export type Wallet = { feathers: number; eggs: number };

/** 저장된 단계. 정의의 끝 단계를 넘지 않는다 (끝 단계가 줄어든 뒤의 옛 저장 대비) */
export function rankOf(upgrades: Record<string, number>, def: MetaUpgradeDef): number {
  const rank = Math.floor(num(upgrades, def.id) ?? 0);
  return Math.max(0, Math.min(rank, def.maxRank));
}

/** rank(0부터) 에서 한 단계 올리는 값. 값표가 숫자를 못 내면 null (살 수 없다) */
export function stepCost(def: MetaUpgradeDef, rank: number): number | null {
  if (rank >= def.maxRank) return null;
  const cost = def.cost(rank);
  return Number.isFinite(cost) && cost >= 0 ? Math.round(cost) : null;
}

export function requirementMet(upgrades: Record<string, number>, def: MetaUpgradeDef): boolean {
  if (!def.requires) return true;
  const need = MetaUpgrades.find(def.requires.id);
  const have = need ? rankOf(upgrades, need) : Math.floor(num(upgrades, def.requires.id) ?? 0);
  return have >= def.requires.rank;
}

/** 지금 값표로 다시 센, 들고 있는 살림 전부의 값 */
export function priceOf(upgrades: Record<string, number>): Wallet {
  const total: Wallet = { feathers: 0, eggs: 0 };
  for (const def of MetaUpgrades.all()) {
    const rank = rankOf(upgrades, def);
    for (let r = 0; r < rank; r++) total[def.currency] += stepCost(def, r) ?? 0;
  }
  return total;
}

/** 들고 있는 살림 단계의 합 */
export function ranksHeld(upgrades: Record<string, number>): number {
  let sum = 0;
  for (const id of Object.keys(upgrades)) sum += Math.max(0, Math.floor(num(upgrades, id) ?? 0));
  return sum;
}

/** 살림이 주는 보정치 전부 */
export function upgradeMods(upgrades: Record<string, number>): StatMod[] {
  const mods: StatMod[] = [];
  for (const def of MetaUpgrades.all()) {
    const rank = rankOf(upgrades, def);
    if (rank >= 1 && def.mods) mods.push(...def.mods(rank));
  }
  return mods;
}

/**
 * 살림이 주는 특전 이름표. 1단계는 이름 그대로, 2단계부터는 뒤에 단계가 붙는다.
 * 예) ['extraChoice', 'startCard:2']
 */
export function upgradePerks(upgrades: Record<string, number>): string[] {
  const perks: string[] = [];
  for (const def of MetaUpgrades.all()) {
    const rank = rankOf(upgrades, def);
    if (rank >= 1 && def.perk) perks.push(rank > 1 ? `${def.perk}:${rank}` : def.perk);
  }
  return perks;
}

/** 특전 이름표 목록에서 그 특전의 단계를 읽는다. 없으면 0. ('startCard:2' → 2, 'extraChoice' → 1) */
export function perkRank(perks: readonly string[], name: string): number {
  let best = 0;
  for (const tag of perks) {
    if (tag === name) best = Math.max(best, 1);
    else if (tag.startsWith(`${name}:`)) {
      const rank = Number(tag.slice(name.length + 1));
      if (Number.isInteger(rank) && rank > 0) best = Math.max(best, rank);
    }
  }
  return best;
}

/**
 * 같은 스탯의 보정치를 하나로 모은다. add 와 pct 는 더하고 mult 는 곱한다 —
 * 스탯 식 (기본 + Σadd) × (1 + Σpct) × Πmult 에서 결과가 같다.
 */
export function mergeMods(mods: readonly StatMod[]): StatMod[] {
  const byStat = new Map<string, StatMod>();
  for (const m of mods) {
    let out = byStat.get(m.stat);
    if (!out) byStat.set(m.stat, (out = { stat: m.stat }));
    if (m.add) out.add = tidy((out.add ?? 0) + m.add);
    if (m.pct) out.pct = tidy((out.pct ?? 0) + m.pct);
    if (m.mult !== undefined && m.mult !== 1) out.mult = tidy((out.mult ?? 1) * m.mult);
  }
  return [...byStat.values()].filter((m) => m.add !== undefined || m.pct !== undefined || m.mult !== undefined);
}

const tidy = (v: number): number => Math.round(v * 1e6) / 1e6;
