/**
 * 판의 수치: 깊이 들어갈수록 세지는가(단조), 주문서에 제대로 담기는가, 끝난 판이 굴에 남기는 양.
 */
import { describe, expect, it } from 'vitest';
import {
  accountXpFor,
  ACT_BUDGET,
  ACT_DAMAGE,
  ACT_HP,
  actBaseHp,
  actDamageMul,
  actHpMul,
  actSpeedMul,
  BOSS_DAMAGE,
  BOSS_HP,
  bossActHp,
  bossDamageMul,
  bossHpMul,
  CARD_PRICE,
  CHICKEN_HP,
  chickenActHp,
  chickenHpMul,
  combatSpec,
  CROWER_HP,
  crowerActHp,
  crowerHpMul,
  eggsFor,
  feathersFor,
  flockBudget,
  nodeFeathers,
  price,
  priceMul,
  rewardCoins,
  xpToNext,
} from '@/sim/run';
import type { FightOrder } from '@/sim/run';
import { baseRunMods } from '@/sim/mods';

const mods = baseRunMods();
const order = (over: Partial<FightOrder> = {}): FightOrder => ({
  seed: 'scale',
  serial: 0,
  biomeId: 'any',
  act: 1,
  nodeIndex: 0,
  nodeId: 0,
  kind: 'fight',
  objective: 'purge',
  mods,
  players: 1,
  depth: 0,
  ...over,
});

