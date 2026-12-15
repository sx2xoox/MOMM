import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BROKEN_KEY,
  REPLACED_KEY,
  SAVE_KEY,
  SAVE_VERSION,
  STEPS,
  WRITE_GAP_MS,
  accountLevelAt,
  createMeta,
  freshSave,
  migrate,
  sanitizeSave,
} from '@/meta';
import type { MigrationStep, SaveData } from '@/meta';
import { decodeCode, encodeCode } from '@/meta/codec';
import { FakeStorage, HIDE, result, rig } from './fixtures';

const stored = (storage: FakeStorage): SaveData => JSON.parse(storage.data.get(SAVE_KEY)!) as SaveData;
const story = { mode: 'story', depth: 0 } as const;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 10, 22, 0, 0));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('저장하고 다시 읽기', () => {
  it('바뀐 것이 저장소에 남고, 다시 열면 그대로다', () => {
    const { meta, storage } = rig();
    expect(meta.persistent).toBe(true);
    meta.applyRunResult(result({ feathers: 77, kills: 0 }), story);
    meta.setSettings({ music: 0.25 });
    meta.markStory('intro');
    meta.flush();
    expect(stored(storage).feathers).toBe(77);
    expect(stored(storage).v).toBe(SAVE_VERSION);

    const again = rig({ storage }).meta;
    expect(again.save.value.feathers).toBe(77);
    expect(again.save.value.settings.music).toBe(0.25);
    expect(again.storySeen('intro')).toBe(true);
    expect(again.save.value).toEqual(meta.save.value);
  });

  it('처음 열면 새 저장이다', () => {
    const { meta, storage } = rig();
    const s = meta.save.value;
    expect(s.v).toBe(SAVE_VERSION);
    expect(s.account).toEqual({ xp: 0, level: 1 });
    expect(s.feathers).toBe(0);
    expect(s.eggs).toBe(0);
    expect(s.run).toBeNull();
    expect(s.last.depth).toBe(0);
    expect(s.createdAt).toBe(Date.now());
    // 새 저장은 한 번 적어 둔다 (만든 때가 남는다). 다시 열 때는 읽기만 한다
    expect(storage.count(SAVE_KEY)).toBe(1);
    vi.advanceTimersByTime(60_000);
    const again = rig({ storage }).meta;
    expect(again.save.value.createdAt).toBe(s.createdAt);
    expect(storage.count(SAVE_KEY)).toBe(1);
  });

  it('load 를 부르기 전에는 저장소를 건드리지 않는다', () => {
    const storage = new FakeStorage();
    storage.data.set(SAVE_KEY, JSON.stringify({ ...freshSave(1), feathers: 500 }));
    const { meta } = rig({ storage, load: false });
    meta.setSettings({ sfx: 0.1 });
    meta.addPlayTime(30);
    meta.flush();
    vi.advanceTimersByTime(10_000);
    expect(storage.count(SAVE_KEY)).toBe(0);
    expect(stored(storage).feathers).toBe(500);
    meta.load();
    expect(meta.save.value.feathers).toBe(500);
  });

  it('신호가 바뀐다. 바뀌지 않았으면 그대로다', () => {
    const { meta } = rig();
    const seen: number[] = [];
    const stop = meta.save.subscribe((s) => seen.push(s.settings.master));
    meta.setSettings({ master: 0.5 });
    meta.setSettings({ master: 0.5 });
    meta.setSettings({ master: 0.3 });
    stop();
    expect(seen).toEqual([0.8, 0.5, 0.3]);
  });
});

