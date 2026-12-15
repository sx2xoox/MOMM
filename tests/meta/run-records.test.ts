/**
 * 굴이 판 결과에서 새로 적는 것들과 변덕의 자물쇠:
 *  max:roster · max:setKinds · max:dailyStreak · lostTo:<id>, 변덕의 unlock(UNLOCKABLE 의 Mutators),
 *  오늘 밤의 변덕(어려운 것 하나 · 비킨 것 하나), 숙련 칭호의 단계.
 */
import { describe, expect, it } from 'vitest';
import { dailyStreak, dailyWhims, titleIndex, TITLE_LEVELS } from '@/meta';
import { UNLOCKABLE } from '@/meta/progress';
import { Mutators, defineAchievement, defineMutator } from '@/sim/registry';
import { FIRST_WIN, rig, result } from './fixtures';

// 변덕 견본: 어려운 것 둘(하나는 잠김) · 비킨 것 둘(하나는 잠김) · 너그러운 것 하나
const LOCK = defineAchievement({
  id: 't.lockWhim',
  name: { ko: '닭장 열쇠' },
  desc: { ko: '닭을 999마리 잡았다.' },
  goal: { counter: 'kills', gte: 999 },
});
const whim = (id: string, bounty: number, unlock?: string): void => {
  defineMutator({ id, kind: 'whim', bounty, unlock, name: { ko: id }, desc: { ko: '시험 변덕.' }, apply: () => {} });
};
whim('t.hard.open', 0.3);
whim('t.hard.shut', 0.2, LOCK.id);
whim('t.side.open', 0);
whim('t.side.shut', 0, LOCK.id);
whim('t.kind', -0.2);
/** 첫 승리로 열리는 변덕 */
whim('t.won', 0.1, FIRST_WIN.id);

const story = { mode: 'story', depth: 0 } as const;

describe('변덕의 자물쇠 (MutatorDef.unlock)', () => {
  it('변덕도 풀리는 것의 등록소에 든다: 여는 업적을 이루면 settle 이 열린 것으로 알린다', () => {
    expect(UNLOCKABLE).toContain(Mutators);
    const { meta } = rig();
    expect(meta.isUnlocked(Mutators.get('t.won'))).toBe(false);
    expect(meta.unlockedIds()).not.toContain('t.won');
    const rewards = meta.applyRunResult(result({ won: true }), story);
    expect(rewards.unlocks).toContain('t.won');
    expect(meta.unlockedIds()).toContain('t.won');
  });

  it('잠긴 변덕은 켜고 나갈 수 없다 (직접 짠 판은 묻지 않는다)', () => {
    const { meta } = rig();
    const base = { charId: 't.jok', depth: 0, whims: ['t.hard.open', 't.hard.shut', 't.side.shut', 't.deep1'] };
    expect(meta.buildRunConfig({ ...base, mode: 'story' }).whims).toEqual(['t.hard.open']);
    expect(meta.buildRunConfig({ ...base, mode: 'custom' }).whims).toEqual(['t.hard.open', 't.hard.shut', 't.side.shut']);
  });
});

describe('오늘 밤의 변덕', () => {
  it('날짜 씨앗으로 어려운 것 하나와 비킨 것 하나를 켠다. 잠긴 것도 나온다', () => {
    const hard = new Set<string>();
    const side = new Set<string>();
    for (let day = 1; day <= 40; day++) {
      const seed = `daily-2026-11-${String(day).padStart(2, '0')}`;
      const got = dailyWhims(seed);
      expect(dailyWhims(seed)).toEqual(got);
      expect(got).toHaveLength(2);
      const [a, b] = got.map((id) => Mutators.get(id));
      expect(a!.bounty).toBeGreaterThan(0);
      expect(b!.bounty ?? 0).toBe(0);
      hard.add(a!.id);
      side.add(b!.id);
    }
    // 잠긴 것도 섞여 나온다 (맛보기)
    expect(hard.has('t.hard.shut')).toBe(true);
    expect(side.has('t.side.shut')).toBe(true);
    expect([...hard, ...side]).not.toContain('t.kind');
  });

  it('오늘 밤 판은 사람이 고른 변덕 대신 그날의 변덕을 싣고, 평소 고른 것을 덮지 않는다', () => {
    const { meta } = rig();
    meta.setLast({ whims: ['t.hard.open'] });
    const config = meta.buildRunConfig({ charId: 't.jok', depth: 0, whims: ['t.kind'], mode: 'daily' });
    expect(config.whims).toEqual(dailyWhims(config.seed));
    expect(meta.save.value.last.whims).toEqual(['t.hard.open']);
  });

  it('잠긴 변덕을 켠 오늘 밤을 이겨도 그 변덕은 열리지 않는다', () => {
    const { meta } = rig();
    const seed = Array.from({ length: 60 }, (_, i) => `daily-2027-01-${String(i + 1).padStart(2, '0')}`).find((s) => dailyWhims(s).includes('t.hard.shut'))!;
    expect(seed).toBeDefined();
    const rewards = meta.applyRunResult(result({ won: true }), { mode: 'daily', depth: 0, seed });
    expect(rewards.unlocks).not.toContain('t.hard.shut');
    expect(meta.isUnlocked(Mutators.get('t.hard.shut'))).toBe(false);
  });
});