describe('경마다 세진다', () => {
  it('닭의 체력·피해·예산은 경을 따라 오르기만 한다 (끝없는 밤까지)', () => {
    for (let act = 1; act < 14; act++) {
      expect(actHpMul(act + 1)).toBeGreaterThan(actHpMul(act));
      expect(actDamageMul(act + 1)).toBeGreaterThan(actDamageMul(act));
      expect(actSpeedMul(act + 1)).toBeGreaterThanOrEqual(actSpeedMul(act));
      expect(bossHpMul(act + 1, mods, 1)).toBeGreaterThan(bossHpMul(act, mods, 1));
      for (let node = 0; node < 8; node++) {
        expect(flockBudget(act + 1, node, mods, 1)).toBeGreaterThan(flockBudget(act, node, mods, 1));
        expect(chickenHpMul(act + 1, node, mods, 1)).toBeGreaterThan(chickenHpMul(act, node, mods, 1));
      }
    }
  });

  it('같은 경 안에서도 길목이 뒤일수록 세진다', () => {
    for (let act = 1; act <= 8; act++) {
      for (let node = 0; node < 8; node++) {
        expect(flockBudget(act, node + 1, mods, 1)).toBeGreaterThan(flockBudget(act, node, mods, 1));
        expect(chickenHpMul(act, node + 1, mods, 1)).toBeGreaterThan(chickenHpMul(act, node, mods, 1));
      }
    }
  });

  it('다음 경의 첫 길목은 이번 경의 마지막 길목보다 무르지 않다', () => {
    for (let act = 1; act <= 8; act++) {
      expect(chickenHpMul(act + 1, 0, mods, 1)).toBeGreaterThan(chickenHpMul(act, 6, mods, 1));
    }
  });

  it('밤손님이 늘면 닭도 는다', () => {
    for (let n = 1; n < 4; n++) {
      expect(flockBudget(2, 3, mods, n + 1)).toBeGreaterThan(flockBudget(2, 3, mods, n));
      expect(chickenHpMul(2, 3, mods, n + 1)).toBeGreaterThan(chickenHpMul(2, 3, mods, n));
      expect(bossHpMul(2, mods, n + 1)).toBeGreaterThan(bossHpMul(2, mods, n));
      expect(xpToNext(10, n + 1)).toBeGreaterThan(xpToNext(10, n));
    }
  });

  it('약속한 값: 체력 [1, 1.7, 2.7, 4.2, 6.4], 끝없는 밤은 경마다 ×1.5, 빠르기는 1.25 에서 멈춘다', () => {
    expect([1, 2, 3, 4, 5].map(actHpMul)).toEqual([...ACT_HP]);
    expect(ACT_HP).toEqual([1, 1.7, 2.7, 4.2, 6.4]);
    expect(actHpMul(6)).toBeCloseTo(6.4 * 1.5);
    expect(actHpMul(7)).toBeCloseTo(6.4 * 2.25);
    expect(actDamageMul(1)).toBe(1);
    expect([1, 2, 3, 4, 5].map(actDamageMul)).toEqual([...ACT_DAMAGE]);
    expect(actDamageMul(6) - actDamageMul(5)).toBeGreaterThan(actDamageMul(5) - actDamageMul(4));
    expect(actSpeedMul(1)).toBe(1);
    expect(actSpeedMul(40)).toBe(1.25);
    expect(flockBudget(1, 0, mods, 1)).toBe(10);
    expect(flockBudget(3, 4, mods, 1)).toBe(10 + 12 + 18);
    expect(flockBudget(1, 0, mods, 3)).toBeCloseTo(18);
    expect(chickenHpMul(2, 4, mods, 1)).toBeCloseTo(CHICKEN_HP[1] * 1.2);
    expect(chickenHpMul(1, 0, mods, 2)).toBeCloseTo(CHICKEN_HP[0] * 1.55);
    expect(bossHpMul(3, mods, 2)).toBeCloseTo(2.7 * BOSS_HP[2] * 1.7);
  });

  it('조율한 값 (docs/plan/enemies.md §0 · bosses.md §0): 길목 닭의 경 배율, 우두머리 체력 · 피해 몫, 경마다 피해', () => {
    expect(CHICKEN_HP).toEqual([4, 12, 38, 110, 480]);
    expect(CROWER_HP).toEqual([1.6, 2.5, 5, 12, 24]);
    expect(ACT_DAMAGE).toEqual([1, 1.4, 2.2, 4, 6]);
    expect(BOSS_HP).toEqual([2, 2, 2, 1.6, 1.8]);
    expect(bossActHp(7)).toBe(1.8);
    expect(BOSS_DAMAGE).toEqual([1.3, 1.3, 1.15, 1.05, 0.8]);
    // 우두머리 싸움의 피해: 삼경은 처음의 1.9 × 1.3 과 같고, 사경 · 오경은 2.7 · 3.6 × 1.3 보다 20% · 3% 세다(조율 3차). 경마다 오르기만 한다
    for (const [act, was, up] of [[3, 1.9, 1.02], [4, 2.7, 1.2], [5, 3.6, 1.03]] as const) expect((ACT_DAMAGE[act - 1] * bossDamageMul(act)) / (was * 1.3)).toBeCloseTo(up, 1);
    for (let act = 1; act < 5; act++) expect(ACT_DAMAGE[act] * bossDamageMul(act + 1)).toBeGreaterThan(ACT_DAMAGE[act - 1] * bossDamageMul(act));
    // 무리 예산의 경 몫: 사경 · 오경이 가파르고, 끝없는 밤은 오경 뒤로 경마다 9
    expect(ACT_BUDGET).toEqual([0, 9, 18, 29, 42]);
    for (let act = 1; act <= 5; act++) expect(flockBudget(act, 0, mods, 1)).toBe(10 + ACT_BUDGET[act - 1]);
    expect(flockBudget(7, 2, mods, 1)).toBe(10 + 6 + 42 + 18);
    // 길목 닭은 경마다 가파르게, 끝없는 밤은 오경 뒤로 ×1.5
    for (let act = 1; act < 5; act++) expect(chickenActHp(act + 1)).toBeGreaterThan(chickenActHp(act));
    expect(chickenActHp(6)).toBeCloseTo(CHICKEN_HP[4] * 1.5);
    // 우는 닭의 상한: 경마다 자라되 길목 닭보다 낮고, 길목 · 깊이 · 인원 몫은 같이 탄다
    for (let act = 1; act <= 6; act++) expect(crowerActHp(act)).toBeLessThan(chickenActHp(act));
    for (let act = 1; act < 5; act++) expect(crowerActHp(act + 1)).toBeGreaterThan(crowerActHp(act));
    expect(crowerHpMul(2, 4, { ...mods, enemyHp: 1.5 }, 2)).toBeCloseTo(CROWER_HP[1] * 1.2 * 1.5 * 1.55);
    // 패의 lv 가 나누는 기본 배율: 깊이 0 · 혼자면 주문서의 hpMul 과 같다 (길목 0)
    for (let act = 1; act <= 5; act++) {
      expect(actBaseHp(act, false)).toBeCloseTo(chickenHpMul(act, 0, mods, 1));
      expect(actBaseHp(act, true)).toBeCloseTo(bossHpMul(act, mods, 1));
    }
    // 우두머리 싸움만 피해 몫이 더 붙는다
    expect(combatSpec(order({ kind: 'boss', objective: 'boss', act: 3 })).damageMul).toBeCloseTo(ACT_DAMAGE[2] * BOSS_DAMAGE[2]);
    expect(combatSpec(order({ act: 3 })).damageMul).toBeCloseTo(ACT_DAMAGE[2]);
  });
});

