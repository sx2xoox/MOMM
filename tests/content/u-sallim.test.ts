/**
 * 살림 32 (U1–U3, docs/plan/meta.md §3). 굴(createMeta)에서 깃털 · 황금알로 사들이고, 굴이 짓는 판 설정(buildRunConfig)의
 * 보정 · 특전을 그대로 싸움터와 판에 실어 각 살림이 하는 일이 실제로 일어나는지 본다.
 * 값표는 §3 의 표와 §0 의 셈(round5), 합(깃털 170,835 · 황금알 600 · 단계 124), 언제 무엇을 사나 표로 맞춰 본다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';
import { checkContent } from '@/content/_lib/gate';
import { EMPTY_INPUT } from '@/input/types';
import { createMeta, freshSave, SAVE_KEY } from '@/meta';
import type { Meta, StorageLike } from '@/meta';
import { stepCost, upgradeMods, upgradePerks } from '@/meta/upgrades';
import { BASE_SKILL_SLOTS, giveCard, giveSkill, removeSkill, REVIVE_SHARE, skillSlots, World } from '@/sim';
import { ST_WINDUP } from '@/sim/internal';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import { baseRunMods } from '@/sim/mods';
import { spawnPickup } from '@/sim/pickups';
import { Biomes, Bosses, Cards, Characters, Enemies, Events, MetaUpgrades, Mutators, Skills } from '@/sim/registry';
import { ODDS_BASE, PERKS, pilotStep, RANKS, rollCard, Run } from '@/sim/run';
import { ACT_HEAL_STEP, BOSS_HEAL, price, REST_HEAL, REST_HEAL_BOOSTED } from '@/sim/run/scaling';
import { enemyCtx, holdStill, killAll, runTicks, spawnTestEnemy, spawnTestFlock, testSpec } from '@/sim/testkit';
import { DT } from '@/sim/types';
import type { CombatSpec, MapNode, MetaUpgradeDef, Offer, RunConfig, RunMods, StatMod } from '@/sim/types';
import { contentSources, gateEnv } from './_gate';

const sim = (e: unknown): SimEnemy => e as SimEnemy;
const simP = (p: unknown): SimPlayer => p as SimPlayer;
const ticks = (s: number): number => Math.round(s / DT);
const round5 = (x: number): number => 5 * Math.round(x / 5);

// ── meta.md §3 를 그대로 옮긴 표 ─────────────────────────────────────────────

interface Row {
  id: string;
  at: [number, number];
  currency: 'feathers' | 'eggs';
  cost: number[];
  requires?: [string, number];
  /** 끝 단계의 보정치 */
  mods?: StatMod[];
  perk?: string;
  motif: string;
}

const SPEC: Row[] = [
  // 0줄 · 몸
  { id: 'jangdokdae', at: [0, 0], currency: 'feathers', cost: [20, 30, 50, 85, 140, 225, 360, 585, 950, 1535], mods: [{ stat: 'maxHp', add: 30 }], motif: 'moonjar' },
  { id: 'yaksuteo', at: [1, 0], currency: 'feathers', cost: [150, 250, 425, 710, 1195, 2005], requires: ['jangdokdae', 3], mods: [{ stat: 'regen', add: 0.12 }], motif: 'well' },
  { id: 'toenmaru', at: [2, 0], currency: 'feathers', cost: [300], requires: ['yaksuteo', 1], perk: 'restBoost', motif: 'den' },
  { id: 'sotttukkeong', at: [3, 0], currency: 'feathers', cost: [600, 1800, 4500], requires: ['toenmaru', 1], mods: [{ stat: 'armor', add: 3 }], motif: 'potlid' },
  { id: 'doroni', at: [4, 0], currency: 'feathers', cost: [1200, 2600, 5000], requires: ['sotttukkeong', 1], mods: [{ stat: 'evade', add: 0.03 }], motif: 'reed' },
  { id: 'yaktanggi', at: [5, 0], currency: 'feathers', cost: [2000, 6000], requires: ['doroni', 1], perk: 'actHeal', motif: 'peach' },
  { id: 'samsinsang', at: [7, 0], currency: 'eggs', cost: [200, 450], requires: ['yaktanggi', 1], mods: [{ stat: 'revives', add: 2 }], motif: 'incense' },
  // 1줄 · 손
  { id: 'sutdol', at: [0, 1], currency: 'feathers', cost: [25, 40, 55, 85, 125, 190, 285, 425, 640, 960, 1440, 2160], mods: [{ stat: 'damage', pct: 0.12 }], motif: 'crossedtools' },
  { id: 'meokjul', at: [1, 1], currency: 'feathers', cost: [60, 130, 280, 600, 1300], requires: ['sutdol', 2], mods: [{ stat: 'critChance', add: 0.05 }], motif: 'brush' },
  { id: 'kotturae', at: [2, 1], currency: 'feathers', cost: [300, 520, 900, 1550, 2700], requires: ['meokjul', 1], mods: [{ stat: 'dmgVsLeader', pct: 0.1 }], motif: 'comb' },
  { id: 'aguni', at: [3, 1], currency: 'feathers', cost: [500, 1000, 2000, 4000], requires: ['kotturae', 1], mods: [{ stat: 'statusPower', pct: 0.12 }], motif: 'brazier' },
  { id: 'meongseok', at: [4, 1], currency: 'feathers', cost: [700, 1100, 1800, 2900, 4700], requires: ['aguni', 1], mods: [{ stat: 'area', pct: 0.1 }], motif: 'wave' },
  { id: 'sogo', at: [5, 1], currency: 'feathers', cost: [800, 1300, 2200, 3600, 6000], requires: ['meongseok', 1], mods: [{ stat: 'skillPower', pct: 0.1 }], motif: 'janggu' },
  { id: 'geulbang', at: [6, 1], currency: 'feathers', cost: [2500, 8000], requires: ['sogo', 1], perk: 'startSkill', motif: 'scroll' },
  { id: 'sarangbang', at: [7, 1], currency: 'eggs', cost: [150], requires: ['geulbang', 1], mods: [{ stat: 'skillSlots', add: 1 }], motif: 'lantern' },
  // 2줄 · 발
  { id: 'mituri', at: [0, 2], currency: 'feathers', cost: [25, 60, 150, 380, 950], mods: [{ stat: 'moveSpeed', pct: 0.05 }], motif: 'sandal' },
  { id: 'galkwi', at: [1, 2], currency: 'feathers', cost: [30, 70, 160, 360, 800], requires: ['mituri', 1], mods: [{ stat: 'pickupRadius', add: 40 }], motif: 'leaves' },
  { id: 'daenim', at: [2, 2], currency: 'feathers', cost: [300, 700, 1600, 3600], requires: ['galkwi', 2], mods: [{ stat: 'dashCooldown', pct: -0.08 }], motif: 'footprint' },
  { id: 'mangnu', at: [4, 2], currency: 'feathers', cost: [400, 3000], requires: ['daenim', 1], perk: 'scout', motif: 'eye' },
  { id: 'dwitmun', at: [7, 2], currency: 'eggs', cost: [100], requires: ['mangnu', 1], mods: [{ stat: 'dashCharges', add: 1 }], motif: 'gate' },
  // 3줄 · 셈
  { id: 'duiju', at: [0, 3], currency: 'feathers', cost: [20, 35, 60, 100, 175, 300, 520, 890], mods: [{ stat: 'xpGain', pct: 0.16 }], motif: 'grain' },
  { id: 'dongwe', at: [1, 3], currency: 'feathers', cost: [35, 65, 125, 240, 455, 865], requires: ['duiju', 1], mods: [{ stat: 'coinGain', pct: 0.24 }], motif: 'coin' },
  { id: 'ssamjitdon', at: [2, 3], currency: 'feathers', cost: [90, 190, 400, 850], requires: ['dongwe', 2], perk: 'startCoins', motif: 'pouch' },
  { id: 'bokjori', at: [3, 3], currency: 'feathers', cost: [350, 700, 1400, 2800, 5500], requires: ['ssamjitdon', 1], mods: [{ stat: 'luck', add: 0.5 }], motif: 'magpie' },
  { id: 'jupan', at: [4, 3], currency: 'feathers', cost: [250, 450, 800, 1450, 2600], requires: ['bokjori', 1], perk: 'shopDiscount', motif: 'seal' },
  { id: 'gyetdon', at: [6, 3], currency: 'feathers', cost: [2500, 5000, 9000], requires: ['jupan', 2], perk: 'interest', motif: 'knot' },
  { id: 'bandaji', at: [7, 3], currency: 'eggs', cost: [200], requires: ['gyetdon', 1], perk: 'startKkut', motif: 'lock' },
  // 4줄 · 꾀
  { id: 'che', at: [0, 4], currency: 'feathers', cost: [50, 2500], mods: [{ stat: 'rerolls', add: 2 }], motif: 'reroll' },
  { id: 'bitjaru', at: [1, 4], currency: 'feathers', cost: [150, 3500], requires: ['che', 1], mods: [{ stat: 'banishes', add: 2 }], motif: 'banish' },
  { id: 'botjim', at: [2, 4], currency: 'feathers', cost: [450, 1800, 5000], requires: ['bitjaru', 1], perk: 'startCard', motif: 'bundle' },
  { id: 'daejanggan', at: [4, 4], currency: 'feathers', cost: [4000], requires: ['botjim', 1], perk: 'startWeapon', motif: 'ember' },
  { id: 'darak', at: [6, 4], currency: 'feathers', cost: [12000], requires: ['daejanggan', 1], perk: 'extraChoice', motif: 'key' },
];