describe('쓰기 간격', () => {
  /** 연 지 한참 지난 굴. 여는 순간의 쓰기는 세지 않는다 */
  function settled(): ReturnType<typeof rig> & { writes: () => number } {
    const r = rig();
    vi.advanceTimersByTime(10_000);
    const base = r.storage.count(SAVE_KEY);
    return { ...r, writes: () => r.storage.count(SAVE_KEY) - base };
  }

  it('0.5초에 한 번을 넘지 않는다', () => {
    const { meta, storage, writes } = settled();
    // 한참 쉬다 바뀐 것은 곧바로 쓴다
    meta.setSettings({ master: 0.1 });
    expect(writes()).toBe(1);
    for (let i = 0; i < 20; i++) {
      vi.advanceTimersByTime(10);
      meta.setSettings({ master: 0.2 + i * 0.01 });
    }
    expect(writes()).toBe(1);
    expect(stored(storage).settings.master).toBe(0.1);
    vi.advanceTimersByTime(WRITE_GAP_MS - 200 - 1);
    expect(writes()).toBe(1);
    vi.advanceTimersByTime(1);
    expect(writes()).toBe(2);
    expect(stored(storage).settings.master).toBeCloseTo(0.39, 5);
    vi.advanceTimersByTime(5000);
    expect(writes()).toBe(2);

    meta.setSettings({ master: 1 });
    expect(writes()).toBe(3);
  });

  it('쉬지 않고 바꿔도 10초에 20번을 넘지 않는다', () => {
    const { meta, storage, writes } = settled();
    const stamps: number[] = [];
    let seen = 0;
    for (let t = 0; t < 10_000; t += 16) {
      meta.setSettings({ shake: (t % 1000) / 1000 });
      vi.advanceTimersByTime(16);
      if (writes() > seen) {
        seen = writes();
        stamps.push(Date.now());
      }
    }
    expect(writes()).toBeLessThanOrEqual(21);
    expect(writes()).toBeGreaterThanOrEqual(19);
    for (let i = 1; i < stamps.length; i++) expect(stamps[i]! - stamps[i - 1]!).toBeGreaterThanOrEqual(WRITE_GAP_MS - 16);
    expect(stored(storage).settings.shake).toBeGreaterThan(0);
  });

  it('놀이 시간은 느긋하게 모아서 쓴다', () => {
    const { meta, storage, writes } = settled();
    for (let i = 0; i < 50; i++) {
      meta.addPlayTime(1);
      vi.advanceTimersByTime(30);
    }
    expect(writes()).toBe(0);
    expect(meta.save.value.counters.playSeconds).toBe(50);
    vi.advanceTimersByTime(3000);
    expect(writes()).toBe(1);
    expect(stored(storage).counters.playSeconds).toBe(50);
  });

  it('급한 변화가 오면 느긋하게 미뤄 둔 것도 함께 쓴다', () => {
    const { meta, storage, writes } = settled();
    meta.addPlayTime(8);
    meta.setSettings({ sfx: 0.5 });
    expect(writes()).toBe(1);
    expect(stored(storage).counters.playSeconds).toBe(8);
    expect(stored(storage).settings.sfx).toBe(0.5);
    vi.advanceTimersByTime(5000);
    expect(writes()).toBe(1);
  });

  it('탭이 가려지거나 닫히면 밀린 것을 곧바로 쓴다', () => {
    const { meta, storage, page } = settled();
    meta.setSettings({ master: 0.1 });
    meta.setSettings({ master: 0.2 });
    expect(stored(storage).settings.master).toBe(0.1);
    page.hide();
    expect(stored(storage).settings.master).toBe(0.2);

    meta.setSettings({ master: 0.3 });
    page.fire('pagehide');
    expect(stored(storage).settings.master).toBe(0.3);

    // 아직 모으던 놀이 시간도 함께
    meta.addPlayTime(2);
    meta.addPlayTime(0.4);
    expect(meta.save.value.counters.playSeconds).toBeUndefined();
    page.fire('pagehide');
    expect(stored(storage).counters.playSeconds).toBe(2.4);
    const writes = storage.count(SAVE_KEY);
    page.hide();
    expect(storage.count(SAVE_KEY)).toBe(writes);
  });

  it('탭이 다시 보일 때는 쓰지 않는다', () => {
    const { meta, storage, page } = settled();
    meta.setSettings({ master: 0.1 });
    meta.setSettings({ master: 0.2 });
    page.visibilityState = 'visible';
    page.fire('visibilitychange');
    expect(stored(storage).settings.master).toBe(0.1);
  });
});

