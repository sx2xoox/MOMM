import '@/content';
import { describe, expect, it } from 'vitest';
import { ALT_WEAPON_EVERY, SAVE_KEY, createMeta, freshSave, masteryXpAt } from '@/meta';
import type { StorageLike } from '@/meta';
import { Characters, Mutators, Weapons } from '@/sim/registry';
import { DEPTH_FEATHERS } from '@/sim/run';
import { departTools, extrasOpen, featherMul, resolveWeapon, signedPercent, weaponChoices, whimBounty, whimGroups } from '@/ui/logic/depart';

describe('출발 장의 셈', () => {
  it('밤을 한 번 지키기 전에는 깊이와 변덕이 닫혀 있다', () => {
    expect(extrasOpen({})).toBe(false);
    expect(extrasOpen({ runs: 12, wins: 0 })).toBe(false);
    expect(extrasOpen({ wins: 1 })).toBe(true);
    expect(extrasOpen({ wins: 40 })).toBe(true);
  });

  it('연장 고르기: 첫째는 기본 연장이고 늘 열려 있다', () => {
    const list = weaponChoices({ weapon: 'a', altWeapons: ['b', 'c'] }, ['b'], 3);
    expect(list).toEqual([
      { id: 'a', open: true, need: 0 },
      { id: 'b', open: true, need: 3 },
      { id: 'c', open: false, need: 6 },
    ]);
  });

  it('연장 고르기: 다른 연장이 없거나 겹쳐 적혀 있어도 한 번씩만 나온다', () => {
    expect(weaponChoices({ weapon: 'a' }, [], 3)).toEqual([{ id: 'a', open: true, need: 0 }]);
    const list = weaponChoices({ weapon: 'a', altWeapons: ['a', 'b', 'b'] }, [], 3);
    expect(list.map((c) => c.id)).toEqual(['a', 'b']);
  });

  it('잠긴 연장이나 모르는 연장을 골라 두었으면 기본 연장으로 돌아간다', () => {
    const list = weaponChoices({ weapon: 'a', altWeapons: ['b', 'c'] }, ['b'], 3);
    expect(resolveWeapon(list, 'b')).toBe('b');
    expect(resolveWeapon(list, 'c')).toBe('a');
    expect(resolveWeapon(list, 'zzz')).toBe('a');
    expect(resolveWeapon(list, null)).toBe('a');
    expect(resolveWeapon(list, undefined)).toBe('a');
    expect(resolveWeapon([], 'a')).toBe('');
  });

  it('변덕의 깃털 몫은 켠 것만 더한다', () => {
    const whims = [
      { id: 'w1', bounty: 0.2 },
      { id: 'w2', bounty: 0.25 },
      { id: 'w3', bounty: -0.2 },
      { id: 'w4' },
    ];
    expect(whimBounty(whims, [])).toBe(0);
    expect(whimBounty(whims, ['w1', 'w2'])).toBe(0.45);
    expect(whimBounty(whims, ['w1', 'w3'])).toBe(0);
    expect(whimBounty(whims, ['w4', 'nope'])).toBe(0);
    // 0.1 + 0.2 같은 셈이 0.30000000000000004 로 보이지 않는다
    expect(whimBounty([{ id: 'a', bounty: 0.1 }, { id: 'b', bounty: 0.2 }], ['a', 'b'])).toBe(0.3);
  });

  it('비율은 부호를 붙여 적는다', () => {
    expect(signedPercent(0.45)).toBe('+45%');
    expect(signedPercent(0)).toBe('+0%');
    expect(signedPercent(-0.2)).toBe('−20%');
    expect(signedPercent(1)).toBe('+100%');
  });

  it('숙련이 연 연장은 연장 제 잠금과 상관없이 고를 수 있다 (meta §5.3)', () => {
    const defs: Record<string, { unlock?: string }> = { a: {}, b: { unlock: 'ach.far' }, c: { unlock: 'ach.far' } };
    const list = departTools({ weapon: 'a', altWeapons: ['b', 'c', 'gone'] }, ['b', 'c'], 3, (id) => defs[id]);
    // 정의가 없는 연장은 칸에 서지 않는다
    expect(list.map((c) => [c.id, c.open, c.need])).toEqual([
      ['a', true, 0],
      ['b', true, 3],
      ['c', true, 6],
    ]);
    expect(list[1]!.def).toBe(defs.b);
  });

  it('진짜 굴: 숙련 9 의 밤손님은 세 칸을 다 든다 (잠긴 연장의 업적이 없어도)', () => {
    const shelf = new Map<string, string>();
    const storage: StorageLike = {
      getItem: (k) => shelf.get(k) ?? null,
      setItem: (k, v) => void shelf.set(k, String(v)),
      removeItem: (k) => void shelf.delete(k),
    };
    const save = freshSave(1);
    for (const c of Characters.all()) save.mastery[c.id] = { xp: masteryXpAt(9), level: 9, runs: 10, wins: 3, bestDepth: 0 };
    shelf.set(SAVE_KEY, JSON.stringify(save));
    const meta = createMeta({ storage });
    meta.load();
    let locked = 0;
    for (const c of Characters.all()) {
      const tools = departTools(c, meta.altWeaponsUnlocked(c.id), ALT_WEAPON_EVERY, (id) => Weapons.find(id));
      expect(tools.length).toBe(1 + (c.altWeapons ?? []).length);
      for (const tool of tools) {
        expect(tool.open, `${c.id} · ${tool.id}`).toBe(true);
        if (!meta.isUnlocked(tool.def)) locked++;
      }
      // 굴이 판을 세울 때도 그 연장을 그대로 들려 보낸다
      for (const tool of tools.slice(1)) {
        expect(meta.buildRunConfig({ charId: c.id, weaponId: tool.id, depth: 0, whims: [], mode: 'story', seed: 's' }).players[0]!.weaponId).toBe(tool.id);
      }
    }
    // 이 시험이 뜻이 있으려면 업적으로 잠긴 연장이 적어도 하나는 끼어 있어야 한다
    expect(locked).toBeGreaterThan(0);
  });

  it('깊이의 깃털 배율: 1 + 0.12n, 끝의 0 은 떼고 적는다', () => {
    expect(DEPTH_FEATHERS).toBe(0.12);
    expect(featherMul(0, DEPTH_FEATHERS)).toBe('1');
    expect(featherMul(1, DEPTH_FEATHERS)).toBe('1.12');
    expect(featherMul(3, DEPTH_FEATHERS)).toBe('1.36');
    expect(featherMul(5, DEPTH_FEATHERS)).toBe('1.6');
    expect(featherMul(10, DEPTH_FEATHERS)).toBe('2.2');
    expect(featherMul(20, DEPTH_FEATHERS)).toBe('3.4');
    expect(featherMul(-2, DEPTH_FEATHERS)).toBe('1');
  });
});