const IDS = SPEC.map((r) => r.id);
const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);
const near = (mods: readonly StatMod[]): StatMod[] =>
  mods.map((m) => {
    const out: StatMod = { stat: m.stat };
    if (m.add !== undefined) out.add = Math.round(m.add * 1e9) / 1e9;
    if (m.pct !== undefined) out.pct = Math.round(m.pct * 1e9) / 1e9;
    if (m.mult !== undefined) out.mult = m.mult;
    return out;
  });

// ── 굴 ───────────────────────────────────────────────────────────────────────

class Shelf implements StorageLike {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

/** 깃털 · 황금알을 쥔 새 굴 하나 */
function den(feathers = 400_000, eggs = 2_000): Meta {
  const storage = new Shelf();
  storage.setItem(SAVE_KEY, JSON.stringify({ ...freshSave(1), feathers, eggs }));
  const meta = createMeta({ storage, page: null, host: () => null, now: () => 1 });
  meta.load();
  return meta;
}

/** 굴에서 id 를 rank 단계까지 산다. 앞 칸이 모자라면 앞 칸부터 산다 */
function own(meta: Meta, id: string, rank: number): void {
  const def = MetaUpgrades.get(id);
  if (def.requires && meta.upgradeRank(def.requires.id) < def.requires.rank) own(meta, def.requires.id, def.requires.rank);
  while (meta.upgradeRank(id) < rank) expect(meta.buyUpgrade(id), `${id} ${meta.upgradeRank(id) + 1}단계`).toBe(true);
}

/** 그 살림들을 들인 굴이 짓는 판 설정 (족제비, 깊이 0) */
function cfg(ranks: Record<string, number> = {}, seed = 'u-sallim'): RunConfig {
  const meta = den();
  for (const [id, n] of Object.entries(ranks)) own(meta, id, n);
  return meta.buildRunConfig({ charId: 'jokjebi', depth: 0, whims: [], mode: 'story', seed });
}

/** id 를 사려면 먼저 들여야 하는 앞 칸들 (바탕 판: 앞 칸이 주는 것까지 같게 놓고 그 살림 하나만 비교한다) */
function before(id: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (let d = MetaUpgrades.get(id).requires; d !== undefined; d = MetaUpgrades.get(d.id).requires) out[d.id] = d.rank;
  return out;
}

/** 앞 칸만 든 판과, 거기에 id 를 n 단계 더 든 판 */
function pair(id: string, n: number): [RunConfig, RunConfig] {
  return [cfg(before(id)), cfg({ ...before(id), [id]: n })];
}

// ── 싸움터 ───────────────────────────────────────────────────────────────────

interface Log {
  xp: number;
  coins: number;
  revives: number;
  downed: number;
}

/** 판 설정의 밤손님 하나를 작은 싸움터에 세운다. 닭은 저절로 나오지 않고(idle), 재주는 내려놓는다 */
function arena(config: RunConfig, spec: Partial<CombatSpec> = {}, idle = true): { world: World; player: SimPlayer; log: Log } {
  const log: Log = { xp: 0, coins: 0, revives: 0, downed: 0 };
  const world = new World({
    seed: 7,
    isHost: true,
    hooks: {
      xp: (n) => (log.xp += n),
      coins: (_slot, n) => (log.coins += n),
      counter: (key, n) => {
        if (key === 'revives') log.revives += n;
      },
      playerDowned: () => log.downed++,
    },
  });
  const pc = config.players[0]!;
  world.addPlayer({ slot: 0, name: pc.name, charId: pc.charId, local: true, metaMods: config.metaMods[0]!, perks: config.perks[0]! });
  world.beginCombat(testSpec({ seed: 7, ...spec }));
  if (idle) world.director!.done = true;
  world.props.length = 0;
  world.propGrid.build(world.arena, world.props);
  world.breakables = 0;
  const player = simP(world.players[0]);
  for (const s of [...player.skills]) removeSkill(player, s.defId);
  return { world, player, log };
}

/** 치명타 없이 잰다 */
const noCrit = (p: SimPlayer): void => p.stats.setMods('u-test', [{ stat: 'critChance', mult: 0 }]);

/** 체력이 아주 많은, 서 있기만 하는 닭 */
function dummy(world: World, x: number, y: number, defId = 'amtak'): SimEnemy {
  const e = sim(spawnTestEnemy(world, defId, x, y));
  e.maxHp = e.hp = 1e9;
  holdStill(e);
  return e;
}

/** 닭의 근접 판정 한 번 (전조 없이 곧바로). 깎인 체력을 돌려준다 */
function blow(world: World, p: SimPlayer, damage: number): number {
  p.iframes = 0;
  const before = p.hp;
  enemyCtx(world).hurtPlayersIn(null, p.x, p.y, 40, damage);
  return before - p.hp;
}

// ── 판 ───────────────────────────────────────────────────────────────────────

const QUIET = { seenStory: (): boolean => true };

function untouchable(w: World): void {
  for (const p of w.players) simP(p).iframes = 1e9;
}

/** 고르기 자리에서 남의 차례를 기다리면 넘기고, 아니면 조종사가 고른다 */
function outside(run: Run): boolean {
  if ((run.phase === 'offer' || run.phase === 'levelup') && run.offer === null && run.waitingOn.length > 0) {
    run.remoteDone(run.waitingOn[0]!);
    return true;
  }
  return pilotStep(run);
}

/** 싸움을 이긴다. 단계 올림은 levelup 이 먼저 본다 */
function winFight(run: Run, levelup?: (o: Offer) => void): void {
  for (let i = 0; i < 300 * 60 && (run.phase === 'combat' || run.phase === 'levelup'); i++) {
    if (run.phase === 'levelup') {
      if (run.offer !== null) levelup?.(run.offer);
      if (!outside(run)) throw new Error('단계 올림에서 멈췄다');
      continue;
    }
    const w = run.world;
    untouchable(w);
    if (i % 6 === 0) killAll(w, 0);
    for (const pk of w.pickups) pk.towardId = 0;
    run.step([EMPTY_INPUT]);
    w.fx.length = 0;
  }
  if (run.phase === 'combat' || run.phase === 'levelup') throw new Error('싸움이 끝나지 않았다');
}

function toMap(run: Run): void {
  for (let guard = 0; guard < 2000 && run.phase !== 'map' && run.phase !== 'ended'; guard++) {
    if (run.phase === 'combat') winFight(run);
    else if (!outside(run)) throw new Error(`${run.phase} 에서 멈췄다`);
  }
}

/** 지도를 걸어 kind 길목이 고를 수 있는 자리에 올 때까지 간다. 길은 지도만 보고 정한다 */
function walkTo(run: Run, kind: MapNode['kind']): MapNode | null {
  toMap(run);
  for (let guard = 0; guard < 12 && run.phase === 'map'; guard++) {
    const hit = run.choices().find((n) => n.kind === kind);
    if (hit) return hit;
    const next = run.choices().find((n) => n.kind === 'fight') ?? run.choices()[0]!;
    run.pickNode(next.id);
    toMap(run);
  }
  return null;
}

/** 살림 없는 판과 살림 든 판을 같은 씨앗으로 kind 길목 앞까지 걷게 한다 */
function twin(kind: MapNode['kind'], plain: RunConfig, owned: RunConfig, base: string): [Run, Run, MapNode] {
  for (let i = 0; i < 30; i++) {
    const a = Run.create({ ...plain, seed: `${base}/${i}` }, QUIET);
    const node = walkTo(a, kind);
    if (node === null) continue;
    // 살림을 사며 풀린 것이 있더라도 고르기 풀이 같게: 살림이 하는 일만 비교한다
    const b = Run.create({ ...owned, unlocked: plain.unlocked, seed: `${base}/${i}` }, QUIET);
    expect(walkTo(b, kind)?.id).toBe(node.id);
    return [a, b, node];
  }
  throw new Error(`${kind} 길목을 찾지 못했다`);
}

/** 첫 싸움에서 처음 뜬 단계 올림에 멈춘 판 */
function firstLevelUp(config: RunConfig): Run {
  const run = Run.create(config, QUIET);
  toMap(run);
  const node = run.choices().find((n) => n.kind === 'fight')!;
  expect(run.pickNode(node.id)).toBe(true);
  for (let i = 0; i < 300 * 60 && run.phase === 'combat'; i++) {
    untouchable(run.world);
    if (i % 6 === 0) killAll(run.world, 0);
    for (const pk of run.world.pickups) pk.towardId = 0;
    run.step([EMPTY_INPUT]);
    run.world.fx.length = 0;
  }
  expect(run.phase).toBe('levelup');
  expect(run.offer?.kind).toBe('levelup');
  return run;
}

// ─────────────────────────────────────────────────────────────────────────────

describe('살림 32 · 정의가 meta.md §3 표와 같다', () => {
  it('살림은 이 서른둘이고, 자리 · 값 · 앞 칸 · 보정 · 특전 · 도안이 표 그대로다', () => {
    expect(MetaUpgrades.all().map((d) => d.id).sort()).toEqual([...IDS].sort());
    for (const row of SPEC) {
      const d = MetaUpgrades.get(row.id);
      expect(d.at, row.id).toEqual(row.at);
      expect(d.currency, row.id).toBe(row.currency);
      expect(d.maxRank, row.id).toBe(row.cost.length);
      expect(Array.from({ length: d.maxRank }, (_, r) => d.cost(r)), row.id).toEqual(row.cost);
      expect(d.requires ? [d.requires.id, d.requires.rank] : undefined, row.id).toEqual(row.requires);
      expect(d.perk, row.id).toBe(row.perk);
      expect(d.mods ? near(d.mods(d.maxRank)) : undefined, row.id).toEqual(row.mods);
      expect(d.icon.motif, row.id).toBe(row.motif);
    }
  });

  it('보정은 단계마다 고르게 쌓인다: n 단계 = 끝 단계 × n / 끝', () => {
    for (const row of SPEC.filter((r) => r.mods)) {
      const d = MetaUpgrades.get(row.id);
      for (let n = 1; n <= d.maxRank; n++) {
        const want = row.mods!.map((m) => ({ ...m, ...(m.add !== undefined ? { add: (m.add * n) / d.maxRank } : {}), ...(m.pct !== undefined ? { pct: (m.pct * n) / d.maxRank } : {}) }));
        expect(near(d.mods!(n)), `${row.id} ${n}`).toEqual(near(want));
      }
    }
  });

  it('§0 의 셈: 잘게 여러 단계인 다섯은 round5(바탕 × 배^r) 그대로다', () => {
    const curve = (base: number, k: number, n: number): number[] => Array.from({ length: n }, (_, r) => round5(base * k ** r));
    const of = (id: string): number[] => SPEC.find((r) => r.id === id)!.cost;
    expect(of('jangdokdae')).toEqual(curve(20, 1.62, 10));
    expect(of('yaksuteo')).toEqual(curve(150, 1.68, 6));
    expect(of('sutdol')).toEqual(curve(25, 1.5, 12));
    expect(of('duiju')).toEqual(curve(20, 1.72, 8));
    expect(of('dongwe')).toEqual(curve(35, 1.9, 6));
  });

  it('값의 합: 깃털 170,835 · 황금알 1,100 · 단계 124, 줄마다 깃털이 표와 같다', () => {
    const all = MetaUpgrades.all();
    const total = (d: MetaUpgradeDef): number => sum(Array.from({ length: d.maxRank }, (_, r) => stepCost(d, r)!));
    expect(sum(all.filter((d) => d.currency === 'feathers').map(total))).toBe(170_835);
    expect(sum(all.filter((d) => d.currency === 'eggs').map(total))).toBe(1_100);
    expect(sum(all.map((d) => d.maxRank))).toBe(124);
    const rows = [32_715, 57_870, 12_585, 38_215, 29_450];
    for (let row = 0; row < 5; row++) {
      expect(sum(all.filter((d) => d.at[1] === row && d.currency === 'feathers').map(total)), `줄 ${row}`).toBe(rows[row]);
      // 줄마다 끝(◎) 하나만 황금알이다 (꾀 줄은 없다)
      expect(all.filter((d) => d.at[1] === row && d.currency === 'eggs').map((d) => d.at[0])).toEqual(row === 4 ? [] : [7]);
    }
    // 값은 단계마다 오른다
    for (const d of all) for (let r = 1; r < d.maxRank; r++) expect(d.cost(r), d.id).toBeGreaterThan(d.cost(r - 1));
  });

  it('살림판: 줄 다섯 · 칸 여덟에 겹치지 않고, 뿌리 다섯 말고는 같은 줄 왼쪽 이웃을 가리킨다', () => {
    const all = MetaUpgrades.all();
    const spots = new Set(all.map((d) => `${d.at[0]},${d.at[1]}`));
    expect(spots.size).toBe(32);
    for (const d of all) {
      expect(d.at[0]).toBeGreaterThanOrEqual(0);
      expect(d.at[0]).toBeLessThan(8);
      expect(d.at[1]).toBeGreaterThanOrEqual(0);
      expect(d.at[1]).toBeLessThan(5);
      const left = all.filter((o) => o.at[1] === d.at[1] && o.at[0] < d.at[0]).sort((a, b) => b.at[0] - a.at[0])[0];
      if (left === undefined) {
        expect(d.at[0], d.id).toBe(0);
        expect(d.requires, d.id).toBeUndefined();
        continue;
      }
      expect(d.requires?.id, d.id).toBe(left.id);
      expect(d.requires!.rank).toBeGreaterThanOrEqual(1);
      expect(d.requires!.rank).toBeLessThanOrEqual(left.maxRank);
    }
    // 빈칸: 몸 6 · 발 3 5 6 · 셈 5 · 꾀 3 5 7
    for (const [c, r] of [[6, 0], [3, 2], [5, 2], [6, 2], [5, 3], [3, 4], [5, 4], [7, 4]]) expect(spots.has(`${c},${r}`)).toBe(false);
  });

  it('특전은 엔진이 아는 이름이고, 2단계부터 단계가 붙어 판에 넘어간다', () => {
    const full = Object.fromEntries(MetaUpgrades.all().map((d) => [d.id, d.maxRank]));
    expect(upgradePerks(full).sort()).toEqual(
      ['actHeal:2', 'extraChoice', 'interest:3', 'restBoost', 'scout:2', 'shopDiscount:5', 'startCard:3', 'startCoins:4', 'startKkut', 'startSkill:2', 'startWeapon'].sort(),
    );
    for (const d of MetaUpgrades.all()) if (d.perk) expect(PERKS as readonly string[]).toContain(d.perk);
    // 다 채운 굴이 판에 싣는 보정치 (같은 스탯끼리는 하나로)
    const stats = new Set(upgradeMods(full).map((m) => m.stat));
    for (const row of SPEC) for (const m of row.mods ?? []) expect(stats.has(m.stat)).toBe(true);
  });

  it('문지기: 글 길이 · 쓰지 않는 말 · 특전 · 앞 칸 · 도안 · 소스에 걸리는 것이 없다', () => {
    const sources = Object.fromEntries(Object.entries(contentSources()).filter(([path]) => path.startsWith('/src/content/upgrades/')));
    expect(Object.keys(sources).length).toBe(32);
    const report = checkContent({ upgrades: MetaUpgrades.all() }, gateEnv({ sources }));
    for (const [section, problems] of Object.entries(report)) expect(problems, `${section}\n${problems.join('\n')}`).toEqual([]);
    for (const d of MetaUpgrades.all()) {
      expect(d.name.ko.length).toBeLessThanOrEqual(10);
      expect(d.desc.ko.length).toBeLessThanOrEqual(34);
      expect(d.detail!.length).toBeGreaterThanOrEqual(1);
      expect(d.detail!.length).toBeLessThanOrEqual(3);
      for (const l of d.detail!) expect(l.ko.length).toBeLessThanOrEqual(34);
    }
  });
});

describe('살림 32 · 굴에서 산다', () => {
  it('앞 칸이 모자라면 못 산다. 황금알 살림은 황금알로만 산다', () => {
    const meta = den(10_000, 0);
    expect(meta.canBuyUpgrade('yaksuteo')).toBe(false);
    own(meta, 'jangdokdae', 2);
    expect(meta.canBuyUpgrade('yaksuteo')).toBe(false);
    own(meta, 'jangdokdae', 3);
    expect(meta.canBuyUpgrade('yaksuteo')).toBe(true);
    expect(meta.canBuyUpgrade('meokjul')).toBe(false);
    own(meta, 'sutdol', 2);
    expect(meta.canBuyUpgrade('meokjul')).toBe(true);
    expect(meta.canBuyUpgrade('daenim')).toBe(false);
    own(meta, 'galkwi', 2);
    expect(meta.canBuyUpgrade('daenim')).toBe(true);
    // 셈 줄: 쌈짓돈은 돈궤 2, 곗돈은 주판 2
    own(meta, 'dongwe', 1);
    expect(meta.canBuyUpgrade('ssamjitdon')).toBe(false);
    own(meta, 'dongwe', 2);
    expect(meta.canBuyUpgrade('ssamjitdon')).toBe(true);
    // 깃털이 남아돌아도 황금알 없이는 삼신상을 못 산다
    own(meta, 'yaktanggi', 1);
    expect(meta.upgradeCost('samsinsang')).toBe(200);
    expect(meta.canBuyUpgrade('samsinsang')).toBe(false);
  });

  it('왼쪽부터 다 사면 깃털 170,835 · 황금알 1,100 이 들고, 굴은 124 단계를 들고 있다', () => {
    const meta = den();
    const spent = { feathers: 0, eggs: 0 };
    const order = [...MetaUpgrades.all()].sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1]);
    for (const d of order) {
      while (meta.upgradeRank(d.id) < d.maxRank) {
        const c = meta.upgradeCost(d.id)!;
        expect(meta.buyUpgrade(d.id), d.id).toBe(true);
        spent[d.currency] += c;
      }
      expect(meta.upgradeCost(d.id)).toBeNull();
    }
    expect(spent).toEqual({ feathers: 170_835, eggs: 1_100 });
    expect(meta.save.value.counters['max:upgrades']).toBe(124);
  });

