/**
 * 깊이 자체의 몫 (scaling.ts DEPTH_*, 조율 4차): 걸음 위에 깊이마다 매끈하게 얹는 닭 · 우두머리의 체력과 피해.
 * 깊이 0 은 그대로, 초경 · 이경은 타지 않고, 싸움의 배율에만 들어가 우는 닭 · 패의 고정 수치 · 호위 무리는 따라가지 않는다.
 */
import './_defs';
import { describe, expect, it } from 'vitest';
import {
  chickenHpMul,
  combatSpec,
  crowCutDepth,
  crowerHpMul,
  DEPTH_ACT_SHARE,
  DEPTH_BOSS_BACK,
  DEPTH_BOSS_STEP,
  DEPTH_DAMAGE_STEP,
  DEPTH_BACK,
  DEPTH_BACK_FROM,
  DEPTH_FRONT,
  DEPTH_FRONT_FADE,
  DEPTH_HP_STEP,
  depthBossHpMul,
  depthDamageMul,
  depthHpMul,
  pilotStep,
} from '@/sim/run';
import type { FightOrder } from '@/sim/run';
import { baseRunMods } from '@/sim/mods';
import { config, Run, winFight } from './_defs';

const mods = baseRunMods();
const order = (over: Partial<FightOrder> = {}): FightOrder => ({
  seed: 'deep',
  serial: 0,
  biomeId: 'any',
  act: 1,
  nodeIndex: 2,
  nodeId: 5,
  kind: 'fight',
  objective: 'purge',
  mods,
  players: 1,
  depth: 0,
  ...over,
});
const BOSS = { kind: 'boss', objective: 'boss', bossId: 'b', nodeIndex: 7 } as const;

describe('깊이 몫의 꼴', () => {
  it('깊이 0 은 어느 경에서나 1 이다: 깊이 0 의 싸움은 몫이 생기기 전과 같다', () => {
    for (let act = 1; act <= 8; act++) {
      expect(depthHpMul(0, act)).toBe(1);
      expect(depthBossHpMul(0, act)).toBe(1);
      expect(depthDamageMul(0, act)).toBe(1);
      for (const kind of [{}, BOSS]) {
        expect(combatSpec(order({ act, ...kind, difficulty: 0 }))).toEqual(combatSpec(order({ act, ...kind })));
      }
    }
  });

  it('초경 · 이경은 타지 않는다: 깊이 20 의 초경 · 이경 싸움은 걸음만 다르다 (진 판이 앞 경으로 옮겨 가지 않게)', () => {
    expect(DEPTH_ACT_SHARE[0]).toBe(0);
    expect(DEPTH_ACT_SHARE[1]).toBe(0);
    for (const act of [1, 2]) {
      for (const kind of [{}, BOSS]) expect(combatSpec(order({ act, ...kind, difficulty: 20 }))).toEqual(combatSpec(order({ act, ...kind })));
    }
  });

  it('경의 몫은 뒤 경일수록 크고, 사경 · 오경 · 끝없는 밤은 다 탄다', () => {
    for (let i = 1; i < DEPTH_ACT_SHARE.length; i++) expect(DEPTH_ACT_SHARE[i]).toBeGreaterThanOrEqual(DEPTH_ACT_SHARE[i - 1]);
    expect(DEPTH_ACT_SHARE[3]).toBe(1);
    expect(DEPTH_ACT_SHARE[4]).toBe(1);
    expect(depthHpMul(20, 7)).toBe(depthHpMul(20, 5));
  });

  it('깊이를 따라 오르기만 하고, 깊이 20 에서 멈춘다', () => {
    expect(DEPTH_HP_STEP).toBeGreaterThan(0);
    expect(DEPTH_BOSS_STEP).toBeGreaterThan(0);
    expect(DEPTH_DAMAGE_STEP).toBeGreaterThanOrEqual(0);
    for (let act = 3; act <= 5; act++) {
      for (let d = 0; d < 20; d++) {
        expect(depthHpMul(d + 1, act)).toBeGreaterThan(depthHpMul(d, act));
        expect(depthBossHpMul(d + 1, act)).toBeGreaterThan(depthBossHpMul(d, act));
        expect(depthDamageMul(d + 1, act)).toBeGreaterThanOrEqual(depthDamageMul(d, act));
      }
      expect(depthHpMul(25, act)).toBe(depthHpMul(20, act));
    }
    // 피해는 체력보다 순하게 탄다
    for (let d = 1; d <= 20; d++) expect(depthDamageMul(d, 5)).toBeLessThan(depthHpMul(d, 5));
  });

  it('앞 몫은 걸음이 약한 깊이 1–5 에서 먼저 물고 멈추며, 뒷 몫은 깊이 10 부터 깊이마다 같은 걸음이다', () => {
    expect(DEPTH_FRONT).toBeGreaterThan(0);
    expect(DEPTH_FRONT_FADE).toBeGreaterThan(0);
    expect(DEPTH_BACK).toBeGreaterThan(0);
    /** 오경에서 걸리는 걸음 수 */
    const steps = (d: number): number => Math.log(depthHpMul(d, 5)) / Math.log(1 + DEPTH_HP_STEP);
    expect(steps(0)).toBe(0);
    expect(steps(2)).toBeGreaterThan(4.5);
    expect(steps(5)).toBeGreaterThan(6);
    expect(steps(DEPTH_BACK_FROM)).toBeLessThan(DEPTH_FRONT);
    expect(steps(DEPTH_BACK_FROM) - steps(5)).toBeLessThan(0.5);
    for (let d = DEPTH_BACK_FROM + 1; d <= 20; d++) expect(steps(d) - steps(d - 1)).toBeCloseTo(DEPTH_BACK, 1);
    expect(steps(20)).toBeGreaterThan(19.5);
    expect(steps(20)).toBeLessThan(21);
  });
});