describe('싸움 주문서', () => {
  it('같은 주문이면 같은 주문서, 길목이나 차례가 다르면 씨앗이 다르다', () => {
    expect(combatSpec(order())).toEqual(combatSpec(order()));
    const seeds = new Set([
      combatSpec(order()).seed,
      combatSpec(order({ nodeId: 1 })).seed,
      combatSpec(order({ act: 2 })).seed,
      combatSpec(order({ serial: 1 })).seed,
      combatSpec(order({ seed: 'other' })).seed,
    ]);
    expect(seeds.size).toBe(5);
  });

  it('깊이·변덕의 닭 체력과 무리 수는 배율에 들어가고, 엔진이 읽는 것은 그대로 넘긴다', () => {
    const hard = { ...baseRunMods(), enemyHp: 1.5, bossHp: 2, spawnRate: 1.25, enemyDamage: 1.3 };
    const plain = combatSpec(order({ act: 2, nodeIndex: 3 }));
    const spec = combatSpec(order({ act: 2, nodeIndex: 3, mods: hard }));
    expect(spec.hpMul).toBeCloseTo(plain.hpMul * 1.5);
    expect(spec.budget).toBeCloseTo(plain.budget * 1.25);
    // 닭의 피해 배율은 엔진이 mods 에서 직접 곱한다 — 여기서 미리 곱하면 두 번 걸린다
    expect(spec.damageMul).toBe(plain.damageMul);
    expect(spec.mods).toBe(hard);
    const boss = combatSpec(order({ act: 2, nodeIndex: 7, kind: 'boss', objective: 'boss', bossId: 'b', mods: hard }));
    expect(boss.hpMul).toBeCloseTo(actHpMul(2) * BOSS_HP[1] * 2);
    expect(boss.bossId).toBe('b');
    expect(combatSpec(order({ kind: 'hunt', objective: 'hunt', eliteId: 'e' })).eliteId).toBe('e');
    expect('bossId' in plain).toBe(false);
    expect(combatSpec(order({ depth: 17 })).depth).toBe(17);
  });

  it('고정 수치의 기준 배율(baseHpMul): 패의 lv 는 닭이 설계(ACT_HP)보다 질겨진 몫만큼 따라 큰다', () => {
    const ratio = (s: ReturnType<typeof combatSpec>): number => s.hpMul / (s.baseHpMul ?? NaN);
    // 초경 · 깊이 0 · 혼자 · 길목 0 이면 패의 수치 그대로
    expect(ratio(combatSpec(order({ act: 1 })))).toBeCloseTo(1);
    expect(ratio(combatSpec(order({ act: 1, kind: 'boss', objective: 'boss', bossId: 'b' })))).toBeCloseTo(1);
    for (let act = 1; act <= 7; act++) {
      // 길목 닭: 경 곡선이 설계보다 가파른 만큼 (ACT_HP 로 나눈 CHICKEN_HP 의 자람)
      const fight = combatSpec(order({ act }));
      expect(ratio(fight)).toBeCloseTo(chickenActHp(act) / chickenActHp(1) / actHpMul(act));
      // 우두머리: BOSS_HP 의 경별 몫만큼
      const boss = combatSpec(order({ act, kind: 'boss', objective: 'boss', bossId: 'b' }));
      expect(ratio(boss)).toBeCloseTo(bossActHp(act) / bossActHp(1));
      // 깊이·변덕과 인원은 그 위에 그대로 남는다
      const hard = combatSpec(order({ act, players: 2, mods: { ...baseRunMods(), enemyHp: 1.5 } }));
      expect(ratio(hard)).toBeCloseTo(ratio(fight) * 1.5 * (1 + 0.55));
    }
  });
});

describe('낟알과 단계', () => {
  it('단계가 오를수록 더 든다', () => {
    for (let l = 1; l < 120; l++) expect(xpToNext(l + 1)).toBeGreaterThan(xpToNext(l));
    expect(xpToNext(1)).toBeLessThanOrEqual(12);
  });

  it('잰 낟알로 초경 끝 11단계쯤, 오경 끝 45단계쯤', () => {
    const levelAt = (xp: number): number => {
      let l = 1;
      for (let left = xp; left >= xpToNext(l); l++) left -= xpToNext(l);
      return l;
    };
    // 봇이 기준 콘텐츠로 경을 마칠 때까지 모은 낟알(평균): 570 · 1390 · 2690 · 4240 · 6060
    expect(levelAt(570)).toBe(11);
    expect(levelAt(1390)).toBeGreaterThanOrEqual(18);
    expect(levelAt(1390)).toBeLessThanOrEqual(20);
    expect(levelAt(2690)).toBeGreaterThanOrEqual(27);
    expect(levelAt(2690)).toBeLessThanOrEqual(29);
    expect(levelAt(6060)).toBeGreaterThanOrEqual(44);
    expect(levelAt(6060)).toBeLessThanOrEqual(46);
  });
});