  it('언제 무엇을 사나: 2시간의 310 깃털로 가장 싼 열 단계를 앞 칸 순서대로 다 산다', () => {
    const meta = den(310, 0);
    const steps: Array<[string, number]> = [
      ['jangdokdae', 3],
      ['duiju', 2],
      ['sutdol', 2],
      ['mituri', 1],
      ['galkwi', 1],
      ['dongwe', 1],
    ];
    for (const [id, n] of steps) own(meta, id, n);
    expect(meta.save.value.feathers).toBe(0);
    expect(sum(steps.map(([, n]) => n))).toBe(10);
    // 그 열 단계보다 싼 단계는 남지 않았다(고를 수 있는 다음 단계는 다 50 이상)
    const next = MetaUpgrades.all()
      .filter((d) => meta.upgradeRank(d.id) < d.maxRank && d.currency === 'feathers')
      .filter((d) => !d.requires || meta.upgradeRank(d.requires.id) >= d.requires.rank)
      .map((d) => meta.upgradeCost(d.id)!);
    expect(Math.min(...next)).toBe(50);
  });

  it('언제 무엇을 사나: 표의 때마다 든 것은 그때의 누계로 사지고, 다음 때의 것은 아직 못 산다 (§0 · §3)', () => {
    /** 깃털 · 황금알을 쥔 새 굴이 그 단계들을 (앞 칸부터) 다 살 수 있는가 */
    const afford = (feathers: number, eggs: number, ranks: Record<string, number>): boolean => {
      const meta = den(feathers, eggs);
      const buy = (id: string, rank: number): boolean => {
        const req = MetaUpgrades.get(id).requires;
        if (req && meta.upgradeRank(req.id) < req.rank && !buy(req.id, req.rank)) return false;
        while (meta.upgradeRank(id) < rank) if (!meta.buyUpgrade(id)) return false;
        return true;
      };
      return Object.entries(ranks).every(([id, n]) => buy(id, n));
    };
    // 10시간: 다섯 줄 왼쪽 셋이 반쯤. 툇마루 · 코뚜레 1 · 쌈짓돈 · 체 1 · 빗자루 1 · 봇짐 1
    const h10 = { jangdokdae: 5, yaksuteo: 3, toenmaru: 1, sutdol: 6, meokjul: 2, kotturae: 1, mituri: 3, galkwi: 3, duiju: 4, dongwe: 3, ssamjitdon: 2, che: 1, bitjaru: 1, botjim: 1 };
    // 30시간: 줄마다 넷째 칸까지 첫 단계. 대님 · 망루 1 · 주판 둘. 뒷문 (삼신상의 앞 칸 약탕기 1 도 이때 든다)
    const h30 = { ...h10, sotttukkeong: 1, doroni: 1, yaktanggi: 1, aguni: 1, daenim: 1, mangnu: 1, bokjori: 1, jupan: 2, dwitmun: 1 };
    // 70시간: 약탕기 1 · 글방 1 · 곗돈 1 · 대장간. 사랑방
    const h70 = { ...h30, meongseok: 1, sogo: 1, geulbang: 1, gyetdon: 1, daejanggan: 1, sarangbang: 1 };
    // 130시간: 다락 · 큰 단계 대부분(끝 단계 하나씩만 남는다). 반닫이 · 삼신상 1 (삼신상 2 는 190시간 안팎)
    const h130: Record<string, number> = { ...h70, bandaji: 1, samsinsang: 1 };
    for (const d of MetaUpgrades.all()) if (d.currency === 'feathers') h130[d.id] = Math.max(1, d.maxRank - 1);
    const all = Object.fromEntries(MetaUpgrades.all().map((d) => [d.id, d.maxRank]));
    // [깃털 누계, 황금알 누계, 그때 든 것, 다음 때의 것]
    const table: Array<[number, number, Record<string, number>, Record<string, number>]> = [
      [5_000, 25, h10, h30],
      [17_000, 140, h30, h70],
      [47_000, 400, h70, h130],
      [106_000, 750, h130, all],
    ];
    for (const [f, e, now, next] of table) {
      expect(afford(f, e, now), `${f} 깃털로 그때의 것`).toBe(true);
      expect(afford(f, 2_000, next), `${f} 깃털로 다음 것`).toBe(false);
    }
    // 황금알도 다음 때의 것은 아직 못 산다
    expect(afford(1e6, 140, { samsinsang: 1, dwitmun: 1, sarangbang: 1 })).toBe(false);
    expect(afford(1e6, 400, { samsinsang: 1, dwitmun: 1, sarangbang: 1 })).toBe(false);
    expect(afford(1e6, 750, { samsinsang: 2, dwitmun: 1, sarangbang: 1, bandaji: 1 })).toBe(false);
    // 180시간(171,000)이면 깃털 살림이 다 차고, 황금알 살림은 200시간(1,150)이면 다 찬다
    expect(afford(171_000, 1_150, all)).toBe(true);
  });