describe('망가진 저장', () => {
  it('읽을 수 없는 글은 치워 두고 새로 시작한다', () => {
    for (const junk of ['{"v":1,"feathers":', 'null', '[1,2,3]', '"저장"', '12', '}{']) {
      const storage = new FakeStorage();
      storage.data.set(SAVE_KEY, junk);
      const { meta } = rig({ storage });
      expect(meta.save.value).toMatchObject({ v: SAVE_VERSION, feathers: 0, account: { xp: 0, level: 1 } });
      expect(storage.data.get(BROKEN_KEY)).toBe(junk);
      expect(meta.persistent).toBe(true);
      // 새 저장이 제자리에 들어갔고, 그 뒤로도 잘 돈다
      expect(stored(storage).feathers).toBe(0);
      meta.applyRunResult(result({ feathers: 5, kills: 0 }), story);
      meta.flush();
      expect(stored(storage).feathers).toBe(5);
    }
  });

  it('틀린 칸만 버리고 성한 칸은 살린다', () => {
    const raw = JSON.stringify({
        v: 1,
        createdAt: 'yesterday',
        account: { xp: 5000.4, level: 999 },
        feathers: -20,
        eggs: '3',
        upgrades: { 't.hide': 2.9, 't.claw': 0, 'bad id': 3, 't.eye': 'x' },
        achievements: { 't.firstWin': 123, nope: null },
        fresh: ['t.yeou', 't.yeou', 7, 'bad id'],
        codex: { seen: { byeongari: true, amtak: false }, lore: 'none' },
        mastery: { 't.jok': { xp: 240, level: 1, runs: 3.2, wins: -1, bestDepth: 55 }, 't.bad': 5 },
        counters: { kills: 12, wins: 'many', 'max:act': 4, __proto__: 4 },
        story: ['intro'],
        daily: [
          { date: '2026-12-01', best: 10, done: true },
          { date: 'tomorrow', best: 99, done: true },
          { date: '2026-12-01', best: 40, done: false },
        ],
        settings: { master: 7, music: 'loud', lang: 'jp', uiScale: 0.1, nickname: '  족제비\n대장  ', keys: { fire: ['KeyK'], dash: 'Space' } },
        last: { charId: 3, weaponId: 't.bow', depth: 40, whims: 'all' },
        run: { v: 1 },
        extra: 'ignored',
      });
    const s = sanitizeSave(JSON.parse(raw), Date.now());
    expect(s.createdAt).toBe(Date.now());
    expect(s.account).toEqual({ xp: 5000, level: accountLevelAt(5000) });
    expect(s.feathers).toBe(0);
    expect(s.eggs).toBe(0);
    expect(s.upgrades).toEqual({ 't.hide': 2 });
    expect(s.achievements).toEqual({ 't.firstWin': 123 });
    expect(s.fresh).toEqual(['t.yeou']);
    expect(s.codex).toEqual({ seen: { byeongari: true }, lore: {} });
    expect(s.mastery).toEqual({ 't.jok': { xp: 240, level: 3, runs: 3, wins: 0, bestDepth: 20 } });
    expect(s.counters).toMatchObject({ kills: 12, 'max:act': 4 });
    expect(s.counters.wins).toBeUndefined();
    expect(Object.getPrototypeOf(s.counters)).toBe(Object.prototype);
    expect(s.story).toEqual({});
    expect(s.daily).toEqual([{ date: '2026-12-01', best: 40, done: true }]);
    expect(s.settings).toMatchObject({ master: 1, music: 0.6, lang: 'ko', uiScale: 0.85, nickname: '족제비 대장' });
    expect(s.settings.keys.fire).toEqual(['KeyK']);
    expect(s.settings.keys.dash).toEqual(['Space', 'Mouse2', 'ShiftLeft']);
    expect(s.last).toEqual({ charId: 'jokjebi', weaponId: 't.bow', depth: 20, whims: [] });
    expect(s.run).toBeNull();
    expect(s).not.toHaveProperty('extra');

    // 저장소에서 읽을 때도 같다. 읽을 수 있는 저장이니 치워 두지 않는다
    const storage = new FakeStorage();
    storage.data.set(SAVE_KEY, raw);
    const { meta } = rig({ storage });
    expect(meta.save.value.upgrades).toEqual(s.upgrades);
    expect(meta.save.value.settings).toEqual(s.settings);
    expect(meta.save.value.mastery).toEqual(s.mastery);
    expect(storage.data.has(BROKEN_KEY)).toBe(false);
  });

  it('무엇이 들어와도 온전한 저장이 나온다', () => {
    for (const raw of [undefined, null, 0, 'x', [], {}, { settings: null, codex: [], mastery: 'no', daily: {} }]) {
      const s = sanitizeSave(raw, 99);
      expect(s).toMatchObject({ v: SAVE_VERSION, feathers: 0, eggs: 0, account: { xp: 0, level: 1 }, run: null });
      expect(s.settings.keys.up).toEqual(['KeyW', 'ArrowUp']);
    }
    // 다시 걸러도 달라지지 않는다
    const once = sanitizeSave({ feathers: 12.6, counters: { kills: 3 } }, 5);
    expect(sanitizeSave(JSON.parse(JSON.stringify(once)), 6)).toEqual(once);
  });
});

