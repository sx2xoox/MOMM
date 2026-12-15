import { describe, expect, it } from 'vitest';
import { accountModsAt, accountXpAt, freshSave, mergeMods, perkRank, SAVE_KEY } from '@/meta';
import type { SaveData } from '@/meta';
import type { StatMod } from '@/sim/types';
import { CLAW, FakeStorage, HIDE, POUCH, rig, THIRD_EYE } from './fixtures';

/** 깃털과 황금알을 쥐여 준 저장으로 시작한다 */
function funded(over: Partial<SaveData> = {}): ReturnType<typeof rig> {
  const storage = new FakeStorage();
  storage.data.set(SAVE_KEY, JSON.stringify({ ...freshSave(1), feathers: 1000, eggs: 5, ...over }));
  return rig({ storage });
}

const stat = (mods: StatMod[], id: string): StatMod | undefined => mods.find((m) => m.stat === id);

describe('살림 사기', () => {
  it('값을 치르고 한 단계 오른다', () => {
    const { meta } = funded();
    expect(meta.upgradeRank(HIDE.id)).toBe(0);
    expect(meta.upgradeCost(HIDE.id)).toBe(30);
    expect(meta.canBuyUpgrade(HIDE.id)).toBe(true);
    expect(meta.buyUpgrade(HIDE.id)).toBe(true);
    expect(meta.upgradeRank(HIDE.id)).toBe(1);
    expect(meta.upgradeCost(HIDE.id)).toBe(60);
    expect(meta.save.value.feathers).toBe(970);
  });

  it('깃털이 모자라면 사지 못한다', () => {
    const { meta } = funded({ feathers: 29 });
    expect(meta.canBuyUpgrade(HIDE.id)).toBe(false);
    expect(meta.buyUpgrade(HIDE.id)).toBe(false);
    expect(meta.save.value.feathers).toBe(29);
    expect(meta.upgradeRank(HIDE.id)).toBe(0);
  });

  it('황금알로 사는 것은 황금알만 본다', () => {
    const { meta } = funded({ feathers: 0, eggs: 2 });
    expect(meta.buyUpgrade(THIRD_EYE.id)).toBe(true);
    expect(meta.save.value.eggs).toBe(0);
    const poor = funded({ feathers: 9999, eggs: 1 });
    expect(poor.meta.buyUpgrade(THIRD_EYE.id)).toBe(false);
  });

  it('선행 강화를 채워야 살 수 있다', () => {
    const { meta } = funded();
    expect(meta.canBuyUpgrade(CLAW.id)).toBe(false);
    meta.buyUpgrade(HIDE.id);
    expect(meta.buyUpgrade(CLAW.id)).toBe(false);
    meta.buyUpgrade(HIDE.id);
    expect(meta.buyUpgrade(CLAW.id)).toBe(true);
  });

  it('끝 단계에서는 더 오르지 않는다', () => {
    const { meta } = funded();
    for (let i = 0; i < HIDE.maxRank; i++) expect(meta.buyUpgrade(HIDE.id)).toBe(true);
    expect(meta.upgradeRank(HIDE.id)).toBe(5);
    expect(meta.upgradeCost(HIDE.id)).toBeNull();
    expect(meta.canBuyUpgrade(HIDE.id)).toBe(false);
    expect(meta.buyUpgrade(HIDE.id)).toBe(false);
    expect(meta.save.value.feathers).toBe(1000 - (30 + 60 + 90 + 120 + 150));
  });

  it('없는 살림은 사지 못한다', () => {
    const { meta } = funded();
    expect(meta.upgradeCost('t.nothing')).toBeNull();
    expect(meta.canBuyUpgrade('t.nothing')).toBe(false);
    expect(meta.buyUpgrade('t.nothing')).toBe(false);
    expect(meta.upgradeRank('t.nothing')).toBe(0);
  });

  it('저장된 단계가 끝 단계보다 높으면 끝 단계로 본다', () => {
    const { meta } = funded({ upgrades: { [THIRD_EYE.id]: 4 } });
    expect(meta.upgradeRank(THIRD_EYE.id)).toBe(1);
    expect(meta.upgradeCost(THIRD_EYE.id)).toBeNull();
  });
});