  it('언제 무엇을 사나: 황금알 살림은 그때의 황금알 누계 안에 든다 (30시간 140 · 70시간 400 · 130시간 750 · 200시간 1,150)', () => {
    const egg = (id: string, n: number): number => sum(SPEC.find((r) => r.id === id)!.cost.slice(0, n));
    const at30 = egg('dwitmun', 1);
    const at70 = at30 + egg('sarangbang', 1);
    const at130 = at70 + egg('bandaji', 1) + egg('samsinsang', 1);
    const at200 = at130 + (egg('samsinsang', 2) - egg('samsinsang', 1));
    expect(at30).toBeLessThanOrEqual(140);
    expect(at70).toBeLessThanOrEqual(400);
    expect(at130).toBeLessThanOrEqual(750);
    expect(at200).toBeLessThanOrEqual(1_150);
    expect(at130).toBe(650);
    expect(at200).toBe(1_100);
  });
});

describe('살림 32 · 0줄 몸: 싸움터에서 일어난다', () => {
  it('장독대: 단계마다 최대 체력 +3 으로 판을 연다', () => {
    const base = arena(cfg()).player.maxHp;
    for (const n of [1, 3, 10]) {
      expect(arena(cfg({ jangdokdae: n })).player.maxHp).toBe(base + 3 * n);
      const run = Run.create(cfg({ jangdokdae: n }), QUIET);
      expect(run.world.players[0]!.maxHp).toBe(base + 3 * n);
      expect(run.world.players[0]!.hp).toBe(base + 3 * n);
    }
  });

  it('약수터: 싸우는 동안 초당 0.02 × 단계씩 찬다', () => {
    const gain = (c: RunConfig): number => {
      const { world, player } = arena(c);
      player.hp = 50;
      runTicks(world, ticks(10));
      return player.hp - 50;
    };
    expect(gain(cfg())).toBeCloseTo(0, 6);
    expect(gain(cfg({ yaksuteo: 1 }))).toBeCloseTo(0.2, 1);
    expect(gain(cfg({ yaksuteo: 6 }))).toBeCloseTo(1.2, 1);
  });

  it('솥뚜껑: 맞는 피해에서 단계만큼 빼고, 1 아래로는 줄이지 않는다', () => {
    const hit = (c: RunConfig, dmg: number): number => {
      const { world, player } = arena(c);
      return blow(world, player, dmg);
    };
    const plain = hit(cfg(), 10);
    expect(plain).toBeGreaterThan(5);
    expect(hit(cfg({ sotttukkeong: 1 }), 10)).toBeCloseTo(plain - 1, 6);
    expect(hit(cfg({ sotttukkeong: 3 }), 10)).toBeCloseTo(plain - 3, 6);
    expect(hit(cfg({ sotttukkeong: 3 }), 2)).toBeCloseTo(1, 6);
  });

  it('도롱이: 3단계면 피해 백에 세꼴을 통째로 흘린다', () => {
    const slipped = (c: RunConfig): number => {
      const { world, player } = arena(c);
      let n = 0;
      for (let i = 0; i < 1000; i++) {
        player.hp = player.maxHp;
        if (blow(world, player, 5) === 0) n++;
      }
      return n;
    };
    expect(slipped(cfg())).toBe(0);
    const three = slipped(cfg({ doroni: 3 }));
    expect(three).toBeGreaterThan(15);
    expect(three).toBeLessThan(50);
  });

  it('삼신상: 쓰러지면 체력 50%로 일어나 2초 동안 안 맞는다. 단계만큼 그렇고, 그 뒤엔 쓰러진다', () => {
    const { world, player, log } = arena(cfg({ samsinsang: 2 }));
    for (let k = 1; k <= 2; k++) {
      blow(world, player, 1e4);
      expect(player.downed).toBe(false);
      expect(player.hp).toBeCloseTo(player.maxHp * REVIVE_SHARE, 6);
      expect(player.iframes).toBe(2);
      expect(log.revives).toBe(k);
      // 일어난 직후에는 맞지 않는다
      const hp = player.hp;
      enemyCtx(world).hurtPlayersIn(null, player.x, player.y, 40, 5);
      expect(player.hp).toBe(hp);
    }
    blow(world, player, 1e4);
    expect(player.downed).toBe(true);
    expect(log.downed).toBe(1);
    // 살림이 없으면 처음부터 쓰러진다
    const bare = arena(cfg());
    blow(bare.world, bare.player, 1e4);
    expect(bare.player.downed).toBe(true);
  });
});

