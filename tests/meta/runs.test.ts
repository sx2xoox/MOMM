import { describe, expect, it } from 'vitest';
import {
  MASTERY_MAX,
  accountLevelAt,
  accountXpAt,
  dailyScore,
  freshSave,
  masteryGain,
  masteryLevelAt,
  masteryLevelInfo,
  masteryNeed,
  masteryXpAt,
  SAVE_KEY,
} from '@/meta';
import type { SaveData } from '@/meta';
import { FakeStorage, result, rig } from './fixtures';

function seeded(over: Partial<SaveData>): ReturnType<typeof rig> {
  const storage = new FakeStorage();
  storage.data.set(SAVE_KEY, JSON.stringify({ ...freshSave(1), ...over }));
  return rig({ storage });
}

const story = { mode: 'story', depth: 0 } as const;

describe('통계 합치기', () => {
  it('보통 이름은 더하고, max: 는 더 큰 값만 남긴다', () => {
    const { meta } = rig();
    meta.applyRunResult(result({ counters: { kills: 120, usurps: 4, 'max:act': 2, 'max:usurpChain': 3 } }), story);
    meta.applyRunResult(result({ counters: { kills: 80, usurps: 1, 'max:act': 1, 'max:usurpChain': 5 } }), story);
    const c = meta.save.value.counters;
    expect(c.kills).toBe(200);
    expect(c.usurps).toBe(5);
    expect(c['max:act']).toBe(2);
    expect(c['max:usurpChain']).toBe(5);
  });

  it('판이 알려 주지 않은 기본 통계는 결과의 다른 칸에서 채운다', () => {
    const { meta } = rig();
    meta.applyRunResult(result({ won: false, act: 3, level: 14, kills: 77, bossKills: ['t.boss', 't.boss'] }), story);
    expect(meta.save.value.counters).toMatchObject({
      runs: 1,
      dawns: 1,
      kills: 77,
      bossKills: 2,
      'boss:t.boss': 2,
      'char:t.jok': 1,
      'max:act': 3,
      'max:level': 14,
    });
    expect(meta.save.value.counters.wins).toBeUndefined();
    expect(meta.save.value.counters['win:t.jok']).toBeUndefined();
  });

  it('판이 알려 준 이름은 두 번 세지 않는다', () => {
    const { meta } = rig();
    meta.applyRunResult(
      result({ won: true, act: 5, kills: 300, counters: { runs: 1, wins: 1, kills: 300, 'char:t.jok': 1, 'win:t.jok': 1 } }),
      story,
    );
    expect(meta.save.value.counters).toMatchObject({ runs: 1, wins: 1, kills: 300, 'char:t.jok': 1, 'win:t.jok': 1 });
    expect(meta.save.value.counters['weapon:t.sling']).toBe(1);
  });

  it('숫자가 아닌 값과 이상한 이름은 버린다', () => {
    const { meta } = rig();
    meta.applyRunResult(
      result({
        counters: { kills: Number.NaN, coins: Infinity, __proto__x: 3, 'bad key': 1, cards: -4, chests: 2 } as Record<string, number>,
      }),
      story,
    );
    const c = meta.save.value.counters;
    expect(c.kills).toBeUndefined();
    expect(c.coins).toBeUndefined();
    expect(c.cards).toBeUndefined();
    expect(c['bad key']).toBeUndefined();
    expect(c.chests).toBe(2);
    expect(Object.keys(c).every((k) => Number.isFinite(c[k]))).toBe(true);
  });

  it('같은 결과를 두 번 넘겨도 한 번만 반영한다', () => {
    const { meta } = rig();
    const r = result({ feathers: 40, kills: 0 });
    const first = meta.applyRunResult(r, story);
    const second = meta.applyRunResult(r, story);
    expect(second).toBe(first);
    expect(meta.save.value.feathers).toBe(40);
    expect(meta.save.value.counters.runs).toBe(1);
  });
});