describe('저장소를 쓸 수 없을 때', () => {
  it('저장소가 던지면 이번 방문 동안만 기억한다', () => {
    const storage = new FakeStorage();
    storage.broken = true;
    const { meta } = rig({ storage });
    expect(meta.persistent).toBe(false);

    meta.applyRunResult(result({ won: true, feathers: 120, kills: 0 }), story);
    meta.setSettings({ nickname: '여우' });
    expect(meta.buyUpgrade(HIDE.id)).toBe(true);
    meta.addPlayTime(12);
    meta.saveRun({ v: 1, config: {}, state: {}, savedAt: 1 });
    vi.advanceTimersByTime(5000);
    meta.flush();
    const code = meta.exportCode();
    expect(meta.importCode(code)).toBe(true);
    meta.reset();
    expect(meta.restoreReplaced()).toBe(false);

    expect(meta.save.value.settings.nickname).toBe('여우');
    expect(storage.data.size).toBe(0);
    expect(meta.persistent).toBe(false);
  });

  it('저장소가 아예 없어도 돈다', () => {
    const { meta } = rig({ storage: null });
    expect(meta.persistent).toBe(false);
    meta.applyRunResult(result({ feathers: 9, kills: 0 }), story);
    vi.advanceTimersByTime(5000);
    expect(meta.save.value.feathers).toBe(9);
  });

  it('기본 환경(Node, 창 없음)에서도 던지지 않는다', () => {
    const plain = createMeta();
    expect(() => plain.load()).not.toThrow();
    plain.setSettings({ sfx: 0.3 });
    plain.flush();
    expect(plain.persistent).toBe(false);
    expect(plain.save.value.settings.sfx).toBe(0.3);
  });

  it('쓰다가 막히면 persistent 가 꺼지고, 다시 되면 켜진다', () => {
    const { meta, storage } = rig();
    meta.setSettings({ master: 0.1 });
    expect(meta.persistent).toBe(true);
    storage.broken = true;
    vi.advanceTimersByTime(1000);
    meta.setSettings({ master: 0.2 });
    expect(meta.persistent).toBe(false);
    expect(meta.save.value.settings.master).toBe(0.2);
    storage.broken = false;
    vi.advanceTimersByTime(1000);
    meta.setSettings({ master: 0.3 });
    expect(meta.persistent).toBe(true);
    expect(stored(storage).settings.master).toBe(0.3);
  });

  it('자리가 모자라면 이어하기 판을 빼고 진행만이라도 쓴다', () => {
    const { meta, storage } = rig();
    meta.applyRunResult(result({ feathers: 64, kills: 0 }), story);
    vi.advanceTimersByTime(1000);
    storage.quota = 20_000;
    meta.saveRun({ v: 1, config: { mode: 'story', depth: 0 }, state: { blob: 'x'.repeat(50_000) }, savedAt: 1 });
    expect(meta.persistent).toBe(true);
    expect(stored(storage).run).toBeNull();
    expect(stored(storage).feathers).toBe(64);
    // 이번 방문 동안은 이어하기 판을 기억한다
    expect(meta.savedRun()).not.toBeNull();
  });
});