describe('살림 32 · 1줄 손: 싸움터에서 일어난다', () => {
  /** 연장 쪽 손잡이로 친 한 방이 깎은 체력 (치명타 없이) */
  function struck(c: RunConfig, opts: { leader?: boolean; skill?: boolean } = {}): number {
    const { world, player } = arena(c);
    noCrit(player);
    let e: SimEnemy;
    if (opts.leader !== undefined) {
      const flock = spawnTestFlock(world, [{ enemy: 'amtak', count: 3 }], 300, 0).map(sim);
      e = opts.leader ? flock[0]! : flock[1]!;
      expect(e.leader).toBe(opts.leader);
      e.maxHp = e.hp = 1e9;
    } else e = dummy(world, 300, 0);
    let ctx = player.build.weaponCtx;
    if (opts.skill) {
      expect(giveSkill(player, 'jwibulnori')).toBe(true);
      ctx = player.build.skillCtx[0]!;
    }
    const before = e.hp;
    ctx.hit(e, { damage: 100 });
    return before - e.hp;
  }

  it('숫돌: 무엇으로 치든 단계마다 피해 +1%', () => {
    const plain = struck(cfg());
    expect(struck(cfg({ sutdol: 1 })) / plain).toBeCloseTo(1.01, 9);
    expect(struck(cfg({ sutdol: 12 })) / plain).toBeCloseTo(1.12, 9);
    expect(struck(cfg({ sutdol: 12 }), { skill: true }) / struck(cfg(), { skill: true })).toBeCloseTo(1.12, 9);
  });

  it('먹줄: 5단계면 치명타가 백에 다섯 → 열꼴로 난다', () => {
    const crits = (c: RunConfig): number => {
      const { world, player } = arena(c);
      const e = dummy(world, 300, 0);
      let n = 0;
      for (let i = 0; i < 4000; i++) {
        const before = e.hp;
        player.build.weaponCtx.hit(e, { damage: 10 });
        if (before - e.hp > 12) n++;
      }
      return n;
    };
    const plain = crits(cfg());
    const five = crits(cfg({ meokjul: 5 }));
    expect(plain).toBeGreaterThan(120);
    expect(plain).toBeLessThan(280);
    expect(five / plain).toBeGreaterThan(1.6);
    expect(five / plain).toBeLessThan(2.5);
  });

  it('코뚜레: 대장닭과 우두머리만 단계마다 +2% 더 아프다', () => {
    const lead = struck(cfg({ kotturae: 5 }), { leader: true });
    const tail = struck(cfg({ kotturae: 5 }), { leader: false });
    expect(lead / tail).toBeCloseTo(1.1, 9);
    expect(struck(cfg(), { leader: true }) / struck(cfg(), { leader: false })).toBeCloseTo(1, 9);
    // 우두머리
    const boss = (c: RunConfig): number => {
      const { world, player } = arena(c, { kind: 'boss', objective: 'boss', bossId: 'saebyeokjabi' }, false);
      noCrit(player);
      player.iframes = 1e9;
      const b = sim(world.getEnemy(world.combat.bossId));
      runTicks(world, ticks(8), undefined, () => !b.boss!.invuln);
      expect(b.boss!.invuln).toBe(false);
      const before = b.hp;
      player.build.weaponCtx.hit(b, { damage: 20 });
      return before - b.hp;
    };
    const [pre, five] = pair('kotturae', 5);
    expect(boss(five) / boss(pre)).toBeCloseTo(1.1, 6);
  });

  it('아궁이: 거는 상태이상의 위력이 단계마다 +3%', () => {
    const burn = (c: RunConfig): number => {
      const { world, player } = arena(c);
      const e = dummy(world, 300, 0);
      player.build.weaponCtx.hit(e, { damage: 1, status: [{ id: 'burn', power: 10, duration: 3 }] });
      return e.statuses.burn!.power;
    };
    expect(burn(cfg())).toBeCloseTo(10, 9);
    expect(burn(cfg({ aguni: 4 }))).toBeCloseTo(11.2, 9);
  });

  it('멍석: 장판이 단계마다 2% 넓게 깔려, 둘레 밖에 서 있던 닭이 맞는다', () => {
    const lay = (c: RunConfig): { r: number; hurt: boolean } => {
      const { world, player } = arena(c);
      const probe = dummy(world, 0, 400);
      const e = dummy(world, 300 + 107 + probe.radius, 0);
      probe.dead = true;
      const z = player.build.weaponCtx.zone({ x: 300, y: 0, shape: { kind: 'circle', r: 100 }, visual: 'fire', duration: 1, tick: 0.25, damage: 5 });
      runTicks(world, ticks(1.2));
      return { r: (z.shape as { r: number }).r, hurt: e.hp < e.maxHp };
    };
    const [pre, five] = pair('meongseok', 5);
    const plain = lay(pre);
    const wide = lay(five);
    expect(plain.r).toBeCloseTo(100, 6);
    expect(wide.r).toBeCloseTo(110, 6);
    expect(plain.hurt).toBe(false);
    expect(wide.hurt).toBe(true);
  });

  it('소고: 재주가 친 것만 단계마다 +2%, 연장은 그대로', () => {
    const [pre, five] = pair('sogo', 5);
    expect(struck(five, { skill: true }) / struck(pre, { skill: true })).toBeCloseTo(1.1, 9);
    expect(struck(five) / struck(pre)).toBeCloseTo(1, 9);
  });

  it('글방: 시작 재주가 1 + 단계로 선다', () => {
    const start = Characters.get('jokjebi').startSkill!;
    const lv = (c: RunConfig): number => Run.create(c, QUIET).world.players[0]!.skills.find((s) => s.defId === start)!.level;
    expect(lv(cfg())).toBe(1);
    expect(lv(cfg({ geulbang: 1 }))).toBe(2);
    expect(lv(cfg({ geulbang: 2 }))).toBe(3);
  });

  it('사랑방: 재주 칸이 4 → 5 라서 다섯째 재주를 받는다', () => {
    const fill = (c: RunConfig): number => {
      const { player } = arena(c);
      let n = 0;
      for (const s of Skills.all()) if (s.unlock === undefined && giveSkill(player, s.id)) n++;
      expect(skillSlots(player)).toBe(n);
      return n;
    };
    expect(fill(cfg())).toBe(BASE_SKILL_SLOTS);
    expect(fill(cfg({ sarangbang: 1 }))).toBe(BASE_SKILL_SLOTS + 1);
  });
});