describe('굴이 적는 카운터', () => {
  it('max:roster: 한 번이라도 이겨 본 밤손님의 수', () => {
    const { meta } = rig();
    meta.applyRunResult(result({ won: false }), story);
    expect(meta.save.value.counters['max:roster']).toBeUndefined();
    meta.applyRunResult(result({ won: true }), story);
    expect(meta.save.value.counters['max:roster']).toBe(1);
    const other = result({ won: true });
    other.build = { ...other.build, charId: 't.yeou' };
    meta.applyRunResult(other, story);
    meta.applyRunResult(result({ won: true }), story);
    expect(meta.save.value.counters['max:roster']).toBe(2);
  });

  it('max:setKinds: 값이 1 이상인 set:<id> 의 가짓수', () => {
    const { meta } = rig();
    meta.applyRunResult(result({ counters: { 'set:a': 1, 'set:b': 2 } }), story);
    expect(meta.save.value.counters['max:setKinds']).toBe(2);
    meta.applyRunResult(result({ counters: { 'set:a': 1, 'set:c': 1 } }), story);
    expect(meta.save.value.counters['max:setKinds']).toBe(3);
  });

  it('lostTo:<id>: 진 판의 killedBy. 이긴 판(어미에게 져도 이긴 판)은 세지 않는다', () => {
    const { meta } = rig();
    meta.applyRunResult(result({ won: false, killedBy: 'byeongari' }), story);
    meta.applyRunResult(result({ won: false, killedBy: 'byeongari' }), story);
    meta.applyRunResult(result({ won: true, killedBy: 'eomi' }), story);
    meta.applyRunResult(result({ won: false, killedBy: null }), story);
    const c = meta.save.value.counters;
    expect(c['lostTo:byeongari']).toBe(2);
    expect(c['lostTo:eomi']).toBeUndefined();
  });

  it('max:dailyStreak: 오늘까지 하루도 빠짐없이 오늘 밤 판을 한 날의 수 (져도 센다)', () => {
    const { meta } = rig();
    const daily = (date: string, won = false): void => void meta.applyRunResult(result({ won }), { mode: 'daily', depth: 0, seed: `daily-${date}` });
    daily('2026-12-30');
    daily('2026-12-31', true);
    daily('2027-01-01');
    expect(meta.save.value.counters['max:dailyStreak']).toBe(3);
    // 같은 날 두 번은 하루다
    daily('2027-01-01');
    expect(meta.save.value.counters['max:dailyStreak']).toBe(3);
    // 하루 빠지면 다시 센다 (가장 길었던 것은 남는다)
    daily('2027-01-03');
    daily('2027-01-04');
    expect(meta.save.value.counters['max:dailyStreak']).toBe(3);
    // 오늘 밤이 아닌 판은 세지 않는다
    meta.applyRunResult(result(), story);
    expect(dailyStreak(meta.save.value.daily, '2027-01-04')).toBe(2);
  });

  it('dailyStreak 는 달과 해를 넘어 센다', () => {
    const days = ['2024-02-28', '2024-02-29', '2024-03-01', '2024-03-02'].map((date) => ({ date }));
    expect(dailyStreak(days, '2024-03-02')).toBe(4);
    expect(dailyStreak(days, '2024-03-03')).toBe(0);
  });
});

describe('숙련 칭호', () => {
  it('숙련 12 · 15 · 20 에 titles 의 첫째 · 둘째 · 셋째가 선다', () => {
    expect(TITLE_LEVELS).toEqual([12, 15, 20]);
    expect(titleIndex(1)).toBe(-1);
    expect(titleIndex(11)).toBe(-1);
    expect(titleIndex(12)).toBe(0);
    expect(titleIndex(14)).toBe(0);
    expect(titleIndex(15)).toBe(1);
    expect(titleIndex(19)).toBe(1);
    expect(titleIndex(20)).toBe(2);
  });
});
