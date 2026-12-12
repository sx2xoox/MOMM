/**
 * 난이도 곡선의 손잡이가 실제 싸움에 닿는지 (scaling.ts · director.ts). 값만 박아 두는 것이 아니라, 세운 싸움에서 그 값이 나오는지 본다.
 *  - 우는 닭의 체력 상한(CROWER_HP): spawnEnemy 가 길목 배율과 견주어 낮은 쪽을 쓰고, opts.hpMul 은 그 위에 곱한다.
 *  - 호위처럼 다른 길목 몫(hpScale)으로 세운 무리: 우는 닭은 거기서도 상한에서 멈춘다(scaleFor).
 *  - 사냥 표적 · 정예 마실의 체력 몫(MARK_HP · RAID_HP)이 경마다 다르게 붙는다.
 *  - 섬멸 길목의 무리 수(경마다), 울음 끊기 길목의 첫 울음(초경은 늦고 벌어진다).
 *  - 깊이 몫(조율 4차): 주문서의 baseHpMul 에 든 몫을 정예(표적 · 마실)는 덜어 낸다.
 */
import { describe, expect, it } from 'vitest';
import { MARK_HP, RAID_AT, RAID_HP, markHp, spawnFlock } from '@/sim/director';
import { spawnEnemy } from '@/sim/enemies';
import type { SimEnemy, SimPlayer } from '@/sim/internal';
import { baseRunMods } from '@/sim/mods';
import { Affixes, Enemies } from '@/sim/registry';
import { affixHpMul, combatSpec, CROWER_HP, crowerHpMul, depthHpMul, flatBaseHp, specDepthHp } from '@/sim/run/scaling';
import { runTicks } from '@/sim/testkit';
import { DT } from '@/sim/types';
import type { Enemy, RunMods } from '@/sim/types';
import { simWorld } from './_defs';

const ticks = (s: number): number => Math.round(s / DT);
const hpOf = (id: string): number => Enemies.get(id).hp;
/** 수식어가 곱한 체력 몫 */
const affixHp = (e: Enemy): number => e.affixes.reduce((m, a) => m * (Affixes.get(a).hpMul ?? 1), 1);
const raidMods = (): RunMods => {
  const m = baseRunMods();
  m.flags.eliteRaid = true;
  return m;
};

describe('우는 닭의 체력 상한 (CROWER_HP)', () => {
  it('길목 배율이 상한보다 크면 상한을, 작으면 길목 배율을 쓰고, opts.hpMul 은 그 위에 곱한다. 울지 않는 닭은 길목 배율 그대로', () => {
    const { world } = simWorld({ spec: { act: 3, nodeIndex: 2, hpMul: 40 } });
    const cap = crowerHpMul(3, 2, baseRunMods(), 1);
    expect(cap).toBeCloseTo(CROWER_HP[2] * 1.1);
    const crier = spawnEnemy(world, 't.crier', 0, 300)!;
    expect(crier.maxHp).toBeCloseTo(hpOf('t.crier') * cap);
    const doubled = spawnEnemy(world, 't.crier', 100, 300, { hpMul: 2 })!;
    expect(doubled.maxHp).toBeCloseTo(hpOf('t.crier') * cap * 2);
    const walker = spawnEnemy(world, 't.walker', -100, 300)!;
    expect(walker.maxHp).toBeCloseTo(hpOf('t.walker') * 40);
    // 우두머리 싸움처럼 싸움의 배율이 상한보다 낮으면 그 배율
    const low = simWorld({ spec: { act: 3, nodeIndex: 2, hpMul: 2 } });
    expect(spawnEnemy(low.world, 't.crier', 0, 300)!.maxHp).toBeCloseTo(hpOf('t.crier') * 2);
  });

  it('호위처럼 다른 길목 몫(hpScale)으로 세운 무리에서도 우는 닭은 상한에서 멈추고, 다른 닭은 몫을 다 받는다', () => {
    const { world } = simWorld({ spec: { act: 3, nodeIndex: 2, hpMul: 2 } });
    const cap = crowerHpMul(3, 2, baseRunMods(), 1);
    const big = spawnFlock(world, [{ enemy: 't.crier', count: 1 }, { enemy: 't.walker', count: 2 }], 0, 300, false, 3)!;
    const crier = big.members.find((e) => e.defId === 't.crier')!;
    const walkers = big.members.filter((e) => e.defId === 't.walker');
    expect(crier.maxHp).toBeCloseTo(hpOf('t.crier') * Math.min(2 * 3, cap));
    for (const w of walkers) expect(w.maxHp).toBeCloseTo(hpOf('t.walker') * 2 * 3);
    // 몫을 곱해도 상한 아래면 그대로 곱해진다
    const small = spawnFlock(world, [{ enemy: 't.crier', count: 1 }], 300, 300, false, 1.5)!;
    expect(small.members[0].maxHp).toBeCloseTo(hpOf('t.crier') * 2 * 1.5);
  });
});