describe('살림 32 · 2줄 발: 싸움터와 지도에서 일어난다', () => {
  it('미투리: 1초 동안 걸은 거리가 단계마다 1% 길다', () => {
    const walk = (c: RunConfig): number => {
      const { world, player } = arena(c);
      const x0 = player.x;
      runTicks(world, ticks(1), { mx: 1 });
      return player.x - x0;
    };
    const plain = walk(cfg());
    expect(plain).toBeGreaterThan(100);
    expect(walk(cfg({ mituri: 5 })) / plain).toBeCloseTo(1.05, 2);
  });

  it('갈퀴: 줍는 거리 밖이던 낟알을 5단계면 긁어 온다', () => {
    const reach = (c: RunConfig): { r: number; got: number } => {
      const { world, player, log } = arena(c);
      spawnPickup(world, 'xp', player.x + 95, player.y, 7, 0);
      runTicks(world, ticks(2));
      return { r: player.pickupR, got: log.xp };
    };
    const plain = reach(cfg());
    const far = reach(cfg({ galkwi: 5 }));
    expect(far.r - plain.r).toBe(40);
    expect(plain.got).toBe(0);
    expect(far.got).toBeGreaterThan(0);
  });

  it('대님: 회피가 단계마다 2% 빨리 찬다', () => {
    const recharge = (c: RunConfig): number => {
      const { world, player } = arena(c);
      const full = player.dashCharges;
      runTicks(world, 1, { dash: true });
      expect(player.dashCharges).toBe(full - 1);
      return runTicks(world, ticks(10), undefined, () => player.dashCharges === full);
    };
    const plain = recharge(cfg());
    expect(recharge(cfg({ daenim: 4 })) / plain).toBeCloseTo(0.92, 1);
  });

  it('망루: 1단계는 지도에 우두머리를, 2단계는 사냥의 정예와 사건 이름까지 보인다', () => {
    const plain = Run.create(cfg(), QUIET);
    const one = Run.create(cfg({ mangnu: 1 }), QUIET);
    const two = Run.create(cfg({ mangnu: 2 }), QUIET);
    expect([plain.scout, one.scout, two.scout]).toEqual([0, 1, 2]);
    expect([plain.view().scout, one.view().scout, two.view().scout]).toEqual([0, 1, 2]);
  });

  it('망루가 지도에 보인 것은 들어서면 실제로 만나는 것이다 (우두머리 · 사냥의 정예 · 사건)', () => {
    /** 망루 든 판으로 kind 길목 앞까지 걷는다. 씨앗을 바꿔 가며 그 길목이 나올 때까지 */
    const reach = (kind: MapNode['kind'], c: RunConfig, base: string): [Run, MapNode] => {
      for (let i = 0; i < 30; i++) {
        const run = Run.create({ ...c, seed: `${base}/${i}` }, QUIET);
        const node = walkTo(run, kind);
        if (node !== null) return [run, node];
      }
      throw new Error(`${kind} 길목을 찾지 못했다`);
    };
    // 1단계: 경에 들어설 때 우두머리 길목에 이름이 붙어 있고, 끝까지 걸어가면 그 우두머리가 선다
    const one = Run.create({ ...cfg({ mangnu: 1 }), seed: 'u-sallim/scout-boss', whims: ['jjalbeungyeong'] }, QUIET);
    toMap(one);
    const shown = one.map.nodes.find((n) => n.kind === 'boss')!.bossId!;
    expect(Bosses.has(shown)).toBe(true);
    for (let guard = 0; guard < 4000 && !(one.phase === 'combat' && one.node?.kind === 'boss'); guard++) {
      if (one.phase === 'combat') winFight(one);
      else if (!outside(one)) throw new Error(one.phase);
    }
    expect(one.world.spec?.bossId).toBe(shown);
    // 2단계: 사냥 길목의 정예
    const [hunt, hn] = reach('hunt', cfg({ mangnu: 2 }), 'u-sallim/scout-hunt');
    expect(hunt.scout).toBe(2);
    const elite = hn.eliteId!;
    expect(Biomes.get(hunt.biomeId).elites).toContain(elite);
    expect(Enemies.get(elite).tier).toBe('elite');
    expect(hunt.pickNode(hn.id)).toBe(true);
    expect(hunt.world.spec?.kind).toBe('hunt');
    expect(hunt.world.spec?.eliteId).toBe(elite);
    // 2단계: 사건 길목의 사건
    const [event, en] = reach('event', cfg({ mangnu: 2 }), 'u-sallim/scout-event');
    const named = en.eventId!;
    expect(Events.has(named)).toBe(true);
    expect(event.pickNode(en.id)).toBe(true);
    const offer = event.offer;
    expect(offer?.kind === 'event' && offer.eventId).toBe(named);
  });

  it('뒷문: 회피를 한 번 더 이어서 쓴다', () => {
    /** 다시 차기 전(1초 안)에 회피를 몇 번 이어 쓰는가 */
    const chain = (c: RunConfig): number => {
      const { world, player } = arena(c);
      let n = 0;
      for (let i = 0; i < 5; i++) {
        const left = player.dashCharges;
        runTicks(world, 1, { dash: true });
        if (player.dashCharges < left) n++;
        runTicks(world, ticks(0.2));
      }
      return n;
    };
    const [pre, gate] = pair('dwitmun', 1);
    const plain = arena(pre).player.dashMax;
    expect(arena(gate).player.dashMax).toBe(plain + 1);
    expect(chain(pre)).toBe(plain);
    expect(chain(gate)).toBe(plain + 1);
  });
});

describe('살림 32 · 3줄 셈: 싸움터 · 장 · 판을 열 때 일어난다', () => {
  const pick = (c: RunConfig, kind: 'xp' | 'coin', value: number): Log => {
    const { world, player, log } = arena(c);
    spawnPickup(world, kind, player.x + 10, player.y, value, 0);
    runTicks(world, ticks(2), undefined, () => world.pickups.length === 0);
    expect(world.pickups.length).toBe(0);
    return log;
  };

  it('뒤주: 주운 낟알이 단계마다 2% 많다', () => {
    expect(pick(cfg(), 'xp', 50).xp).toBeCloseTo(50, 6);
    expect(pick(cfg({ duiju: 8 }), 'xp', 50).xp).toBeCloseTo(58, 6);
  });

  it('돈궤: 주운 엽전이 단계마다 4% 많다', () => {
    expect(pick(cfg(), 'coin', 50).coins).toBe(50);
    expect(pick(cfg({ dongwe: 6 }), 'coin', 50).coins).toBe(62);
  });

  it('쌈짓돈: 엽전 25 × 단계를 쥐고 판을 연다', () => {
    const coins = (c: RunConfig): number => Run.create(c, QUIET).world.players[0]!.coins;
    const plain = coins(cfg());
    expect(coins(cfg({ ssamjitdon: 1 })) - plain).toBe(25);
    expect(coins(cfg({ ssamjitdon: 4 })) - plain).toBe(100);
  });

  it('복조리: 운이 올라 고르기에 띠 · 열끗 · 광이 더 자주 걸린다', () => {
    const shares = (c: RunConfig): number[] => {
      const { player } = arena(c);
      const ctx = { rng: new Rng(11), unlocked: new Set<string>(), banished: new Set<string>(), act: 1, mods: baseRunMods() };
      const n = [0, 0, 0, 0];
      for (let i = 0; i < 6000; i++) n[RANKS.indexOf(rollCard(player, ctx, ODDS_BASE, new Set())!.rank)]++;
      return n.map((v) => v / 6000);
    };
    expect(arena(cfg({ bokjori: 5 })).player.stats.get('luck') - arena(cfg()).player.stats.get('luck')).toBeCloseTo(0.5, 9);
    const plain = shares(cfg());
    const lucky = shares(cfg({ bokjori: 5 }));
    expect(lucky[0]).toBeLessThan(plain[0]! - 0.05);
    for (const r of [1, 2, 3]) expect(lucky[r]).toBeGreaterThan(plain[r]!);
    expect(Cards.all().some((c) => c.rank === 'gwang' && c.unlock === undefined && c.special !== true)).toBe(true);
  });

  it('주판 · 곗돈: 장 값이 단계마다 8% 싸고, 장에 들 때 가진 엽전에 이자가 붙는다', () => {
    // 바탕 판은 주판의 앞 칸(복조리 · 쌈짓돈 · 돈궤 · 뒤주)까지 든다: 다른 것은 주판 5 · 곗돈 3 뿐이다
    const [plain, owned, node] = twin('shop', cfg(before('jupan')), cfg({ ...before('gyetdon'), jupan: 5, gyetdon: 3 }), 'u-sallim/shop');
    simP(plain.world.players[0]).coins = 200;
    simP(owned.world.players[0]).coins = 200;
    plain.pickNode(node.id);
    owned.pickNode(node.id);
    const a = plain.offer;
    const b = owned.offer;
    if (a === null || a.kind !== 'shop' || b === null || b.kind !== 'shop') throw new Error('장이 아니다');
    expect(b.items.map((it) => it.option)).toEqual(a.items.map((it) => it.option));
    expect(a.items.length).toBeGreaterThan(3);
    for (let i = 0; i < a.items.length; i++) expect(b.items[i]!.price).toBe(Math.max(1, Math.round(a.items[i]!.price * 0.6)));
    expect(b.rerollPrice).toBe(price(10, 1, 0.4, false));
    // 곗돈 3단계: 200 의 30% = 60 이지만 한 번에 45 까지
    expect(a.gains).toBeUndefined();
    expect(b.gains).toEqual([{ type: 'coins', n: 45 }]);
    expect(owned.world.players[0]!.coins).toBe(245);
    expect(plain.world.players[0]!.coins).toBe(200);
  });

  it('곗돈 1단계: 가진 엽전의 10%, 15 닢까지', () => {
    const { run, node } = (() => {
      const [, b, n] = twin('shop', cfg(), cfg({ gyetdon: 1 }), 'u-sallim/interest');
      return { run: b, node: n };
    })();
    simP(run.world.players[0]).coins = 120;
    run.pickNode(node.id);
    const offer = run.offer;
    expect(offer?.kind === 'shop' && offer.gains).toEqual([{ type: 'coins', n: 12 }]);
  });

  it('반닫이: 판을 열면 풀린 열끗 셋 가운데 하나를 고른다. 넘길 수 있다', () => {
    expect(Run.create(cfg(), QUIET).phase).not.toBe('offer');
    const run = Run.create(cfg({ bandaji: 1 }), QUIET);
    expect(run.phase).toBe('offer');
    const offer = run.offer!;
    if (offer.kind !== 'reward') throw new Error('반닫이가 아니다');
    expect(offer.opening).toBe(true);
    expect(offer.options.length).toBe(3);
    for (const o of offer.options) {
      expect(o.kind).toBe('card');
      expect(Cards.get(o.id).rank).toBe('kkut');
    }
    const id = offer.options[1]!.id;
    expect(run.choose(1)).toBe(true);
    toMap(run);
    expect(run.world.players[0]!.cards.map((c) => c.defId)).toContain(id);
    const skip = Run.create(cfg({ bandaji: 1 }), QUIET);
    expect(skip.skipOffer()).toBe(true);
    toMap(skip);
    expect(skip.world.players[0]!.cards.length).toBe(0);
  });
});