describe('깃털·황금알·밤눈', () => {
  it('판이 번 것을 굴에 들인다', () => {
    const { meta } = rig();
    const rewards = meta.applyRunResult(result({ feathers: 33, eggs: 2, accountXp: 700, kills: 10 }), story);
    expect(meta.save.value.feathers).toBe(33);
    expect(meta.save.value.eggs).toBe(2);
    expect(meta.save.value.account).toEqual({ xp: 700, level: accountLevelAt(700) });
    expect(rewards).toMatchObject({ feathers: 33, eggs: 2, accountXp: 700, levelBefore: 1, levelAfter: accountLevelAt(700) });
    expect(rewards.levelAfter).toBeGreaterThan(1);
    expect(meta.save.value.counters['earned:feathers']).toBe(33);
    expect(meta.save.value.counters['max:account']).toBe(rewards.levelAfter);
  });

  it('우두머리를 처음 잡으면 황금알이 하나 더 나온다. 두 번째부터는 아니다', () => {
    const { meta } = rig();
    const first = meta.applyRunResult(result({ bossKills: ['t.boss'], eggs: 0, kills: 0 }), story);
    expect(first.firstKills).toEqual(['t.boss']);
    expect(first.eggs).toBe(1);
    const again = meta.applyRunResult(result({ bossKills: ['t.boss'], eggs: 0, kills: 0 }), story);
    expect(again.firstKills).toEqual([]);
    expect(again.eggs).toBe(0);
    expect(meta.save.value.eggs).toBe(1);
    expect(meta.save.value.counters['boss:t.boss']).toBe(2);
  });

  it('터무니없이 큰 보상은 울타리에서 멈춘다', () => {
    const { meta } = rig();
    const rewards = meta.applyRunResult(result({ feathers: 1e15, eggs: 1e9, accountXp: 1e12, kills: 0 }), story);
    expect(rewards.accountXp).toBe(50_000);
    expect(meta.save.value.account.xp).toBe(50_000);
    expect(meta.save.value.eggs).toBe(1000);
    expect(meta.save.value.feathers).toBeLessThanOrEqual(1_000_100);
  });

  it('이상한 보상 값은 0 으로 본다', () => {
    const { meta } = rig();
    meta.applyRunResult(result({ feathers: -50, eggs: Number.NaN, accountXp: Infinity, kills: 0 }), story);
    expect(meta.save.value.feathers).toBe(0);
    expect(meta.save.value.eggs).toBe(0);
    expect(meta.save.value.account.xp).toBe(0);
  });
});