describe('변덕 목록의 갈래', () => {
  it('깃털 보상의 부호로 어렵게 · 다르게 · 쉽게 가르고, 빈 갈래는 뺀다', () => {
    const ws = [
      { id: 'a', bounty: 0.2 },
      { id: 'b', bounty: -0.1 },
      { id: 'c' },
      { id: 'd', bounty: 0 },
      { id: 'e', bounty: 0.05 },
    ];
    expect(whimGroups(ws).map((g) => [g.key, g.whims.map((w) => w.id).join('')])).toEqual([
      ['hard', 'ae'],
      ['side', 'cd'],
      ['easy', 'b'],
    ]);
    expect(whimGroups(ws.filter((w) => (w.bounty ?? 0) > 0)).map((g) => g.key)).toEqual(['hard']);
    expect(whimGroups([])).toEqual([]);
  });

  it('진짜 변덕 열여덟은 세 갈래에 빠짐없이 한 번씩 든다', () => {
    const all = Mutators.all().filter((m) => m.kind === 'whim');
    const groups = whimGroups(all);
    expect(groups.map((g) => g.key)).toEqual(['hard', 'side', 'easy']);
    expect(groups.flatMap((g) => g.whims.map((w) => w.id)).sort()).toEqual(all.map((w) => w.id).sort());
    for (const w of groups[0]!.whims) expect(w.bounty!).toBeGreaterThan(0);
    for (const w of groups[2]!.whims) expect(w.bounty!).toBeLessThan(0);
  });
});
