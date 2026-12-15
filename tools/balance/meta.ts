/**
 * 놀이 시간 → 굴의 상태 (깃털·황금알로 산 살림, 밤눈 단계, 풀린 콘텐츠).
 *
 *  - 깃털·황금알: docs/plan/meta.md §0 의 누계(업적 보상 더함)를 곧게 이어 그 시간의 값을 얻는다.
 *  - 살림: 살 수 있는 것(선행 강화가 찬 것) 가운데 가장 싼 단계부터 산다. 깃털과 황금알을 따로 쓴다.
 *    여러 갈래를 고르게 올리는 사람이다. 남은 돈은 버린다.
 *  - 밤눈: 한 시간에 ACCOUNT_XP_PER_HOUR (src/meta/account.ts) 를 번다.
 *  - 풀림: 업적의 카운터를 meta.md §0 의 "한 시간에" 와 아래 어림으로 셈해, 넘은 업적이 푸는 콘텐츠를 연다.
 *  - 숙련(mastery)은 스탯을 바꾸지 않는다(다른 연장 · 이름표만 연다). 넣지 않는다.
 * 밤손님은 처음부터 있는 족제비다.
 */
import { accountLevelAt, accountModsAt, ACCOUNT_XP_PER_HOUR } from '@/meta/account';
import { UNLOCKABLE } from '@/meta/progress';
import { mergeMods, rankOf, requirementMet, stepCost, upgradeMods, upgradePerks } from '@/meta/upgrades';
import { Achievements, MetaUpgrades } from '@/sim/registry';
import type { RunConfig, StatMod } from '@/sim/types';
import { COUNTERS_PER_HOUR, CURVE, META_CURVE } from './targets';

export interface MetaState {
  hours: number;
  feathers: number;
  eggs: number;
  /** 산 살림 (id → 단계) */
  upgrades: Record<string, number>;
  spent: { feathers: number; eggs: number };
  accountLevel: number;
  mods: StatMod[];
  perks: string[];
  unlocked: string[];
}

function lerp(h: number, key: 'feathers' | 'eggs'): number {
  const pts = META_CURVE;
  if (h <= pts[0].hours) return pts[0][key];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (h <= b.hours) return a[key] + ((b[key] - a[key]) * (h - a.hours)) / (b.hours - a.hours);
  }
  const a = pts[pts.length - 2];
  const b = pts[pts.length - 1];
  return b[key] + ((b[key] - a[key]) * (h - b.hours)) / (b.hours - a.hours);
}

/** 그 시간에 주로 노는 깊이(CURVE) — 이긴 가장 깊은 깊이의 어림 */
function depthWonAt(h: number): number {
  let d = -1;
  for (const c of CURVE) if (h >= c.hours && c.hours >= 10) d = Math.max(d, c.depth);
  return d;
}

/**
 * 업적 카운터의 어림. meta.md §0 의 "한 시간에" 가 있는 것은 그대로 곱하고,
 * 나머지는 그 시간대의 사람이 흔히 한 번은 해 봤을 것을 적는다.
 */