describe('업적 → 새 소식 → 해금', () => {
  it('조건을 채우면 달성되고, 풀린 것이 새 소식에 오른다', () => {
    const { meta } = rig();
    const yeou = { id: 't.yeou', unlock: 't.firstWin' };
    expect(meta.isUnlocked(yeou)).toBe(false);
    expect(meta.isUnlocked({ id: 't.jok' })).toBe(true);
    expect(meta.unlockedIds()).not.toContain('t.yeou');
    expect(meta.unlockedIds()).toEqual(expect.arrayContaining(['t.jok', 't.sling', 't.fan', 't.skill', 't.boss']));
    expect(meta.achievementProgress('t.firstWin')).toEqual({ value: 0, goal: 1, done: false });

    const rewards = meta.applyRunResult(result({ won: true, act: 5, kills: 60, feathers: 100 }), story);

    expect(rewards.achievements).toEqual(expect.arrayContaining(['t.firstWin', 't.depth0']));
    expect(rewards.unlocks).toEqual(expect.arrayContaining(['t.yeou', 't.bow', 't.hidden']));
    expect(rewards.unlocks).not.toContain('t.card');
    expect(meta.save.value.achievements['t.firstWin']).toBeGreaterThan(0);
    expect(meta.save.value.fresh).toEqual(expect.arrayContaining(['t.firstWin', 't.depth0', 't.yeou', 't.bow', 't.hidden']));
    expect(meta.isUnlocked(yeou)).toBe(true);
    expect(meta.unlockedIds()).toEqual(expect.arrayContaining(['t.yeou', 't.bow', 't.hidden']));
    expect(meta.unlockedIds()).not.toContain('t.card');
    expect(meta.achievementProgress('t.firstWin')).toEqual({ value: 1, goal: 1, done: true });
  });

  it('업적 보상이 들어오고, 그 보상으로 채워진 업적도 이어서 달성된다', () => {
    const { meta } = rig();
    // 판 깃털 160 + 첫 밤 보상 50 = 210 → 깃털 부자(200) 달성 → 5 더
    const rewards = meta.applyRunResult(result({ won: true, kills: 0, feathers: 160 }), story);
    expect(rewards.achievements).toEqual(expect.arrayContaining(['t.firstWin', 't.hoard']));
    expect(rewards.feathers).toBe(160 + 50 + 5);
    expect(rewards.eggs).toBe(1);
    expect(meta.save.value.feathers).toBe(215);
    expect(meta.save.value.eggs).toBe(1);
    expect(meta.save.value.counters['earned:feathers']).toBe(215);
  });

  it('한 번 달성한 업적은 다시 주지 않는다', () => {
    const { meta } = rig();
    meta.applyRunResult(result({ won: true, kills: 0, feathers: 0, accountXp: 0 }), story);
    const again = meta.applyRunResult(result({ won: true, kills: 0, feathers: 0, accountXp: 0 }), story);
    expect(again.achievements).toEqual([]);
    expect(again.unlocks).toEqual([]);
    expect(again.feathers).toBe(0);
    expect(meta.save.value.fresh.filter((id) => id === 't.firstWin')).toHaveLength(1);
  });

  it('진행도는 목표를 넘지 않는다', () => {
    const { meta } = rig();
    meta.applyRunResult(result({ kills: 40 }), story);
    expect(meta.achievementProgress('t.hundred')).toEqual({ value: 40, goal: 100, done: false });
    meta.applyRunResult(result({ kills: 500 }), story);
    expect(meta.achievementProgress('t.hundred')).toEqual({ value: 100, goal: 100, done: true });
    expect(meta.achievementProgress('t.nothing')).toEqual({ value: 0, goal: 1, done: false });
    // 목표가 0 인 조건은 했다/안 했다로만
    expect(meta.achievementProgress('t.depth0')).toEqual({ value: 0, goal: 1, done: false });
  });

  it('새 소식은 하나씩, 또는 한꺼번에 확인한다', () => {
    const { meta } = rig();
    meta.applyRunResult(result({ won: true, kills: 0 }), story);
    const before = meta.save.value.fresh.length;
    expect(before).toBeGreaterThan(2);
    meta.clearFresh('t.yeou');
    expect(meta.save.value.fresh).not.toContain('t.yeou');
    expect(meta.save.value.fresh).toHaveLength(before - 1);
    meta.clearFresh();
    expect(meta.save.value.fresh).toEqual([]);
  });

  it('밤눈이 올라서 채워지는 업적 (굴이 적는 통계)', () => {
    const { meta } = rig();
    const rewards = meta.applyRunResult(result({ kills: 0, accountXp: accountXpAt(3) }), story);
    expect(rewards.levelAfter).toBe(3);
    expect(rewards.achievements).toContain('t.eyes3');
  });

  it('저장을 불러올 때, 이미 채운 조건의 업적을 거둔다 (나중에 더해진 업적)', () => {
    const { meta } = seeded({ counters: { kills: 4000, wins: 0 } });
    expect(meta.save.value.achievements['t.hundred']).toBeGreaterThan(0);
    expect(meta.save.value.feathers).toBe(20);
    expect(meta.save.value.fresh).toEqual(expect.arrayContaining(['t.hundred', 't.card']));
    expect(meta.isUnlocked({ id: 't.card', unlock: 't.hundred' })).toBe(true);
  });
});

describe('이야기 조각', () => {
  it('통계가 차면 열린다', () => {
    const { meta } = rig();
    expect(meta.loreUnlocked('t.tale')).toBe(false);
    const early = meta.applyRunResult(result({ kills: 49 }), story);
    expect(early.lore).toEqual([]);
    const later = meta.applyRunResult(result({ kills: 1 }), story);
    expect(later.lore).toEqual(['t.tale']);
    expect(meta.loreUnlocked('t.tale')).toBe(true);
    expect(meta.save.value.codex.lore['t.tale']).toBe(true);
    expect(meta.applyRunResult(result({ kills: 10 }), story).lore).toEqual([]);
    expect(meta.loreUnlocked('t.nothing')).toBe(false);
  });

  it('이야기 토막은 본 것으로 표시해 둔다', () => {
    const { meta } = rig();
    expect(meta.storySeen('intro')).toBe(false);
    meta.markStory('intro');
    expect(meta.storySeen('intro')).toBe(true);
    expect(meta.storySeen('act:2')).toBe(false);
  });
});