describe('판 올림', () => {
  it('지금 판의 저장은 그대로 지나간다', () => {
    const raw = { v: SAVE_VERSION, feathers: 3 };
    expect(migrate(raw)).toEqual({ ok: true, data: raw });
  });

  it('판 번호가 없는 저장은 1판으로 본다', () => {
    expect(STEPS[0]).toBeTypeOf('function');
    expect(migrate({ feathers: 8 }, STEPS, 1)).toEqual({ ok: true, data: { v: 1, feathers: 8 } });
    const storage = new FakeStorage();
    storage.data.set(SAVE_KEY, JSON.stringify({ feathers: 8, eggs: 1 }));
    expect(rig({ storage }).meta.save.value).toMatchObject({ v: 1, feathers: 8, eggs: 1 });
  });

  it('걸음을 더하면 옛 저장이 차례로 올라간다', () => {
    const steps: Record<number, MigrationStep> = {
      ...STEPS,
      1: (d) => ({ ...d, v: 2, plumes: d.feathers, feathers: undefined }),
      2: (d) => ({ ...d, v: 3, plumes: (d.plumes as number) * 10 }),
    };
    expect(migrate({ v: 1, feathers: 7 }, steps, 3)).toEqual({ ok: true, data: { v: 3, plumes: 70 } });
    expect(migrate({ v: 2, plumes: 7 }, steps, 3)).toEqual({ ok: true, data: { v: 3, plumes: 70 } });
    expect(migrate({ feathers: 2 }, steps, 3)).toEqual({ ok: true, data: { v: 3, plumes: 20 } });
  });

  it('올릴 수 없는 것들', () => {
    expect(migrate('text')).toEqual({ ok: false, why: 'shape' });
    expect(migrate(null)).toEqual({ ok: false, why: 'shape' });
    expect(migrate([])).toEqual({ ok: false, why: 'shape' });
    expect(migrate({ v: SAVE_VERSION + 1 })).toEqual({ ok: false, why: 'newer' });
    expect(migrate({ v: 1 }, STEPS, 3)).toEqual({ ok: false, why: 'gap' });
    expect(migrate({ v: 1 }, { 1: (d) => d }, 2)).toEqual({ ok: false, why: 'gap' });
    expect(
      migrate({ v: 1 }, { 1: () => { throw new Error('boom'); } }, 2),
    ).toEqual({ ok: false, why: 'shape' });
  });

  it('이 게임보다 새 판의 저장은 보여 주기만 하고 덮어쓰지 않는다', () => {
    const storage = new FakeStorage();
    const newer = JSON.stringify({ ...freshSave(1), v: SAVE_VERSION + 1, feathers: 321, future: { a: 1 } });
    storage.data.set(SAVE_KEY, newer);
    const { meta } = rig({ storage });
    expect(meta.save.value.feathers).toBe(321);
    expect(meta.persistent).toBe(false);
    meta.applyRunResult(result({ feathers: 10, kills: 0 }), story);
    meta.flush();
    vi.advanceTimersByTime(5000);
    expect(storage.data.get(SAVE_KEY)).toBe(newer);
    expect(meta.save.value.feathers).toBe(331);
  });
});