describe('살림 되돌리기', () => {
  it('낸 깃털과 황금알이 그대로 돌아온다', () => {
    const { meta } = funded();
    meta.buyUpgrade(HIDE.id);
    meta.buyUpgrade(HIDE.id);
    meta.buyUpgrade(HIDE.id);
    meta.buyUpgrade(CLAW.id);
    meta.buyUpgrade(POUCH.id);
    meta.buyUpgrade(POUCH.id);
    meta.buyUpgrade(THIRD_EYE.id);
    expect(meta.save.value.feathers).toBe(1000 - (30 + 60 + 90) - 50 - (40 + 80));
    expect(meta.save.value.eggs).toBe(3);

    meta.refundUpgrades();
    expect(meta.save.value.feathers).toBe(1000);
    expect(meta.save.value.eggs).toBe(5);
    expect(meta.save.value.upgrades).toEqual({});
    for (const def of [HIDE, CLAW, POUCH, THIRD_EYE]) expect(meta.upgradeRank(def.id)).toBe(0);

    // 되돌린 뒤 다시 사고 다시 되돌려도 남거나 모자라지 않는다
    meta.buyUpgrade(HIDE.id);
    meta.refundUpgrades();
    meta.refundUpgrades();
    expect(meta.save.value.feathers).toBe(1000);
  });

  it('값표가 바뀐 뒤에도 낸 만큼을 돌려준다 (장부)', () => {
    // 옛 값으로 100 을 내고 2단계를 산 저장. 지금 값표로는 30 + 60 = 90 이다
    const { meta } = funded({ feathers: 0, upgrades: { [HIDE.id]: 2 }, ledger: { feathers: 100, eggs: 0, play: 0 } });
    meta.refundUpgrades();
    expect(meta.save.value.feathers).toBe(100);
  });

  it('장부가 없는 저장은 지금 값표로 센다', () => {
    const { meta } = funded({ feathers: 500, eggs: 0, upgrades: { [HIDE.id]: 2, [THIRD_EYE.id]: 1 }, ledger: undefined });
    expect(meta.save.value.ledger).toBeUndefined();
    // 장부 없이 하나 더 사면, 이미 든 것까지 세어 적는다
    meta.buyUpgrade(HIDE.id);
    expect(meta.save.value.ledger).toMatchObject({ feathers: 30 + 60 + 90, eggs: 2 });
    meta.refundUpgrades();
    expect(meta.save.value.feathers).toBe(500 - 90 + 180);
    expect(meta.save.value.eggs).toBe(2);
  });

  it('되돌린 깃털은 번 것으로 치지 않는다', () => {
    const { meta } = funded();
    meta.buyUpgrade(HIDE.id);
    meta.refundUpgrades();
    expect(meta.save.value.counters['earned:feathers']).toBeUndefined();
    expect(meta.save.value.counters['max:upgrades']).toBe(1);
  });
});

describe('판에 들고 가는 것', () => {
  it('보정치 = 밤눈 + 살림 단계의 합', () => {
    const { meta } = funded({ account: { xp: accountXpAt(10), level: 10 } });
    meta.buyUpgrade(HIDE.id);
    meta.buyUpgrade(HIDE.id);
    meta.buyUpgrade(CLAW.id);
    meta.buyUpgrade(POUCH.id);
    const config = meta.buildRunConfig({ charId: 't.jok', depth: 0, whims: [], mode: 'story' });
    const mods = config.metaMods[0]!;

    const expected = mergeMods([...accountModsAt(10), ...HIDE.mods!(2), ...CLAW.mods!(1), ...POUCH.mods!(1)]);
    expect(mods).toEqual(expected);
    // 밤눈 10: 체력 +4, 피해 +1.8% · 살림: 체력 +10, 피해 +3%
    expect(stat(mods, 'maxHp')?.add).toBe(14);
    expect(stat(mods, 'damage')?.pct).toBeCloseTo(0.048, 10);
    expect(stat(mods, 'rerolls')?.add).toBe(1);
    expect(config.metaMods).toHaveLength(1);
  });

  it('특전 이름표: 1단계는 이름만, 2단계부터 단계가 붙는다', () => {
    const { meta } = funded();
    expect(meta.buildRunConfig({ charId: 't.jok', depth: 0, whims: [], mode: 'story' }).perks).toEqual([[]]);
    meta.buyUpgrade(THIRD_EYE.id);
    meta.buyUpgrade(POUCH.id);
    let perks = meta.buildRunConfig({ charId: 't.jok', depth: 0, whims: [], mode: 'story' }).perks[0]!;
    expect([...perks].sort()).toEqual(['extraChoice', 'startCard']);
    meta.buyUpgrade(POUCH.id);
    perks = meta.buildRunConfig({ charId: 't.jok', depth: 0, whims: [], mode: 'story' }).perks[0]!;
    expect([...perks].sort()).toEqual(['extraChoice', 'startCard:2']);
    expect(perkRank(perks, 'startCard')).toBe(2);
    expect(perkRank(perks, 'extraChoice')).toBe(1);
    expect(perkRank(perks, 'start')).toBe(0);
    expect(perkRank(perks, 'nothing')).toBe(0);
  });

  it('같은 스탯의 보정치는 하나로 모은다', () => {
    expect(
      mergeMods([
        { stat: 'damage', pct: 0.1 },
        { stat: 'maxHp', add: 5 },
        { stat: 'damage', pct: 0.2, add: 1 },
        { stat: 'damage', mult: 1.5 },
        { stat: 'damage', mult: 2 },
        { stat: 'armor' },
      ]),
    ).toEqual([
      { stat: 'damage', pct: 0.3, add: 1, mult: 3 },
      { stat: 'maxHp', add: 5 },
    ]);
  });
});
