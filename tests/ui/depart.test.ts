import { describe, expect, it } from 'vitest';
import { extrasOpen, resolveWeapon, signedPercent, weaponChoices, whimBounty } from '@/ui/logic/depart';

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
});