describe('조율 5차에서 잰 값', () => {
  it('걸음 수와 배율 (meta.md §1 「깊이 자체의 몫」의 표와 같게)', () => {
    expect(DEPTH_ACT_SHARE).toEqual([0, 0, 0.6, 1, 1]);
    expect([DEPTH_HP_STEP, DEPTH_BOSS_STEP, DEPTH_DAMAGE_STEP]).toEqual([0.08, 0.08, 0.04]);
    expect([DEPTH_FRONT, DEPTH_FRONT_FADE, DEPTH_BACK, DEPTH_BACK_FROM, DEPTH_BOSS_BACK]).toEqual([6.5, 1, 1.35, 10, 1.6]);
    const at = (d: number): [number, number, number] => [depthHpMul(d, 5), depthBossHpMul(d, 5), depthDamageMul(d, 5)];
    const want: Array<[number, number, number, number]> = [
      [2, 1.54, 1.54, 1.22],
      [10, 1.65, 1.65, 1.26],
      [15, 2.77, 3.05, 1.53],
      [20, 4.66, 5.65, 1.8],
    ];
    for (const [d, hp, boss, dmg] of want) {
      expect(at(d)[0]).toBeCloseTo(hp, 2);
      expect(at(d)[1]).toBeCloseTo(boss, 2);
      expect(at(d)[2]).toBeCloseTo(dmg, 2);
    }
    // 깊이 10 까지는 길목 닭과 우두머리가 같고, 거기서부터 우두머리가 가파르다
    for (let d = 0; d <= 10; d++) expect(depthBossHpMul(d, 5)).toBe(depthHpMul(d, 5));
    for (let d = 11; d <= 20; d++) expect(depthBossHpMul(d, 5)).toBeGreaterThan(depthHpMul(d, 5));
    // 삼경은 걸음의 0.6
    expect(depthHpMul(20, 3)).toBeCloseTo(Math.pow(1.08, 20 * 0.6), 2);
  });
});

describe('깊이 몫이 들어가는 곳', () => {
  it('싸움의 체력 · 피해 배율에 곱해진다 (길목 닭은 depthHpMul, 우두머리 싸움은 depthBossHpMul)', () => {
    for (let act = 2; act <= 5; act++) {
      for (const d of [5, 12, 20]) {
        const plain = combatSpec(order({ act }));
        const deep = combatSpec(order({ act, difficulty: d }));
        expect(deep.hpMul / plain.hpMul).toBeCloseTo(depthHpMul(d, act), 9);
        expect(deep.damageMul / plain.damageMul).toBeCloseTo(depthDamageMul(d, act), 9);
        expect(deep.budget).toBe(plain.budget);
        const bossPlain = combatSpec(order({ act, ...BOSS }));
        const bossDeep = combatSpec(order({ act, ...BOSS, difficulty: d }));
        expect(bossDeep.hpMul / bossPlain.hpMul).toBeCloseTo(depthBossHpMul(d, act), 9);
        expect(bossDeep.damageMul / bossPlain.damageMul).toBeCloseTo(depthDamageMul(d, act), 9);
      }
    }
  });

  it('패 · 재주의 고정 수치(lv: hpMul ÷ baseHpMul)는 깊이 몫을 따라 크지 않는다', () => {
    for (let act = 1; act <= 5; act++) {
      for (const kind of [{}, BOSS]) {
        const plain = combatSpec(order({ act, ...kind }));
        const deep = combatSpec(order({ act, ...kind, difficulty: 20 }));
        expect(deep.hpMul / deep.baseHpMul!).toBeCloseTo(plain.hpMul / plain.baseHpMul!, 9);
      }
    }
  });

  it('판의 수치(RunMods)는 그대로 넘긴다: 우는 닭의 상한과 호위 무리는 깊이 몫을 타지 않는다', () => {
    const spec = combatSpec(order({ act: 5, objective: 'silence', difficulty: 20 }));
    expect(spec.mods).toBe(mods);
    expect(crowerHpMul(5, 2, spec.mods, 1)).toBe(crowerHpMul(5, 2, mods, 1));
    // 우는 닭은 싸움의 배율과 상한 가운데 낮은 쪽을 쓴다: 깊이 20 의 오경에서도 상한이 낮다
    expect(crowerHpMul(5, 2, spec.mods, 1)).toBeLessThan(spec.hpMul);
    expect(spec.hpMul).toBeCloseTo(chickenHpMul(5, 2, mods, 1) * depthHpMul(20, 5), 9);
  });
});