describe('깊이', () => {
  it('깊이 n 은 n - 1 을 이겨야 열린다', () => {
    const { meta } = rig();
    expect(meta.depthUnlocked(0)).toBe(true);
    expect(meta.depthUnlocked(1)).toBe(false);
    expect(meta.maxDepth()).toBe(0);

    const first = meta.applyRunResult(result({ won: true, kills: 0 }), { mode: 'story', depth: 0 });
    expect(first.depthOpened).toBe(1);
    expect(meta.save.value.counters['max:depthWon']).toBe(0);
    expect(meta.depthUnlocked(1)).toBe(true);
    expect(meta.depthUnlocked(2)).toBe(false);

    const second = meta.applyRunResult(result({ won: true, kills: 0 }), { mode: 'story', depth: 1 });
    expect(second.depthOpened).toBe(2);
    expect(meta.depthUnlocked(2)).toBe(true);
    // 낮은 깊이를 다시 이겨도 새로 열리는 것은 없다
    expect(meta.applyRunResult(result({ won: true, kills: 0 }), { mode: 'story', depth: 0 }).depthOpened).toBeUndefined();
    expect(meta.maxDepth()).toBe(2);
  });

  it('진 판은 깊이를 열지 않는다 (판이 max:depthWon 을 알려 와도)', () => {
    const { meta } = rig();
    meta.applyRunResult(result({ won: false, counters: { 'max:depthWon': 0 } }), story);
    expect(meta.depthUnlocked(1)).toBe(false);
    expect(meta.save.value.counters['max:depthWon']).toBeUndefined();
    expect(meta.save.value.achievements['t.depth0']).toBeUndefined();
  });

  it('20 을 넘는 깊이는 없다', () => {
    const { meta } = seeded({ counters: { 'max:depthWon': 20 } });
    expect(meta.depthUnlocked(20)).toBe(true);
    expect(meta.depthUnlocked(21)).toBe(false);
    expect(meta.maxDepth()).toBe(20);
  });
});