describe('정예의 체력 몫 (MARK_HP · RAID_HP)', () => {
  it('사냥 표적은 경마다 MARK_HP 를 받는다', () => {
    for (const act of [1, 4]) {
      const { world, player } = simWorld({ idle: false, spec: { objective: 'hunt', kind: 'hunt', act, budget: 6, hpMul: 10 } });
      (player as SimPlayer).iframes = 1e9;
      const mark = world.enemies[0];
      expect(mark.elite).toBe(true);
      expect(markHp(act)).toBe(MARK_HP[act - 1]);
      expect(mark.maxHp).toBeCloseTo(hpOf('t.elite') * 10 * affixHp(mark) * MARK_HP[act - 1]);
    }
    expect(MARK_HP[0]).not.toBe(MARK_HP[3]);
  });

  it('정예 마실의 정예는 경마다 RAID_HP 를 받는다 (사경은 초경보다 질기다)', () => {
    const seen: number[] = [];
    for (const act of [1, 4]) {
      const { world, player } = simWorld({ idle: false, spec: { objective: 'survive', kind: 'fight', act, nodeIndex: 2, hpMul: 10, mods: raidMods() } });
      (player as SimPlayer).iframes = 1e9;
      const total = world.director!.surviveT;
      runTicks(world, ticks(total * RAID_AT) + 2);
      const raid = world.enemies.find((e) => e.defId === 't.elite') as SimEnemy | undefined;
      expect(raid).toBeDefined();
      expect(markHp(act, true)).toBe(RAID_HP[act - 1]);
      expect(raid!.maxHp).toBeCloseTo(hpOf('t.elite') * 10 * affixHp(raid!) * RAID_HP[act - 1]);
      seen.push(raid!.maxHp / affixHp(raid!));
    }
    expect(seen[1]).toBeGreaterThan(seen[0]);
  });
});

/** 깊이 몫 share 를 탄 닭에 붙은 체력 수식어의 곱 (깊이 몫에 더한다: scaling.ts affixHpMul) */
const affixHpAt = (e: Enemy, share: number): number => e.affixes.reduce((m, a) => m * affixHpMul(Affixes.get(a).hpMul ?? 1, share), 1);

