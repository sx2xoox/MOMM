/** 스탯 셈과 구성(패·족보·재주·연장) 연산 */
import { describe, expect, it } from 'vitest';
import {
  awakenSkill,
  awakenWeapon,
  canAwaken,
  cardCount,
  cardStacks,
  findSkill,
  giveCard,
  giveSkill,
  removeCard,
  removeSkill,
  restoreBuild,
  skillSlots,
  Stats,
  STAT_IDS,
  swapWeapon,
  upgradeSkill,
  upgradeWeapon,
} from '@/sim';
import { BASE_STATS } from '@/sim/types';
import { runTicks } from '@/sim/testkit';
import { simWorld, trace } from './_defs';

describe('스탯', () => {
  it('기본값은 BASE_STATS 그대로다', () => {
    const s = new Stats();
    for (const id of STAT_IDS) expect(s.get(id)).toBe(BASE_STATS[id]);
  });

  it('최종값 = (기본 + Σadd) × (1 + Σpct) × Πmult', () => {
    const s = new Stats();
    s.setMods('a', [
      { stat: 'maxHp', add: 20 },
      { stat: 'maxHp', pct: 0.1 },
    ]);
    s.setMods('b', [
      { stat: 'maxHp', add: 30, pct: 0.4 },
      { stat: 'maxHp', mult: 2 },
      { stat: 'maxHp', mult: 0.5 },
    ]);
    // (100 + 50) × (1 + 0.5) × (2 × 0.5)
    expect(s.get('maxHp')).toBeCloseTo(225, 10);
    expect(s.get('damage')).toBe(1);
  });

  it('같은 출처로 다시 넣으면 덮어쓰고, 지우면 돌아온다', () => {
    const s = new Stats();
    s.setMods('card:x', [{ stat: 'damage', pct: 0.5 }]);
    expect(s.get('damage')).toBeCloseTo(1.5);
    s.setMods('card:x', [{ stat: 'damage', pct: 0.2 }]);
    expect(s.get('damage')).toBeCloseTo(1.2);
    s.clearMods('card:x');
    expect(s.get('damage')).toBe(1);
    s.setMods('card:x', [{ stat: 'damage', pct: 0.2 }]);
    s.setMods('card:x', []);
    expect(s.get('damage')).toBe(1);
  });

  it('기본값을 덮어쓸 수 있고, 바뀔 때마다 rev 가 오른다', () => {
    const s = new Stats();
    const r0 = s.rev;
    s.setBase('moveSpeed', 220);
    expect(s.get('moveSpeed')).toBe(220);
    expect(s.rev).toBeGreaterThan(r0);
    const r1 = s.rev;
    s.setBase('moveSpeed', 220);
    expect(s.rev).toBe(r1);
    s.setMods('x', [{ stat: 'moveSpeed', pct: 0.5 }]);
    expect(s.get('moveSpeed')).toBe(330);
    expect(() => s.setBase('nope' as never, 1)).toThrow();
  });
});

