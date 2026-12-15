import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_BONUS_EVERY,
  ACCOUNT_NEED_CAP,
  ACCOUNT_XP_MAX,
  ACCOUNT_XP_PER_HOUR,
  accountGainAt,
  accountLevelAt,
  accountLevelInfo,
  accountModsAt,
  accountNeed,
  accountXpAt,
  mergeMods,
} from '@/meta';
import { accountTotalsAt } from '@/meta/account';
import type { StatMod } from '@/sim/types';
import { rig } from './fixtures';

const levelAtHours = (h: number): number => accountLevelAt(h * ACCOUNT_XP_PER_HOUR);
const stat = (mods: StatMod[], id: string): StatMod | undefined => mods.find((m) => m.stat === id);

describe('밤눈 곡선', () => {
  it('한 시간에 900 쌓인다고 본다', () => {
    expect(ACCOUNT_XP_PER_HOUR).toBe(900);
  });

  it('첫 한 시간 안에 5단계에 닿는다', () => {
    expect(levelAtHours(1)).toBeGreaterThanOrEqual(5);
    expect(levelAtHours(1)).toBeLessThanOrEqual(7);
    expect(accountXpAt(5) / ACCOUNT_XP_PER_HOUR).toBeLessThan(1);
  });

  it.each([
    [20, 30],
    [100, 60],
    [400, 100],
  ])('%i시간이면 %i단계 언저리다 (±15%%)', (hours, level) => {
    const got = levelAtHours(hours);
    expect(got).toBeGreaterThanOrEqual(level * 0.85);
    expect(got).toBeLessThanOrEqual(level * 1.15);
  });

  it('그 뒤로는 5~6시간에 한 단계씩, 끝없이 오른다', () => {
    for (const level of [100, 150, 500, 5000]) {
      const hours = accountNeed(level) / ACCOUNT_XP_PER_HOUR;
      expect(hours).toBeGreaterThanOrEqual(5);
      expect(hours).toBeLessThanOrEqual(6);
    }
    const perHour = (levelAtHours(1000) - levelAtHours(400)) / 600;
    expect(perHour).toBeGreaterThanOrEqual(1 / 6 - 0.01);
    expect(perHour).toBeLessThanOrEqual(1 / 5);
    expect(levelAtHours(10000)).toBeGreaterThan(levelAtHours(1000));
  });

  it('한 단계에 드는 양은 줄어들지 않고, 끝이 있다', () => {
    for (let l = 1; l < 400; l++) {
      expect(accountNeed(l + 1)).toBeGreaterThanOrEqual(accountNeed(l));
      expect(accountNeed(l)).toBeLessThanOrEqual(ACCOUNT_NEED_CAP);
    }
  });

  it('누적량과 단계가 서로 맞물린다', () => {
    expect(accountLevelAt(0)).toBe(1);
    for (let l = 2; l <= 300; l++) {
      const at = accountXpAt(l);
      expect(at - accountXpAt(l - 1)).toBe(accountNeed(l - 1));
      expect(accountLevelAt(at)).toBe(l);
      expect(accountLevelAt(at - 1)).toBe(l - 1);
    }
  });

  it('망가진 값이 들어와도 멈추지 않는다', () => {
    expect(accountLevelAt(Infinity)).toBe(1);
    expect(accountLevelAt(1e300)).toBe(accountLevelAt(ACCOUNT_XP_MAX));
    expect(accountLevelAt(ACCOUNT_XP_MAX)).toBeGreaterThan(100_000);
    const started = Date.now();
    expect(accountModsAt(1e15).length).toBeGreaterThan(5);
    expect(accountGainAt(Number.NaN).mods).toEqual([]);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('단계 안에서 쌓인 양과 필요한 양을 알려 준다', () => {
    const xp = accountXpAt(12) + 37;
    expect(accountLevelInfo(xp)).toEqual({ level: 12, into: 37, need: accountNeed(12) });
    expect(accountLevelInfo(-5)).toEqual({ level: 1, into: 0, need: accountNeed(1) });
    expect(accountLevelInfo(Number.NaN).level).toBe(1);
  });
});

describe('밤눈이 주는 것', () => {
  it('1단계는 아무것도 주지 않는다', () => {
    expect(accountModsAt(1)).toEqual([]);
    expect(accountModsAt(0)).toEqual([]);
  });

  it('단계마다 피해·체력·걸음·낟알이 차례로 오른다', () => {
    expect(accountGainAt(2).mods).toEqual([{ stat: 'damage', pct: 0.006 }]);
    expect(accountGainAt(3).mods).toEqual([{ stat: 'maxHp', add: 2 }]);
    expect(accountGainAt(4).mods).toEqual([{ stat: 'moveSpeed', pct: 0.004 }]);
    expect(accountGainAt(6).mods).toEqual([{ stat: 'damage', pct: 0.006 }]);
    expect(accountGainAt(5).mods).toContainEqual({ stat: 'xpGain', pct: 0.005 });
  });

  it('다섯 단계마다 덤이 붙는다: 10에 다시 뽑기, 20에 치우기', () => {
    for (let l = 2; l <= 200; l++) {
      expect(accountGainAt(l).mods.length).toBe(l % ACCOUNT_BONUS_EVERY === 0 ? 2 : 1);
    }
    expect(accountGainAt(5).mods).toContainEqual({ stat: 'pickupRadius', add: 5 });
    expect(accountGainAt(10).mods).toContainEqual({ stat: 'rerolls', add: 1 });
    expect(accountGainAt(20).mods).toContainEqual({ stat: 'banishes', add: 1 });
  });

  it('쌓인 보정치는 단계마다 붙은 것의 합이다', () => {
    for (const level of [2, 10, 37, 100, 260]) {
      const steps: StatMod[] = [];
      for (let l = 2; l <= level; l++) steps.push(...accountGainAt(l).mods);
      const byStat = (mods: StatMod[]): StatMod[] => [...mods].sort((a, b) => a.stat.localeCompare(b.stat));
      expect(byStat(mergeMods(steps))).toEqual(byStat(accountModsAt(level)));
    }
  });

  it('걸음은 +12%, 낟알은 +30%, 다시 뽑기와 치우기는 3번에서 멈춘다', () => {
    const far = accountModsAt(3000);
    expect(stat(far, 'moveSpeed')?.pct).toBe(0.12);
    expect(stat(far, 'xpGain')?.pct).toBe(0.3);
    expect(stat(far, 'rerolls')?.add).toBe(3);
    expect(stat(far, 'banishes')?.add).toBe(3);
    expect(stat(far, 'pickupRadius')?.add).toBe(40);
    expect(stat(far, 'coinGain')?.pct).toBe(0.3);
    for (let l = 2; l <= 400; l += 7) {
      const mods = accountModsAt(l);
      expect(stat(mods, 'moveSpeed')?.pct ?? 0).toBeLessThanOrEqual(0.12);
      expect(stat(mods, 'xpGain')?.pct ?? 0).toBeLessThanOrEqual(0.3);
    }
  });

  it('피해와 체력은 끝없이 자란다. 작게, 꾸준히', () => {
    let prevDamage = 0;
    let prevHp = 0;
    for (const level of [10, 30, 60, 100, 200, 400, 800]) {
      const mods = accountModsAt(level);
      const damage = stat(mods, 'damage')?.pct ?? 0;
      const hp = stat(mods, 'maxHp')?.add ?? 0;
      expect(damage).toBeGreaterThan(prevDamage);
      expect(hp).toBeGreaterThan(prevHp);
      prevDamage = damage;
      prevHp = hp;
    }
    // 백 단계(약 350시간)에 피해 +15%, 체력 +50
    expect(stat(accountModsAt(100), 'damage')?.pct).toBe(0.15);
    expect(stat(accountModsAt(100), 'maxHp')?.add).toBe(50);
  });

  it('다음 단계 한 줄은 짧고, 이야기꾼의 말투다', () => {
    for (let l = 2; l <= 700; l++) {
      const lines = accountGainAt(l).lines;
      const line = lines.map((t) => t.ko).join(' ');
      expect([...line].length, `${l}: ${line}`).toBeLessThanOrEqual(34);
      for (const t of lines) {
        expect(t.ko, `${l}`).toMatch(/다\.$/);
        expect(t.ko).not.toMatch(/[!…—]|버프|스택|쿨타임|HP|당신/);
        expect(t.en).toBeTruthy();
      }
    }
  });

  it('같은 것이 한 단계에 두 번 오르면 한 줄로 합친다', () => {
    // 덤이 전부 찬 뒤에는 체력이 덤으로 나온다. 줄기의 체력과 같은 단계에 겹치는 곳을 찾는다
    let merged = 0;
    for (let l = 400; l <= 800; l += ACCOUNT_BONUS_EVERY) {
      const gain = accountGainAt(l);
      if (gain.mods.length === 1 && gain.mods[0]!.stat === 'maxHp') {
        expect(gain.mods[0]!.add).toBe(6);
        expect(gain.lines.map((t) => t.ko)).toEqual(['체력이 6 는다.']);
        merged++;
      }
    }
    expect(merged).toBeGreaterThan(0);
  });
});

describe('지금까지 는 것 (굴의 밤눈 풍선)', () => {
  it('1단계는 빈 목록, 2단계는 그 단계에 는 것 하나', () => {
    expect(accountTotalsAt(1)).toEqual([]);
    expect(accountTotalsAt(2).map((t) => t.ko)).toEqual(accountGainAt(2).lines.map((t) => t.ko));
  });

  it('같은 것은 한 줄로 합치고, 보정치에 든 것만 말한다', () => {
    for (const level of [10, 25, 60]) {
      const lines = accountTotalsAt(level).map((t) => t.ko);
      const stats = new Set(accountModsAt(level).map((m) => m.stat));
      expect(lines.length).toBeGreaterThan(1);
      expect(lines.length).toBeLessThanOrEqual(stats.size);
      expect(new Set(lines).size).toBe(lines.length);
      for (const l of lines) expect(l.length).toBeLessThanOrEqual(34);
    }
    // 가장 자주 오른 것(피해)이 맨 앞
    expect(accountTotalsAt(25)[0]!.ko).toMatch(/^피해가/);
  });
});

describe('meta 의 밤눈', () => {
  it('지금 단계의 보정치와 다음 단계 한 줄을 내준다', () => {
    const { meta } = rig();
    expect(meta.accountInfo()).toEqual({ level: 1, into: 0, need: accountNeed(1) });
    expect(meta.accountMods()).toEqual([]);
    expect(meta.accountNextPerk()).toBe('피해가 0.6% 는다.');
    expect(meta.accountMods(10)).toEqual(accountModsAt(10));
    expect(meta.accountGainLines(10)).toEqual(['피해가 0.6% 는다.', '다시 뽑기가 1번 는다.']);
  });
});