describe('살림 32 · 4줄 꾀: 고르기와 판을 열 때 일어난다', () => {
  it('체: 단계 올림에서 다시 뽑기가 단계만큼 늘고, 그만큼 실제로 다시 뽑힌다', () => {
    const left = (c: RunConfig): number => {
      const run = firstLevelUp(c);
      const offer = run.offer as Extract<Offer, { kind: 'levelup' }>;
      const n = offer.rerolls;
      for (let i = 0; i < n; i++) expect(run.reroll()).toBe(true);
      expect(run.reroll()).toBe(false);
      return n;
    };
    const plain = left(cfg());
    expect(left(cfg({ che: 2 }))).toBe(plain + 2);
  });

  it('빗자루: 치우기가 단계만큼 늘고, 치운 것은 그 판에 다시 나오지 않는다', () => {
    const run = firstLevelUp(cfg({ bitjaru: 2 }));
    const plainLeft = (firstLevelUp(cfg()).offer as Extract<Offer, { kind: 'levelup' }>).banishes;
    const offer = run.offer as Extract<Offer, { kind: 'levelup' }>;
    expect(offer.banishes).toBe(plainLeft + 2);
    type LevelUp = Extract<Offer, { kind: 'levelup' }>;
    const key = (o: { kind: string; id: string }): string => `${o.kind}:${o.id}`;
    const gone: string[] = [];
    while ((run.offer as LevelUp).banishes > 0) {
      const opts = (run.offer as LevelUp).options;
      const i = opts.findIndex((o) => o.kind === 'card' || o.kind === 'skill');
      expect(i).toBeGreaterThanOrEqual(0);
      gone.push(key(opts[i]!));
      expect(run.banish(i)).toBe(true);
    }
    expect(gone.length).toBe(plainLeft + 2);
    expect(run.banish(0)).toBe(false);
    // 치운 것은 다시 뽑아도, 다음 고르기에도 나오지 않는다
    for (let k = 0; k < 8; k++) {
      for (const g of gone) expect((run.offer as LevelUp).options.map(key)).not.toContain(g);
      if (!run.reroll()) break;
    }
  });

  it('봇짐: 단계마다 풀린 피 패 한 장을 들고 판을 연다', () => {
    const held = (c: RunConfig): string[] => {
      const p = Run.create(c, QUIET).world.players[0]!;
      return p.cards.flatMap((s) => Array.from({ length: s.stacks }, () => s.defId));
    };
    expect(held(cfg())).toEqual([]);
    const three = held(cfg({ botjim: 3 }));
    expect(three.length).toBe(3);
    for (const id of three) {
      expect(Cards.get(id).rank).toBe('pi');
      expect(Cards.get(id).unlock).toBeUndefined();
    }
  });

  it('대장간: 시작 연장이 2단계로 선다', () => {
    expect(Run.create(cfg(), QUIET).world.players[0]!.weapon.level).toBe(1);
    const p = Run.create(cfg({ daejanggan: 1 }), QUIET).world.players[0]!;
    expect(p.weapon.level).toBe(2);
    expect(p.hp).toBe(p.maxHp);
  });

  it('다락: 단계가 오를 때 고를 것이 셋에서 넷으로 늘고, 깊이 20 의 두 갈래를 셋으로 되돌린다', () => {
    const choices = (c: RunConfig): number => (firstLevelUp(c).offer as Extract<Offer, { kind: 'levelup' }>).options.length;
    expect(choices(cfg())).toBe(3);
    expect(choices(cfg({ darak: 1 }))).toBe(4);
    expect(choices({ ...cfg(), depth: 20 })).toBe(2);
    expect(choices({ ...cfg({ darak: 1 }), depth: 20 })).toBe(3);
  });
});

describe('살림 32 · 판을 걸어 닿는 곳', () => {
  it('툇마루: 쉼터에서 쉬면 최대 체력의 35% 대신 50% 가 찬다', () => {
    const [pre, one] = pair('toenmaru', 1);
    const [plain, owned, node] = twin('rest', pre, one, 'u-sallim/rest');
    const healed: number[] = [];
    for (const run of [plain, owned]) {
      const p = simP(run.world.players[0]);
      // 정수로 둔다: 0.3 × 최대 체력의 소수 끝자리가 반올림한 회복량을 흔들지 않게
      p.hp = Math.round(p.maxHp * 0.3);
      expect(run.pickNode(node.id)).toBe(true);
      const offer = run.offer;
      if (offer === null || offer.kind !== 'rest') throw new Error('쉼터가 아니다');
      const before = p.hp;
      expect(run.restChoose('heal')).toBe(true);
      healed.push((p.hp - before) / p.maxHp);
      expect(offer.heal).toBe(Math.round(p.hp - before));
    }
    expect(healed[0]).toBeCloseTo(REST_HEAL, 6);
    expect(healed[1]).toBeCloseTo(REST_HEAL_BOOSTED, 6);
  });

  it('약탕기: 경의 우두머리를 넘긴 뒤 채우는 몫이 50% → 65% → 80%', () => {
    const bossHeal = (c: RunConfig): number => {
      const run = Run.create({ ...c, seed: 'u-sallim/boss', whims: ['jjalbeungyeong'] }, QUIET);
      for (let guard = 0; guard < 4000; guard++) {
        if (run.phase === 'combat' && run.node?.kind === 'boss') break;
        if (run.phase === 'combat') winFight(run);
        else if (!outside(run)) throw new Error(run.phase);
      }
      expect(run.node?.kind).toBe('boss');
      const p = simP(run.world.players[0]);
      p.hp = 1;
      winFight(run);
      while (run.phase === 'levelup') outside(run);
      const offer = run.offer;
      if (offer === null || offer.kind !== 'reward' || offer.from !== 'boss') throw new Error('우두머리 보상이 아니다');
      return (offer.heal ?? 0) / p.maxHp;
    };
    const [pre, two] = pair('yaktanggi', 2);
    expect(bossHeal(pre)).toBeCloseTo(BOSS_HEAL, 2);
    expect(bossHeal(cfg({ ...before('yaktanggi'), yaktanggi: 1 }))).toBeCloseTo(BOSS_HEAL + ACT_HEAL_STEP, 2);
    expect(bossHeal(two)).toBeCloseTo(BOSS_HEAL + 2 * ACT_HEAL_STEP, 2);
  });
});