export function countersAt(h: number): Record<string, number> {
  const c: Record<string, number> = {};
  for (const [k, v] of Object.entries(COUNTERS_PER_HOUR)) c[k] = v * h;
  c.playSeconds = h * 3600;
  c.awakens = 0.4 * Math.max(0, h - 5);
  c.dawns = 1.3 * Math.min(h, 10) + 0.5 * Math.max(0, h - 10);
  c.bossKills = 2.5 * Math.max(0, h - 2);
  c.wins = Math.max(0, c.runs - c.dawns);
  c['max:act'] = h >= 10 ? 5 : h >= 2 ? 3 : h > 0 ? 2 : 0;
  c['max:level'] = h >= 70 ? 50 : h >= 10 ? 30 : h >= 2 ? 20 : 0;
  c['max:usurpChain'] = h >= 70 ? 7 : h >= 30 ? 5 : h >= 10 ? 4 : h >= 2 ? 3 : 0;
  c['max:depthWon'] = depthWonAt(h);
  c['max:awakensRun'] = h >= 30 ? 2 : h >= 10 ? 1 : 0;
  c['max:noHitBoss'] = h >= 130 ? 3 : h >= 30 ? 1 : 0;
  c['max:roster'] = h >= 70 ? 7 : 0;
  c['max:whimsWon'] = h >= 70 ? 3 : 0;
  c['boss:cheotdak'] = h >= 30 ? 3 : h >= 10 ? 1 : 0;
  c.bossCrowCuts = 0.25 * c.crowCuts;
  for (const set of ['baramjabi', 'dokbak', 'godori', 'ssangpi']) c[`set:${set}`] = h >= 30 ? 1 : 0;
  for (const set of ['gudeunja', 'heundeulgi']) c[`set:${set}`] = h >= 70 ? 3 : 0;
  for (const ch of ['jokjebi', 'sak', 'yeou', 'neoguri', 'dukkeobi', 'dokkaebi', 'bueongi', 'horangi']) c[`win:${ch}`] = h >= (ch === 'jokjebi' ? 10 : 70) ? 1 : 0;
  return c;
}

/** 놀이 시간 h 의 굴 */
export function metaAt(h: number): MetaState {
  const feathers = Math.round(lerp(h, 'feathers'));
  const eggs = Math.round(lerp(h, 'eggs'));
  const upgrades: Record<string, number> = {};
  const left = { feathers, eggs };
  const all = MetaUpgrades.all();
  for (let guard = 0; guard < 10_000; guard++) {
    let best: { id: string; cost: number; cur: 'feathers' | 'eggs' } | null = null;
    for (const def of all) {
      if (!requirementMet(upgrades, def)) continue;
      const cost = stepCost(def, rankOf(upgrades, def));
      if (cost === null || cost > left[def.currency]) continue;
      if (best === null || cost < best.cost || (cost === best.cost && def.id < best.id)) best = { id: def.id, cost, cur: def.currency };
    }
    if (best === null) break;
    left[best.cur] -= best.cost;
    upgrades[best.id] = (upgrades[best.id] ?? 0) + 1;
  }
  const accountLevel = accountLevelAt(h * ACCOUNT_XP_PER_HOUR);
  const counters = countersAt(h);
  const done = new Set(Achievements.all().filter((a) => (counters[a.goal.counter] ?? 0) >= a.goal.gte).map((a) => a.id));
  const unlocked = new Set<string>();
  for (const reg of UNLOCKABLE) for (const def of reg.all()) if (def.unlock !== undefined && done.has(def.unlock)) unlocked.add(def.id);
  return {
    hours: h,
    feathers,
    eggs,
    upgrades,
    spent: { feathers: feathers - left.feathers, eggs: eggs - left.eggs },
    accountLevel,
    mods: mergeMods([...accountModsAt(accountLevel), ...upgradeMods(upgrades)]),
    perks: upgradePerks(upgrades),
    unlocked: [...unlocked].sort(),
  };
}

/** 한 사람 판의 설정 */
export function runConfig(seed: string, depth: number, meta: MetaState | null, charId: string): RunConfig {
  return {
    seed,
    mode: 'story',
    depth,
    whims: [],
    players: [{ slot: 0, name: '저울', charId, local: true }],
    metaMods: [meta?.mods ?? []],
    perks: [meta?.perks ?? []],
    unlocked: meta?.unlocked ?? [],
  };
}

/** 표에 적을 한 줄: 산 살림과 밤눈 */
export function metaSummary(m: MetaState): string {
  const parts = Object.entries(m.upgrades)
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([id, r]) => `${MetaUpgrades.find(id)?.name.ko ?? id} ${r}`);
  return parts.length > 0 ? parts.join(', ') : '없음';
}