describe('숙련', () => {
  it('나아간 만큼(넘긴 경 + 지금 경의 몫)에 30, 이기면 60 더, 깊이 하나에 10%씩 더', () => {
    expect(masteryGain({ act: 2, won: false, reach: 1 }, 0)).toBe(30);
    expect(masteryGain({ act: 2, won: false, reach: 1.5 }, 0)).toBe(45);
    expect(masteryGain({ act: 5, won: true, reach: 5 }, 0)).toBe(210);
    expect(masteryGain({ act: 5, won: true, reach: 5 }, 10)).toBe(420);
    expect(masteryGain({ act: 3, won: false, reach: 2.5 }, 5)).toBe(113);
    // reach 가 없는 예전 결과: 진 판은 act - 1 경, 이긴 판은 act 경을 넘긴 것으로 본다
    expect(masteryGain({ act: 2, won: false }, 0)).toBe(30);
    expect(masteryGain({ act: 5, won: true }, 0)).toBe(210);
  });

  it('시작하자마자 접은 판은 숙련을 주지 않는다', () => {
    expect(masteryGain({ act: 1, won: false, reach: 0 }, 20)).toBe(0);
    expect(masteryGain({ act: 1, won: false, reach: 0, idle: true }, 20)).toBe(0);
  });

  it('빈 판(길목 하나도 끝내지 않고 접은 판)은 판 수 · 새벽 · 숙련 · 오늘 밤에 들지 않는다. 그 싸움에서 한 일은 남는다', () => {
    const { meta } = rig();
    const idle = (): ReturnType<typeof result> => result({
      act: 1,
      reach: 0,
      idle: true,
      feathers: 0,
      kills: 3,
      time: 20,
      counters: { runs: 1, dawns: 1, 'char:t.jok': 1, 'max:act': 1, kills: 3, 'kill:t.hen': 3, playSeconds: 20 },
    });
    for (let i = 0; i < 50; i++) meta.applyRunResult(idle(), { mode: 'daily', depth: 20, seed: 'daily-2026-12-12' });
    const c = meta.save.value.counters;
    expect(c.runs ?? 0).toBe(0);
    expect(c.dawns ?? 0).toBe(0);
    expect(c['char:t.jok'] ?? 0).toBe(0);
    expect(c['max:dailyStreak'] ?? 0).toBe(0);
    expect(meta.save.value.daily).toEqual([]);
    expect(meta.save.value.mastery['t.jok']).toBeUndefined();
    expect(meta.masteryInfo('t.jok').level).toBe(1);
    // 잡은 닭과 논 시간은 남는다
    expect(c.kills).toBe(150);
    expect(c.playSeconds).toBe(1000);
  });

  it('20단계까지 오르고 거기서 멈춘다', () => {
    expect(masteryLevelAt(0)).toBe(1);
    for (let l = 2; l <= MASTERY_MAX; l++) {
      expect(masteryXpAt(l) - masteryXpAt(l - 1)).toBe(masteryNeed(l - 1));
      expect(masteryLevelAt(masteryXpAt(l))).toBe(l);
      expect(masteryLevelAt(masteryXpAt(l) - 1)).toBe(l - 1);
    }
    expect(masteryLevelAt(10_000_000)).toBe(MASTERY_MAX);
    const full = masteryLevelInfo(10_000_000);
    expect(full.level).toBe(MASTERY_MAX);
    expect(full.into).toBe(full.need);
    expect(masteryLevelInfo(masteryXpAt(4) + 10)).toEqual({ level: 4, into: 10, need: masteryNeed(4) });
  });

  it('그 밤손님으로 논 판만 쌓인다', () => {
    const { meta } = rig();
    const rewards = meta.applyRunResult(result({ won: true, act: 5, kills: 0 }), { mode: 'story', depth: 2 });
    const gain = masteryGain({ act: 5, won: true }, 2);
    expect(meta.save.value.mastery['t.jok']).toEqual({
      xp: gain,
      level: masteryLevelAt(gain),
      runs: 1,
      wins: 1,
      bestDepth: 2,
    });
    expect(rewards.masteryBefore).toBe(1);
    expect(rewards.masteryAfter).toBe(masteryLevelAt(gain));
    expect(meta.masteryInfo('t.jok').level).toBe(masteryLevelAt(gain));
    expect(meta.masteryInfo('t.yeou')).toEqual({ level: 1, into: 0, need: masteryNeed(1) });
    expect(meta.save.value.counters['max:mastery:t.jok']).toBe(masteryLevelAt(gain));

    meta.applyRunResult(result({ won: false, act: 1, kills: 0 }), { mode: 'story', depth: 5 });
    expect(meta.save.value.mastery['t.jok']).toMatchObject({ runs: 2, wins: 1, bestDepth: 2 });
  });

  it('숙련 3·6·9 에 다른 시작 연장이 하나씩 풀린다', () => {
    const at = (level: number): string[] =>
      seeded({ mastery: { 't.jok': { xp: masteryXpAt(level), level, runs: 0, wins: 0, bestDepth: -1 } } }).meta.altWeaponsUnlocked(
        't.jok',
      );
    expect(at(1)).toEqual([]);
    expect(at(2)).toEqual([]);
    expect(at(3)).toEqual(['t.bow']);
    expect(at(5)).toEqual(['t.bow']);
    expect(at(6)).toEqual(['t.bow', 't.fan']);
    expect(at(9)).toEqual(['t.bow', 't.fan', 't.bell']);
    expect(at(20)).toEqual(['t.bow', 't.fan', 't.bell']);
    expect(rig().meta.altWeaponsUnlocked('t.nobody')).toEqual([]);
  });

  it('숙련은 능력을 주지 않는다', () => {
    const { meta } = seeded({ mastery: { 't.jok': { xp: masteryXpAt(20), level: 20, runs: 99, wins: 50, bestDepth: 9 } } });
    const config = meta.buildRunConfig({ charId: 't.jok', depth: 0, whims: [], mode: 'story' });
    expect(config.metaMods).toEqual([[]]);
    expect(config.perks).toEqual([[]]);
  });
});

describe('도감', () => {
  it('판에 나온 것들이 도감에 오른다', () => {
    const { meta } = rig();
    expect(meta.hasSeen('t.card')).toBe(false);
    meta.applyRunResult(
      result({
        killedBy: 'janggun',
        bossKills: ['t.boss'],
        counters: { 'kill:byeongari': 30, 'kill:amtak': 0, 'set:t.samgwang': 1, 'weapon:t.fan': 1, kills: 30 },
        build: {
          charId: 't.jok',
          weapon: { defId: 't.sling', level: 1, awakened: false, cd: 0, charge: 0, shots: 0 },
          skills: [{ defId: 't.skill', level: 1, awakened: false, cd: 0, maxCd: 1 }],
          cards: [{ defId: 't.card', stacks: 1 }],
          sets: ['t.ogwang'],
        },
      }),
      story,
    );
    for (const id of ['byeongari', 'janggun', 't.boss', 't.samgwang', 't.fan', 't.jok', 't.sling', 't.skill', 't.card', 't.ogwang']) {
      expect(meta.hasSeen(id), id).toBe(true);
    }
    expect(meta.hasSeen('amtak')).toBe(false);
    expect(meta.save.value.counters['max:seen']).toBe(10);
  });

  it('싸우다 만난 것은 그때그때 올린다', () => {
    const { meta } = rig();
    meta.markSeen(['oldak', 'oldak', 'bad id', 'ssaumdak']);
    expect(meta.hasSeen('oldak')).toBe(true);
    expect(meta.hasSeen('ssaumdak')).toBe(true);
    expect(meta.hasSeen('bad id')).toBe(false);
    const snapshot = meta.save.value;
    meta.markSeen(['oldak']);
    expect(meta.save.value).toBe(snapshot);
  });
});