describe('엽전과 값', () => {
  it('값은 경을 따라 오르고, 급이 높을수록 비싸다', () => {
    for (let act = 1; act < 10; act++) expect(priceMul(act + 1)).toBeGreaterThan(priceMul(act));
    expect(CARD_PRICE.pi).toBeLessThan(CARD_PRICE.tti);
    expect(CARD_PRICE.tti).toBeLessThan(CARD_PRICE.kkut);
    expect(CARD_PRICE.kkut).toBeLessThan(CARD_PRICE.gwang);
    expect(price(100, 1, 0, false)).toBe(100);
    expect(price(100, 1, 0.16, false)).toBe(84);
    expect(price(100, 1, 0, true)).toBe(150);
    expect(price(100, 3, 0, false)).toBe(150);
    expect(price(0.1, 1, 0, false)).toBe(1);
  });

  it('길목 보상: 싸움 < 사냥 < 우두머리, 조용한 길목은 없다', () => {
    for (let act = 1; act <= 6; act++) {
      expect(rewardCoins('fight', act)).toBeLessThan(rewardCoins('hunt', act));
      expect(rewardCoins('hunt', act)).toBeLessThan(rewardCoins('boss', act));
      expect(rewardCoins('fight', act + 1)).toBeGreaterThan(rewardCoins('fight', act));
    }
    expect(rewardCoins('shop', 3)).toBe(0);
    expect(rewardCoins('event', 3)).toBe(0);
  });
});

describe('판이 굴에 남기는 것', () => {
  const tally = { nodeFeathers: 0, bonusFeathers: 0, bossKills: 0, won: false, depth: 0, bounty: 0 };

  it('초경에서 지면 깃털 20–40, 깊이 0 에서 이기면 250–400 남짓', () => {
    // 초경의 길목 다섯을 넘기고 우두머리에게 졌다
    const early = feathersFor({ ...tally, nodeFeathers: 6 * nodeFeathers(1) });
    expect(early).toBeGreaterThanOrEqual(20);
    expect(early).toBeLessThanOrEqual(40);
    // 경마다 길목 일곱에 우두머리 하나, 끝 우두머리까지
    let nodes = 0;
    for (let act = 1; act <= 5; act++) nodes += 7 * nodeFeathers(act);
    const win = feathersFor({ ...tally, nodeFeathers: nodes + nodeFeathers(5), bossKills: 6, won: true });
    expect(win).toBeGreaterThanOrEqual(250);
    expect(win).toBeLessThanOrEqual(420);
  });

  it('깊이 하나에 +12%, 변덕의 몫이 더해지고, 주운 깃털은 그대로 붙는다', () => {
    const base = feathersFor({ ...tally, nodeFeathers: 94 });
    expect(base).toBe(100);
    expect(feathersFor({ ...tally, nodeFeathers: 94, depth: 5 })).toBe(160);
    expect(feathersFor({ ...tally, nodeFeathers: 94, bounty: 0.25 })).toBe(125);
    expect(feathersFor({ ...tally, nodeFeathers: 94, bounty: -0.2 })).toBe(80);
    expect(feathersFor({ ...tally, nodeFeathers: 94, depth: 5, bonusFeathers: 7 })).toBe(167);
    // 변덕을 아무리 유리하게 걸어도 0 아래로 가지 않는다
    expect(feathersFor({ ...tally, nodeFeathers: 94, bounty: -5 })).toBeGreaterThan(0);
    for (let d = 0; d < 20; d++) {
      expect(feathersFor({ ...tally, nodeFeathers: 94, depth: d + 1 })).toBeGreaterThan(feathersFor({ ...tally, nodeFeathers: 94, depth: d }));
    }
  });

  it('황금알: 깊이 1 부터 경의 우두머리마다 하나, 이기면 둘', () => {
    expect(eggsFor(0, 3, false, 0)).toBe(0);
    expect(eggsFor(0, 5, true, 0)).toBe(2);
    expect(eggsFor(1, 3, false, 0)).toBe(3);
    expect(eggsFor(4, 5, true, 0)).toBe(7);
    expect(eggsFor(0, 0, false, 2)).toBe(2);
  });

  it('밤눈 경험치: 4초에 1, 넘긴 경마다 40, 이기면 150', () => {
    expect(accountXpFor(0, 0, false)).toBe(0);
    expect(accountXpFor(400, 0, false)).toBe(100);
    expect(accountXpFor(400, 2, false)).toBe(180);
    expect(accountXpFor(2400, 5, true)).toBe(600 + 200 + 150);
  });
});