describe('살림 32 · 진짜 싸움: 연장을 쏘고, 재주가 돌고, 닭이 전조 뒤에 친다', () => {
  /** 서 있는 과녁 하나(대장닭이면 혼자인 무리의 대장)에게 연장을 3초 동안 쏜다. 깎은 체력과 가장 센 화상 */
  function volley(c: RunConfig, leader: boolean, cards: string[] = []): { dealt: number; burn: number } {
    const { world, player } = arena(c);
    noCrit(player);
    for (const id of cards) expect(giveCard(player, id), id).toBe(true);
    const e = sim(leader ? spawnTestFlock(world, [{ enemy: 'amtak', count: 1 }], 220, 0)[0] : spawnTestEnemy(world, 'amtak', 220, 0));
    expect(e.leader).toBe(leader);
    e.maxHp = e.hp = 1e9;
    holdStill(e);
    let burn = 0;
    runTicks(world, ticks(3), { fire: true, aim: 0 }, () => {
      burn = Math.max(burn, e.statuses.burn?.power ?? 0);
      return false;
    });
    return { dealt: 1e9 - e.hp, burn };
  }

  it('숫돌 · 코뚜레: 새총으로 쏘아 맞힌 피해가 숫돌만큼 크고, 대장닭에게는 코뚜레만큼 더 크다', () => {
    // 코뚜레의 앞 칸(숫돌 2 · 먹줄 1)을 든 판과, 숫돌 12 · 코뚜레 5 를 더 든 판
    const base = cfg({ sutdol: 2, meokjul: 1 });
    const owned = cfg({ sutdol: 12, meokjul: 1, kotturae: 5 });
    const tail = [volley(base, false).dealt, volley(owned, false).dealt];
    const lead = [volley(base, true).dealt, volley(owned, true).dealt];
    expect(tail[0]).toBeGreaterThan(50);
    expect(lead[0]).toBeGreaterThan(50);
    expect(tail[1]! / tail[0]!).toBeCloseTo(1.12 / 1.02, 3);
    expect(lead[1]! / lead[0]!).toBeCloseTo((1.12 * 1.1) / 1.02, 3);
  });

  it('아궁이 · 불똥(패): 연장에 붙은 패가 거는 화상이 아궁이만큼 세다', () => {
    const [pre, four] = pair('aguni', 4);
    const fire = ['bulttong', 'bulttong', 'bulttong'];
    const a = volley(pre, false, fire);
    const b = volley(four, false, fire);
    expect(a.burn).toBeGreaterThan(0);
    expect(b.burn / a.burn).toBeCloseTo(1.12, 6);
    expect(b.dealt).toBeGreaterThan(a.dealt);
  });

  it('소고: 쥐불놀이 깡통이 돌며 친 피해는 소고만큼 크다. 연장 피해는 그대로다', () => {
    /** 둘레에 서 있는 닭 넷에게 쥐불놀이 한 바퀴(3초) */
    const spin = (c: RunConfig): number => {
      const { world, player } = arena(c);
      noCrit(player);
      expect(giveSkill(player, 'jwibulnori')).toBe(true);
      const ring = [0, 1, 2, 3].map((i) => dummy(world, Math.cos((i * Math.PI) / 2) * 60, Math.sin((i * Math.PI) / 2) * 60));
      // 깡통이 친 것만 잰다: 화상의 틱은 상태이상 위력(아궁이)을 따른다
      runTicks(world, ticks(3.5), undefined, () => {
        for (const e of ring) if (e.statuses.burn) e.statuses.burn.power = 0;
        return false;
      });
      return ring.reduce((t, e) => t + (1e9 - e.hp), 0);
    };
    const [pre, five] = pair('sogo', 5);
    const plain = spin(pre);
    expect(plain).toBeGreaterThan(10);
    expect(spin(five) / plain).toBeCloseTo(1.1, 3);
    expect(volley(five, false).dealt / volley(pre, false).dealt).toBeCloseTo(1, 6);
  });

  /** 암탉 하나가 가만히 선 밤손님에게 와서 친다. 맞을 때마다 깎인 체력, 맞기 전에 전조(windup)를 본 시간 */
  function brawl(c: RunConfig, secs: number): { hits: number[]; tell: number } {
    const { world, player } = arena(c);
    const e = sim(spawnTestEnemy(world, 'amtak', 150, 0));
    e.maxHp = e.hp = 1e9;
    const hits: number[] = [];
    let tell = 0;
    let seen = 0;
    let last = player.hp;
    runTicks(world, ticks(secs), undefined, () => {
      if (e.state === ST_WINDUP) seen += DT;
      const d = last - player.hp;
      if (d > 0.5) {
        hits.push(Math.round(d * 100) / 100);
        if (hits.length === 1) tell = seen;
      }
      last = player.hp;
      return false;
    });
    return { hits, tell };
  }

  it('솥뚜껑: 암탉이 전조 뒤에 쪼는 한 방 한 방이 단계만큼 덜 아프다', () => {
    const [pre, three] = pair('sotttukkeong', 3);
    const a = brawl(pre, 8);
    const b = brawl(three, 8);
    expect(a.hits.length).toBeGreaterThanOrEqual(2);
    expect(a.tell).toBeGreaterThanOrEqual(0.35);
    expect(b.hits.length).toBe(a.hits.length);
    for (let i = 0; i < a.hits.length; i++) expect(b.hits[i]).toBeCloseTo(Math.max(1, a.hits[i]! - 3), 1);
  });

  it('삼신상: 암탉에게 쓰러질 한 방을 맞으면 50%로 일어서고, 단계를 다 쓰면 쓰러진다', () => {
    const { world, player, log } = arena(cfg({ samsinsang: 1 }));
    const flock = [0, 1, 2].map((i) => sim(spawnTestEnemy(world, 'amtak', 120, -40 + 40 * i)));
    for (const e of flock) e.maxHp = e.hp = 1e9;
    player.hp = 2;
    runTicks(world, ticks(6), undefined, () => log.revives > 0);
    expect(log.revives).toBe(1);
    expect(player.downed).toBe(false);
    expect(player.hp).toBeGreaterThan(player.maxHp * REVIVE_SHARE - 1);
    expect(player.hp).toBeLessThanOrEqual(player.maxHp * REVIVE_SHARE + 0.1);
    // 일어선 2초는 둘러싸여도 맞지 않는다
    const hp = player.hp;
    runTicks(world, ticks(1.9));
    expect(player.hp).toBeGreaterThanOrEqual(hp);
    player.hp = 2;
    runTicks(world, ticks(10), undefined, () => player.downed);
    expect(player.downed).toBe(true);
    expect(log.revives).toBe(1);
  });
});

describe('살림 32 · 변덕 · 깊이와 맞물릴 때', () => {
  /** 그 변덕을 켠 판의 보정 */
  const whim = (...ids: string[]): RunMods => {
    const mods = baseRunMods();
    for (const id of ids) Mutators.get(id).apply(mods);
    return mods;
  };

  it('한 우물 · 사랑방: 재주 칸 1 이 2 가 된다', () => {
    const slots = (c: RunConfig): number => skillSlots(arena(c, { mods: whim('hanumul') }).player);
    const [pre, one] = pair('sarangbang', 1);
    expect(slots(pre)).toBe(BASE_SKILL_SLOTS - 3);
    expect(slots(one)).toBe(BASE_SKILL_SLOTS - 2);
  });

  it('묶인 발목 · 뒷문: 회피는 그래도 0 이다', () => {
    const [pre, gate] = pair('dwitmun', 1);
    expect(arena(gate, { mods: whim('mukkinbalmok') }).player.dashMax).toBe(0);
    expect(arena(pre, { mods: whim('mukkinbalmok') }).player.dashMax).toBe(0);
  });

  it('깊이 11 · 대님: 더디게 차던 회피가 4단계만큼 덜 더디다 (1.6 → 1.52)', () => {
    const recharge = (c: RunConfig, mods: RunMods): number => {
      const { world, player } = arena(c, { mods });
      const full = player.dashCharges;
      runTicks(world, 1, { dash: true });
      return runTicks(world, ticks(10), undefined, () => player.dashCharges === full);
    };
    const [pre, four] = pair('daenim', 4);
    const slow = recharge(pre, whim('gipi11'));
    expect(slow / recharge(pre, baseRunMods())).toBeCloseTo(1.6, 1);
    expect(recharge(four, whim('gipi11')) / slow).toBeCloseTo(1.52 / 1.6, 1);
  });

  it('굶는 밤 · 약수터 · 삼신상: 약수터는 차지 않고, 삼신상은 그대로 50%로 일으킨다', () => {
    const { world, player, log } = arena(cfg({ yaksuteo: 6, samsinsang: 1 }), { mods: whim('gulmeunbam') });
    player.hp = 50;
    runTicks(world, ticks(5));
    expect(player.hp).toBe(50);
    blow(world, player, 1e4);
    expect(log.revives).toBe(1);
    expect(player.hp).toBeCloseTo(player.maxHp * REVIVE_SHARE, 6);
  });

  it('무거운 전대 · 곗돈: 갑절로 주운 엽전까지 셈해 장 이자가 붙는다', () => {
    const purse = (c: RunConfig): RunConfig => ({ ...c, whims: ['mugeounjeondae'] });
    const [plain, owned, node] = twin('shop', purse(cfg(before('gyetdon'))), purse(cfg({ ...before('gyetdon'), gyetdon: 2 })), 'u-sallim/purse');
    expect(owned.mods.coins).toBe(2);
    const held = owned.world.players[0]!.coins;
    // 같은 씨앗 · 같은 길이라 지갑도 같다. 쌈짓돈 50 에 싸움에서 갑절로 주운 엽전이 얹혀 있다
    expect(plain.world.players[0]!.coins).toBe(held);
    expect(held).toBeGreaterThan(50);
    for (const run of [plain, owned]) expect(run.pickNode(node.id)).toBe(true);
    const a = plain.offer;
    const b = owned.offer;
    if (a?.kind !== 'shop' || b?.kind !== 'shop') throw new Error('장이 아니다');
    const want = Math.min(Math.floor(held * 0.2), 30);
    expect(want).toBeGreaterThan(0);
    expect(a.gains).toBeUndefined();
    expect(b.gains).toEqual([{ type: 'coins', n: want }]);
    expect(owned.world.players[0]!.coins).toBe(held + want);
  });
});