describe('오늘 밤', () => {
  it('씨앗은 그 기기의 날짜에서 나온다', () => {
    const { meta } = rig();
    expect(meta.dailySeed(new Date(2026, 11, 10, 23, 59))).toBe('daily-2026-12-10');
    expect(meta.dailySeed(new Date(2027, 0, 1, 0, 0))).toBe('daily-2027-01-01');
    expect(meta.dailySeed()).toMatch(/^daily-\d{4}-\d{2}-\d{2}$/);
  });

  it('오늘 밤 판은 그날 기록에 남는다. 가장 잘한 판과 완주 여부', () => {
    const { meta } = rig();
    const day = new Date(2026, 11, 10, 21, 0);
    const info = { mode: 'daily', depth: 0, seed: meta.dailySeed(day) } as const;
    expect(meta.dailyDone(day)).toBe(false);

    meta.applyRunResult(result({ won: false, kills: 210 }), info);
    expect(meta.save.value.daily).toEqual([{ date: '2026-12-10', best: 210, done: false }]);
    expect(meta.dailyDone(day)).toBe(false);

    meta.applyRunResult(result({ won: true, kills: 150 }), info);
    expect(meta.save.value.daily).toEqual([{ date: '2026-12-10', best: 210, done: true }]);
    expect(meta.dailyDone(day)).toBe(true);
    expect(meta.dailyDone(new Date(2026, 11, 11))).toBe(false);
    expect(meta.save.value.counters.daily).toBe(1);
    expect(dailyScore(result({ kills: 42 }))).toBe(42);
  });

  it('다른 방식의 판은 오늘 밤 기록을 건드리지 않는다', () => {
    const { meta } = rig();
    meta.applyRunResult(result({ won: true }), { mode: 'story', depth: 0 });
    meta.applyRunResult(result({ won: true }), { mode: 'endless', depth: 0 });
    expect(meta.save.value.daily).toEqual([]);
  });

  it('기록은 날짜순으로, 오래된 것부터 버린다', () => {
    const { meta } = rig();
    for (let i = 0; i < 200; i++) {
      const day = new Date(2026, 0, 1 + i);
      meta.applyRunResult(result({ kills: i }), { mode: 'daily', depth: 0, seed: meta.dailySeed(day) });
    }
    const daily = meta.save.value.daily;
    expect(daily).toHaveLength(180);
    expect(daily[0]!.date).toBe('2026-01-21');
    expect([...daily].sort((a, b) => a.date.localeCompare(b.date))).toEqual(daily);
  });
});