describe('내보내기와 가져오기', () => {
  function played(): ReturnType<typeof rig> {
    const r = rig();
    r.meta.applyRunResult(
      result({ won: true, act: 5, feathers: 400, eggs: 2, accountXp: 2400, bossKills: ['t.boss'], counters: { 'kill:byeongari': 80 } }),
      story,
    );
    r.meta.buyUpgrade(HIDE.id);
    r.meta.setSettings({ nickname: '부엉이', music: 0.1 });
    r.meta.markStory('intro');
    return r;
  }

  it('내보낸 글을 다른 기기에서 가져오면 같은 저장이 된다', () => {
    const { meta } = played();
    const code = meta.exportCode();
    expect(code).toMatch(/^CD1\.[A-Za-z0-9_-]+\.[a-z0-9]{14}$/);

    const other = rig();
    expect(other.meta.importCode(code)).toBe(true);
    expect(other.meta.save.value).toEqual({ ...meta.save.value, updatedAt: other.meta.save.value.updatedAt });
    expect(stored(other.storage).feathers).toBe(meta.save.value.feathers);
    expect(other.meta.upgradeRank(HIDE.id)).toBe(1);
    expect(other.meta.isUnlocked({ id: 't.yeou', unlock: 't.firstWin' })).toBe(true);
  });

  it('이어하기 판은 싣지 않는다', () => {
    const { meta } = played();
    meta.saveRun({ v: 1, config: { mode: 'story', depth: 0 }, state: { big: 'x'.repeat(5000) }, savedAt: 1 });
    const code = meta.exportCode();
    const decoded = decodeCode(code);
    expect(decoded.ok && (decoded.data as SaveData).run).toBeNull();
    expect(code.length).toBeLessThan(4000);
    expect(meta.savedRun()).not.toBeNull();
  });

  it('손댄 글은 받지 않고, 저장은 그대로다', () => {
    const { meta } = played();
    const code = meta.exportCode();
    const other = rig();
    const before = other.meta.save.value;
    const writes = other.storage.count(SAVE_KEY);
    const mid = Math.floor(code.length / 2);
    const flipped = code.slice(0, mid) + (code[mid] === 'A' ? 'B' : 'A') + code.slice(mid + 1);
    for (const bad of [flipped, code.slice(0, -1), code.slice(4), `${code}x`, '', 'CD1..', '첫닭', code.replace('CD1', 'CD9')]) {
      expect(other.meta.importCode(bad), bad.slice(0, 20)).toBe(false);
    }
    expect(other.meta.save.value).toBe(before);
    expect(other.storage.count(SAVE_KEY)).toBe(writes);
    expect(other.storage.data.has(REPLACED_KEY)).toBe(false);
  });

  it('검사값을 맞춰도 저장이 아니거나 새 판이면 받지 않는다', () => {
    const { meta } = rig();
    expect(meta.importCode(encodeCode({ hello: 'world' }))).toBe(false);
    expect(meta.importCode(encodeCode([1, 2, 3]))).toBe(false);
    expect(meta.importCode(encodeCode({ ...freshSave(1), v: SAVE_VERSION + 1 }))).toBe(false);
    expect(meta.importCode(encodeCode({ ...freshSave(1), v: 0 }))).toBe(false);
    expect(meta.importCode(encodeCode({ ...freshSave(1), v: '1' }))).toBe(false);
    expect(meta.importCode(encodeCode({ ...freshSave(1), feathers: 12 }))).toBe(true);
    expect(meta.save.value.feathers).toBe(12);
  });

  it('가져온 글 안의 틀린 칸은 걸러진다', () => {
    const { meta } = rig();
    expect(meta.importCode(encodeCode({ v: 1, feathers: -999, eggs: 1e9 + 0.5, account: { xp: 900, level: 77 } }))).toBe(true);
    expect(meta.save.value.feathers).toBe(0);
    expect(meta.save.value.account).toEqual({ xp: 900, level: accountLevelAt(900) });
  });

  it('붙여 넣다 줄이 바뀐 글도 읽는다', () => {
    const { meta } = played();
    const code = meta.exportCode();
    const wrapped = code.replace(/(.{40})/g, '$1\n');
    const other = rig();
    expect(other.meta.importCode(`  ${wrapped}  `)).toBe(true);
    expect(other.meta.save.value.feathers).toBe(meta.save.value.feathers);
  });

  it('가져오기 직전의 저장을 한 벌 남겨 두고, 되돌릴 수 있다', () => {
    const mine = played();
    const theirs = rig();
    theirs.meta.applyRunResult(result({ feathers: 5, kills: 0 }), story);
    const mineBefore = mine.meta.save.value;

    expect(mine.meta.importCode(theirs.meta.exportCode())).toBe(true);
    expect(mine.meta.save.value.feathers).toBe(5);
    expect((JSON.parse(mine.storage.data.get(REPLACED_KEY)!) as SaveData).feathers).toBe(mineBefore.feathers);

    expect(mine.meta.restoreReplaced()).toBe(true);
    expect(mine.meta.save.value.feathers).toBe(mineBefore.feathers);
    expect(mine.meta.save.value.settings.nickname).toBe('부엉이');
    // 한 번 더 부르면 방금 것으로 돌아간다
    expect(mine.meta.restoreReplaced()).toBe(true);
    expect(mine.meta.save.value.feathers).toBe(5);
    expect(rig().meta.restoreReplaced()).toBe(false);
  });
});

describe('초기화', () => {
  it('진행은 지우고 이 기기의 설정은 남긴다', () => {
    const { meta, storage } = rig();
    meta.applyRunResult(result({ won: true, feathers: 300, kills: 500 }), story);
    meta.setSettings({ master: 0.3, nickname: '도깨비', seenGuide: true, keys: { ...meta.save.value.settings.keys, fire: ['KeyK'] } });
    meta.saveRun({ v: 1, config: {}, state: {}, savedAt: 1 });
    const before = meta.save.value;

    meta.reset();
    const s = meta.save.value;
    expect(s.feathers).toBe(0);
    expect(s.account).toEqual({ xp: 0, level: 1 });
    expect(s.achievements).toEqual({});
    expect(s.counters.kills).toBeUndefined();
    expect(s.mastery).toEqual({});
    expect(s.run).toBeNull();
    expect(s.settings.master).toBe(0.3);
    expect(s.settings.nickname).toBe('도깨비');
    expect(s.settings.keys.fire).toEqual(['KeyK']);
    expect(s.settings.seenGuide).toBe(false);
    expect(stored(storage).feathers).toBe(0);
    expect((JSON.parse(storage.data.get(REPLACED_KEY)!) as SaveData).feathers).toBe(before.feathers);
  });
});