describe('판이 고른 깊이를 넘긴다', () => {
  /** 경 act 의 첫 싸움이 열릴 때까지 판을 돈다 (싸움은 곧바로 이긴다) */
  function firstFightOf(depth: number, act: number): Run {
    const run = Run.create(config({ seed: 'deep-scale', depth }), { seenStory: () => true });
    for (let guard = 0; guard < 4000; guard++) {
      if (run.phase === 'combat') {
        if (run.act === act) return run;
        winFight(run);
      } else if (run.phase === 'ended' || !pilotStep(run)) break;
    }
    throw new Error(`${act}경 싸움에 닿지 못했다 (${run.phase}, ${run.act}경)`);
  }

  it('초경 · 이경은 깊이 몫이 없고, 삼경부터는 그 경의 몫이 주문서에 들어간다', () => {
    for (const depth of [0, 8]) {
      for (const act of [1, 2, 3]) {
        const run = firstFightOf(depth, act);
        const spec = run.world.spec!;
        const want = spec.kind === 'boss' ? depthBossHpMul(depth, act) : depthHpMul(depth, act);
        const base = combatSpec({
          seed: 'x',
          serial: 0,
          biomeId: spec.biomeId,
          act: spec.act,
          nodeIndex: spec.nodeIndex,
          nodeId: 0,
          kind: spec.kind,
          objective: spec.objective,
          bossId: spec.bossId,
          mods: run.mods,
          players: 1,
          depth: 0,
        });
        expect(spec.hpMul / base.hpMul).toBeCloseTo(want, 9);
        expect(spec.damageMul / base.damageMul).toBeCloseTo(depthDamageMul(depth, act), 9);
        if (act <= 2) expect(spec.hpMul).toBe(base.hpMul);
        else if (depth > 0) expect(spec.hpMul).toBeGreaterThan(base.hpMul);
      }
    }
  });
});

describe('조율 5차: 깊이 몫이 덜 타는 곳', () => {
  it('숨은 우두머리(depthRoot)는 체력의 깊이 몫을 제곱근만 탄다. 피해 몫과 고정 수치의 기준은 같이 따른다', () => {
    for (const d of [0, 10, 20]) {
      const full = combatSpec(order({ act: 5, ...BOSS, difficulty: d }));
      const root = combatSpec(order({ act: 5, ...BOSS, difficulty: d, depthRoot: true }));
      expect(root.hpMul).toBeCloseTo(full.hpMul / Math.sqrt(depthBossHpMul(d, 5)), 6);
      expect(root.damageMul).toBe(full.damageMul);
      expect(root.hpMul / root.baseHpMul!).toBeCloseTo(full.hpMul / full.baseHpMul!, 9);
    }
  });

  it('우두머리 울음을 끊는 데 드는 피해는 깊이 몫을 덜고 센다 (crowCutDepth = 그 싸움의 깊이 몫)', () => {
    expect(crowCutDepth(null)).toBe(1);
    for (const act of [1, 3, 5]) {
      expect(crowCutDepth(combatSpec(order({ act, ...BOSS })))).toBeCloseTo(1, 12);
      expect(crowCutDepth(combatSpec(order({ act, ...BOSS, difficulty: 20 })))).toBeCloseTo(depthBossHpMul(20, act), 9);
    }
  });
});