describe('판 설정 만들기', () => {
  it('혼자 하는 판: 0번 자리에 이 기기의 밤손님 하나', () => {
    const { meta } = rig();
    meta.setSettings({ nickname: '삵' });
    const config = meta.buildRunConfig({ charId: 't.jok', depth: 0, whims: [], mode: 'story' });
    expect(config.players).toEqual([{ slot: 0, name: '삵', charId: 't.jok', local: true }]);
    expect(config.mode).toBe('story');
    expect(config.depth).toBe(0);
    expect(config.metaMods).toHaveLength(1);
    expect(config.perks).toHaveLength(1);
    expect(config.unlocked).toEqual(meta.unlockedIds());
    expect(meta.buildRunConfig({ charId: 't.jok', depth: 0, whims: [], mode: 'story', name: '손님' }).players[0]!.name).toBe('손님');
  });

  it('씨앗: 주면 그대로, 안 주면 시각에서, 오늘 밤은 날짜에서', () => {
    const { meta } = rig();
    const base = { charId: 't.jok', depth: 0, whims: [] };
    expect(meta.buildRunConfig({ ...base, mode: 'story', seed: 'abc' }).seed).toBe('abc');
    const a = meta.buildRunConfig({ ...base, mode: 'story' }).seed;
    const b = meta.buildRunConfig({ ...base, mode: 'story' }).seed;
    expect(a).toMatch(/^[a-z0-9]+-[a-z0-9]+$/);
    expect(a).not.toBe(b);
    expect(meta.buildRunConfig({ ...base, mode: 'daily' }).seed).toBe(meta.dailySeed());
  });

  it('열리지 않은 깊이는 열린 데까지만', () => {
    const { meta } = seeded({ counters: { 'max:depthWon': 2 } });
    const base = { charId: 't.jok', whims: [] };
    expect(meta.buildRunConfig({ ...base, depth: 9, mode: 'story' }).depth).toBe(3);
    expect(meta.buildRunConfig({ ...base, depth: 2, mode: 'endless' }).depth).toBe(2);
    expect(meta.buildRunConfig({ ...base, depth: -3, mode: 'story' }).depth).toBe(0);
    expect(meta.buildRunConfig({ ...base, depth: 99, mode: 'custom' }).depth).toBe(20);
  });

  it('변덕은 등록된 것만 싣는다', () => {
    const { meta } = rig();
    const config = meta.buildRunConfig({
      charId: 't.jok',
      depth: 0,
      whims: ['t.whim', 't.whim', 't.deep1', 't.nothing'],
      mode: 'story',
    });
    expect(config.whims).toEqual(['t.whim']);
  });

  it('시작 연장은 숙련으로 푼 것만 들 수 있다', () => {
    const fresh = rig().meta;
    const base = { charId: 't.jok', depth: 0, whims: [] as string[], mode: 'story' as const };
    expect(fresh.buildRunConfig({ ...base, weaponId: 't.bow' }).players[0]).not.toHaveProperty('weaponId');
    expect(fresh.buildRunConfig({ ...base, weaponId: 't.sling' }).players[0]).not.toHaveProperty('weaponId');
    expect(fresh.buildRunConfig({ ...base, weaponId: null }).players[0]).not.toHaveProperty('weaponId');
    expect(fresh.buildRunConfig({ ...base, mode: 'custom', weaponId: 't.bell' }).players[0]!.weaponId).toBe('t.bell');

    const skilled = seeded({ mastery: { 't.jok': { xp: masteryXpAt(3), level: 3, runs: 0, wins: 0, bestDepth: -1 } } }).meta;
    expect(skilled.buildRunConfig({ ...base, weaponId: 't.bow' }).players[0]!.weaponId).toBe('t.bow');
    expect(skilled.buildRunConfig({ ...base, weaponId: 't.fan' }).players[0]).not.toHaveProperty('weaponId');
  });

  it('고른 것을 다음 출발을 위해 적어 둔다. 오늘 밤은 적지 않는다', () => {
    const { meta } = seeded({ counters: { 'max:depthWon': 5 } });
    meta.buildRunConfig({ charId: 't.yeou', depth: 4, whims: ['t.whim'], mode: 'story' });
    expect(meta.save.value.last).toEqual({ charId: 't.yeou', weaponId: null, depth: 4, whims: ['t.whim'] });
    meta.buildRunConfig({ charId: 't.jok', depth: 0, whims: [], mode: 'daily' });
    expect(meta.save.value.last.charId).toBe('t.yeou');
    meta.setLast({ depth: 99, whims: ['t.whim', 't.whim'] });
    expect(meta.save.value.last).toEqual({ charId: 't.yeou', weaponId: null, depth: 20, whims: ['t.whim'] });
  });
});