describe('구성', () => {
  it('패는 겹치고, 급에 따라 최대 장수가 있다', () => {
    const { player } = simWorld();
    expect(giveCard(player, 't.fire1')).toBe(true);
    expect(player.stats.get('damage')).toBeCloseTo(1.1);
    for (let i = 0; i < 4; i++) expect(giveCard(player, 't.fire1')).toBe(true);
    // 피(pi)는 다섯 장까지
    expect(giveCard(player, 't.fire1')).toBe(false);
    expect(cardStacks(player, 't.fire1')).toBe(5);
    expect(player.stats.get('damage')).toBeCloseTo(1.5);
    // 광(gwang)은 한 장
    expect(giveCard(player, 't.luck')).toBe(true);
    expect(giveCard(player, 't.luck')).toBe(false);
    expect(cardCount(player)).toBe(6);
  });

  it('최대 체력이 늘면 그만큼 체력도 차고, 줄면 넘치는 체력이 깎인다', () => {
    const { world, player } = simWorld();
    player.hp = 60;
    giveCard(player, 't.fire2');
    runTicks(world, 1);
    expect(player.maxHp).toBe(120);
    expect(player.hp).toBe(80);
    player.hp = 120;
    removeCard(player, 't.fire2');
    runTicks(world, 1);
    expect(player.maxHp).toBe(100);
    expect(player.hp).toBe(100);
  });

  it('같은 기운 세 장이면 족보가 서고, 깨지면 내려간다', () => {
    const { player, log } = simWorld();
    giveCard(player, 't.fire1');
    giveCard(player, 't.fire1');
    expect(player.sets).toEqual([]);
    giveCard(player, 't.fire2');
    expect(player.sets).toEqual(['t.blaze']);
    expect(player.stats.get('critChance')).toBeCloseTo(0.2);
    expect(trace.count('blaze.acquire')).toBe(1);
    expect(log.counters['set:t.blaze']).toBe(1);
    removeCard(player, 't.fire2');
    expect(player.sets).toEqual([]);
    expect(player.stats.get('critChance')).toBe(0);
    // 다시 서도 통계는 판에 한 번만
    giveCard(player, 't.fire1');
    expect(player.sets).toEqual(['t.blaze']);
    expect(log.counters['set:t.blaze']).toBe(1);
  });

  it('특정 패를 다 모으는 족보', () => {
    const { player } = simWorld();
    giveCard(player, 't.luck');
    expect(player.sets).toEqual([]);
    giveCard(player, 't.echo');
    expect(player.sets).toEqual(['t.pair']);
    expect(player.stats.get('armor')).toBe(3);
    expect(removeCard(player, 't.echo')).toBe(true);
    expect(removeCard(player, 't.echo')).toBe(false);
    expect(player.sets).toEqual([]);
  });

  it('패를 얻을 때마다 onAcquire 가 불린다', () => {
    const { player } = simWorld();
    giveCard(player, 't.echo');
    giveCard(player, 't.echo');
    expect(trace.count('echo.acquire')).toBe(2);
  });

  it('재주: 얻고, 올리고, 칸이 차면 못 얻는다', () => {
    const { player } = simWorld();
    expect(skillSlots(player)).toBe(4);
    expect(giveSkill(player, 't.pulse')).toBe(true);
    expect(giveSkill(player, 't.pulse')).toBe(false);
    expect(trace.count('pulse.enter')).toBe(1);
    for (let i = 0; i < 4; i++) expect(upgradeSkill(player, 't.pulse')).toBe(true);
    expect(upgradeSkill(player, 't.pulse')).toBe(false);
    expect(findSkill(player, 't.pulse')?.level).toBe(5);
    expect(upgradeSkill(player, 't.aura')).toBe(false);
    player.stats.setMods('test', [{ stat: 'skillSlots', add: -3 }]);
    expect(skillSlots(player)).toBe(1);
    expect(giveSkill(player, 't.aura')).toBe(false);
    expect(removeSkill(player, 't.pulse')).toBe(true);
    expect(giveSkill(player, 't.aura')).toBe(true);
  });

  it('연장: 다섯 단계까지 오르고, 5단계 + 패가 있어야 각성한다', () => {
    const { player } = simWorld();
    expect(canAwaken(player, 'weapon')).toBe(false);
    for (let i = 0; i < 4; i++) expect(upgradeWeapon(player)).toBe(true);
    expect(upgradeWeapon(player)).toBe(false);
    expect(player.weapon.level).toBe(5);
    expect(awakenWeapon(player)).toBe(false);
    giveCard(player, 't.fire1');
    expect(canAwaken(player, 'weapon')).toBe(true);
    expect(awakenWeapon(player)).toBe(true);
    expect(player.weapon.awakened).toBe(true);
    expect(awakenWeapon(player)).toBe(false);

    giveSkill(player, 't.pulse');
    giveCard(player, 't.luck');
    expect(awakenSkill(player, 't.pulse')).toBe(false);
    for (let i = 0; i < 4; i++) upgradeSkill(player, 't.pulse');
    expect(awakenSkill(player, 't.pulse')).toBe(true);
  });

  it('연장을 바꿔 들면 단계는 따라오고 각성은 풀린다', () => {
    const { player } = simWorld();
    upgradeWeapon(player);
    upgradeWeapon(player);
    swapWeapon(player, 't.bow');
    expect(player.weapon.defId).toBe('t.bow');
    expect(player.weapon.level).toBe(3);
    expect(player.weapon.awakened).toBe(false);
    swapWeapon(player, 't.gun', false);
    expect(player.weapon.level).toBe(1);
  });

  it('저장해 둔 구성을 되살린다 (onAcquire 와 통계는 다시 치르지 않는다)', () => {
    const { player, log } = simWorld();
    trace.reset();
    restoreBuild(player, {
      weapon: { defId: 't.bow', level: 4, awakened: false },
      skills: [{ defId: 't.pulse', level: 3, awakened: false }],
      cards: [
        { defId: 't.fire1', stacks: 2 },
        { defId: 't.fire2', stacks: 1 },
        { defId: 't.echo', stacks: 1 },
      ],
    });
    expect(player.weapon).toMatchObject({ defId: 't.bow', level: 4, awakened: false });
    expect(findSkill(player, 't.pulse')?.level).toBe(3);
    expect(cardStacks(player, 't.fire1')).toBe(2);
    expect(player.sets).toEqual(['t.blaze']);
    expect(player.stats.get('damage')).toBeCloseTo(1.2);
    expect(player.stats.get('maxHp')).toBe(120);
    expect(trace.count('echo.acquire')).toBe(0);
    expect(trace.count('blaze.acquire')).toBe(0);
    expect(log.counters['set:t.blaze']).toBeUndefined();
  });

  it('구성은 다음 싸움으로 그대로 넘어간다', () => {
    const { world, player } = simWorld();
    giveCard(player, 't.fire1');
    giveSkill(player, 't.pulse');
    upgradeWeapon(player);
    player.hp = 37;
    world.beginCombat({ ...world.spec!, seed: 99 });
    expect(cardStacks(player, 't.fire1')).toBe(1);
    expect(findSkill(player, 't.pulse')).toBeDefined();
    expect(player.weapon.level).toBe(2);
    expect(player.hp).toBe(37);
    expect(world.time).toBe(0);
  });
});