describe('호스트 페이지', () => {
  it('저장소가 비어 있으면 호스트가 내준 저장으로 시작한다', () => {
    const host = { save: JSON.stringify({ ...freshSave(1), feathers: 42 }) };
    const { meta, storage } = rig({ host });
    expect(meta.save.value.feathers).toBe(42);
    // 읽어 온 것을 저장소에도 옮겨 적는다
    expect(stored(storage).feathers).toBe(42);
  });

  it('객체로 주어도, 내보낸 글로 주어도 읽는다', () => {
    expect(rig({ host: { save: { ...freshSave(1), eggs: 4 } } }).meta.save.value.eggs).toBe(4);
    const code = encodeCode({ ...freshSave(1), eggs: 6 });
    expect(rig({ host: { save: code } }).meta.save.value.eggs).toBe(6);
  });

  it('저장소에 저장이 있으면 그것이 먼저다', () => {
    const storage = new FakeStorage();
    storage.data.set(SAVE_KEY, JSON.stringify({ ...freshSave(1), feathers: 7 }));
    const { meta } = rig({ storage, host: { save: JSON.stringify({ ...freshSave(1), feathers: 42 }) } });
    expect(meta.save.value.feathers).toBe(7);
  });

  it('호스트의 것이 이상하면 없는 셈 친다', () => {
    for (const save of ['nonsense', 17, null, { v: 99 }, '{"v":']) {
      const { meta } = rig({ host: { save } });
      expect(meta.save.value.feathers).toBe(0);
    }
    const throwing = createMeta({
      storage: new FakeStorage(),
      page: null,
      host: () => {
        throw new Error('no host');
      },
    });
    expect(() => throwing.load()).not.toThrow();
    throwing.setSettings({ sfx: 0.2 });
    expect(throwing.save.value.settings.sfx).toBe(0.2);
  });

  it('저장소가 막혔을 때는 호스트 주머니가 다음 방문으로 이어 준다', () => {
    const storage = new FakeStorage();
    storage.broken = true;
    const host: Record<string, unknown> = {};
    const first = rig({ storage, host });
    first.meta.applyRunResult(result({ feathers: 88, kills: 0 }), story);
    first.meta.flush();
    expect(typeof host.save).toBe('string');

    const second = rig({ storage, host });
    expect(second.meta.persistent).toBe(false);
    expect(second.meta.save.value.feathers).toBe(88);
  });

  it('망가진 저장소 + 성한 호스트 저장이면 호스트 것을 쓴다', () => {
    const storage = new FakeStorage();
    storage.data.set(SAVE_KEY, 'garbage');
    const { meta } = rig({ storage, host: { save: JSON.stringify({ ...freshSave(1), feathers: 11 }) } });
    expect(meta.save.value.feathers).toBe(11);
    expect(storage.data.get(BROKEN_KEY)).toBe('garbage');
  });
});

describe('다른 탭', () => {
  it('다른 탭이 더 새로 저장하면 따라간다', () => {
    const storage = new FakeStorage();
    const a = rig({ storage });
    const b = rig({ storage });
    vi.advanceTimersByTime(1000);
    b.meta.applyRunResult(result({ feathers: 60, kills: 0 }), story);
    b.meta.flush();
    a.page.fire('storage', { key: SAVE_KEY, newValue: storage.data.get(SAVE_KEY) });
    expect(a.meta.save.value.feathers).toBe(60);
  });

  it('이쪽에 밀린 변화가 있거나 저쪽이 더 옛것이면 따라가지 않는다', () => {
    const storage = new FakeStorage();
    const a = rig({ storage });
    const old = JSON.stringify({ ...freshSave(1), feathers: 999, updatedAt: 1 });
    a.meta.setSettings({ master: 0.4 });
    a.meta.setSettings({ master: 0.5 });
    a.page.fire('storage', { key: SAVE_KEY, newValue: JSON.stringify({ ...freshSave(1), feathers: 999, updatedAt: Date.now() + 5 }) });
    expect(a.meta.save.value.feathers).toBe(0);
    a.meta.flush();
    a.page.fire('storage', { key: SAVE_KEY, newValue: old });
    a.page.fire('storage', { key: 'other', newValue: old });
    a.page.fire('storage', { key: SAVE_KEY, newValue: 'garbage' });
    a.page.fire('storage', { key: SAVE_KEY, newValue: null });
    expect(a.meta.save.value.feathers).toBe(0);
    expect(a.meta.save.value.settings.master).toBe(0.5);
  });
});