describe('깊이 몫과 정예 · 체력 수식어 (specDepthHp, affixHpMul)', () => {
  it('주문서의 깊이 몫은 baseHpMul ÷ flatBaseHp 이고, 기준 배율이 없는 시험용 싸움터는 1 이다', () => {
    const order = { seed: 'k', serial: 0, biomeId: 'any', nodeIndex: 3, nodeId: 1, objective: 'hunt' as const, kind: 'hunt' as const, mods: baseRunMods(), players: 1, depth: 0 };
    for (const act of [1, 3, 5]) {
      expect(specDepthHp(combatSpec({ ...order, act }))).toBeCloseTo(1, 12);
      expect(specDepthHp(combatSpec({ ...order, act, difficulty: 20 }))).toBeCloseTo(depthHpMul(20, act), 12);
    }
    expect(specDepthHp(combatSpec({ ...order, act: 4, difficulty: 20 }))).toBeGreaterThan(1.5);
    expect(specDepthHp({ ...combatSpec({ ...order, act: 4 }), baseHpMul: undefined })).toBe(1);
  });

  it('체력 수식어는 깊이 몫에 더한다: 깊이 0 은 그대로, 몫 D 위의 ×h 는 D + (h − 1)', () => {
    for (const h of [1.5, 1.7]) {
      expect(affixHpMul(h, 1)).toBe(h);
      for (const d of [1.3, 2.5, 4.66]) {
        expect(d * affixHpMul(h, d)).toBeCloseTo(d + h - 1, 12);
        expect(affixHpMul(h, d)).toBeGreaterThan(1);
      }
    }
  });

  it('사냥 표적은 깊이 몫의 제곱근을 탄다(수식어 체력은 그 몫에 더한다). 마실 정예는 타지 않는다: 깊이 20 의 마실 정예는 깊이 0 과 체력이 같다', () => {
    const deep = depthHpMul(20, 4);
    const base = flatBaseHp(4, false);
    for (const share of [1, deep]) {
      const { world, player } = simWorld({ idle: false, spec: { objective: 'hunt', kind: 'hunt', act: 4, budget: 6, hpMul: 10 * share, baseHpMul: base * share } });
      (player as SimPlayer).iframes = 1e9;
      const mark = world.enemies[0];
      const root = Math.sqrt(share);
      expect(mark.maxHp).toBeCloseTo(hpOf('t.elite') * 10 * root * affixHpAt(mark, root) * MARK_HP[3]);
      // 무리의 다른 닭은 몫을 다 탄다
      const other = world.enemies.find((e) => e !== mark && !e.elite && e.affixes.length === 0);
      if (other !== undefined) expect(other.maxHp).toBeCloseTo(Enemies.get(other.defId).hp * 10 * share);
    }
    for (const share of [1, deep]) {
      const { world, player } = simWorld({ idle: false, spec: { objective: 'survive', kind: 'fight', act: 4, nodeIndex: 2, hpMul: 10 * share, baseHpMul: base * share, mods: raidMods() } });
      (player as SimPlayer).iframes = 1e9;
      runTicks(world, ticks(world.director!.surviveT * RAID_AT) + 2);
      const raid = world.enemies.find((e) => e.defId === 't.elite')!;
      expect(raid.maxHp).toBeCloseTo(hpOf('t.elite') * 10 * affixHp(raid) * RAID_HP[3]);
    }
  });
});

describe('길목의 박자', () => {
  it('섬멸 길목의 무리 수는 경마다 4 · 5 · 6 · 8 · 10, 끝없는 밤은 오경 값', () => {
    const got = [1, 2, 3, 4, 5, 6].map((act) => simWorld({ idle: false, spec: { objective: 'purge', act, budget: 6 } }).world.combat.goal);
    expect(got).toEqual([4, 5, 6, 8, 10, 10]);
  });

  it('울음 끊기 길목: 초경은 첫 울음이 4초, 그 뒤 3.5초마다. 이경부터는 2.5초, 2.2초마다', () => {
    const firstCrows = (act: number): number[] => {
      const { world } = simWorld({ idle: false, spec: { objective: 'silence', act, budget: 6, biomeId: 't.criers' } });
      const criers = world.enemies.filter((e) => (e as SimEnemy).crier) as SimEnemy[];
      return criers.map((c) => c.cds[c.attacks!.findIndex((a) => a.kind === 'crow')]);
    };
    const one = firstCrows(1);
    expect(one.length).toBeGreaterThanOrEqual(3);
    one.forEach((t, i) => expect(t).toBeCloseTo(4 + 3.5 * i));
    const two = firstCrows(2);
    two.forEach((t, i) => expect(t).toBeCloseTo(2.5 + 2.2 * i));
  });
});