describe('판 결과와 판 설정 잇기', () => {
  it('설정을 넘기지 않으면 마지막으로 만든 설정의 방식·깊이를 쓴다', () => {
    const { meta } = seeded({ counters: { 'max:depthWon': 7 } });
    meta.buildRunConfig({ charId: 't.jok', depth: 6, whims: [], mode: 'story' });
    meta.applyRunResult(result({ won: true, act: 5, depth: 0, kills: 0 }));
    expect(meta.save.value.mastery['t.jok']!.bestDepth).toBe(6);
    expect(meta.save.value.mastery['t.jok']!.xp).toBe(masteryGain({ act: 5, won: true }, 6));
    // 그 판이 끝났으니 다음 결과에는 쓰지 않는다
    meta.applyRunResult(result({ won: true, act: 5, depth: 3, kills: 0 }));
    expect(meta.save.value.mastery['t.jok']!.bestDepth).toBe(6);
    expect(meta.save.value.mastery['t.jok']!.xp).toBe(masteryGain({ act: 5, won: true }, 6) + masteryGain({ act: 5, won: true }, 3));
  });

  it('이어하기 판을 맡아 두고, 판이 끝나면 비운다', () => {
    const { meta, storage } = rig();
    expect(meta.savedRun()).toBeNull();
    const config = meta.buildRunConfig({ charId: 't.jok', depth: 0, whims: [], mode: 'daily', seed: 'daily-2026-03-01' });
    meta.saveRun({ v: 3, config, state: { node: 4 }, savedAt: 1234 });
    expect(meta.savedRun()).toEqual({ v: 3, config, state: { node: 4 }, savedAt: 1234 });
    meta.flush();

    // 다시 연 뒤 이어서 끝낸다. 설정을 넘기지 않아도 맡아 둔 판의 방식을 안다
    const reopened = rig({ storage }).meta;
    expect(reopened.savedRun()?.state).toEqual({ node: 4 });
    reopened.applyRunResult(result({ won: true, kills: 5 }));
    expect(reopened.savedRun()).toBeNull();
    expect(reopened.save.value.daily).toEqual([{ date: '2026-03-01', best: 5, done: true }]);
  });

  it('맡아 둔 판을 버릴 수 있다. 꼴이 틀린 것은 받지 않는다', () => {
    const { meta } = rig();
    meta.saveRun({ v: 1, config: { mode: 'story', depth: 0 }, state: {}, savedAt: 5 });
    meta.saveRun({ v: 1, config: null, state: {}, savedAt: 5 } as never);
    expect(meta.savedRun()?.savedAt).toBe(5);
    meta.saveRun(null);
    expect(meta.savedRun()).toBeNull();
  });
});

describe('놀이 시간', () => {
  it('addPlayTime 으로 센 시간과 판 결과의 시간을 겹쳐 세지 않는다', () => {
    const { meta } = rig();
    // 게임 루프가 판 도중에 600초를 세었다. 판은 610초였다고 알려 온다
    for (let i = 0; i < 60; i++) meta.addPlayTime(10);
    expect(meta.save.value.counters.playSeconds).toBe(600);
    meta.addPlayTime(2);
    meta.applyRunResult(result({ time: 610, counters: { playSeconds: 610 } }), story);
    expect(meta.save.value.counters.playSeconds).toBe(610);

    // 게임 루프가 세지 않았다면 판이 알려 준 시간을 그대로 더한다
    meta.applyRunResult(result({ time: 300, counters: { playSeconds: 300 } }), story);
    expect(meta.save.value.counters.playSeconds).toBe(910);

    // 굴에서 보낸 시간까지 세었다면(판보다 길다) 판의 시간은 더하지 않는다
    meta.addPlayTime(500);
    meta.applyRunResult(result({ time: 200 }), story);
    expect(meta.save.value.counters.playSeconds).toBe(1410);
  });

  it('프레임마다 불려도 저장은 몇 초에 한 번만 바뀐다', () => {
    const { meta } = rig();
    let changes = 0;
    const stop = meta.save.subscribe(() => changes++);
    changes = 0;
    for (let i = 0; i < 60 * 60; i++) meta.addPlayTime(1 / 60);
    stop();
    expect(changes).toBeGreaterThanOrEqual(10);
    expect(changes).toBeLessThanOrEqual(12);
    meta.flush();
    expect(meta.save.value.counters.playSeconds).toBeCloseTo(60, 1);
  });

  it('저장은 얼려 둔다 (제자리에서 고치면 던진다)', () => {
    const { meta } = rig();
    meta.applyRunResult(result({ kills: 3 }), story);
    const s = meta.save.value;
    expect(() => {
      s.feathers = 9999;
    }).toThrow();
    expect(() => {
      s.settings.keys.fire.push('KeyX');
    }).toThrow();
    expect(() => {
      s.counters.kills = 1;
    }).toThrow();
    // 이어하기 판은 엔진의 것이라 얼리지 않는다
    const state = { hp: 10 };
    meta.saveRun({ v: 1, config: { mode: 'story', depth: 0 }, state, savedAt: 1 });
    state.hp = 5;
    expect((meta.savedRun()!.state as { hp: number }).hp).toBe(5);
  });

  it('이상한 값은 세지 않는다', () => {
    const { meta } = rig();
    meta.addPlayTime(-5);
    meta.addPlayTime(Number.NaN);
    meta.addPlayTime(Infinity);
    meta.flush();
    expect(meta.save.value.counters.playSeconds).toBeUndefined();
  });
});
