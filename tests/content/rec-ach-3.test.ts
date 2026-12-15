/**
 * 업적 묶음 AC5 · AC6: 밤손님 9 · 각성 3 · 서열 9 · 한 판의 기록 3 (docs/plan/meta.md §4).
 * 이 묶음의 파일만 싣는다. 다른 묶음이 같은 폴더에 쓰는 중이라 그쪽 파일에 기대지 않는다.
 * 카운터는 게임이 쓰는 길 그대로 판 결과(RunResult)로 넣고, 굴(createMeta → applyRunResult → settle)이 거두게 한다.
 */
import { describe, expect, it } from 'vitest';
import { createMeta } from '@/meta';
import type { Meta, RunRewards } from '@/meta';
import { Achievements } from '@/sim/registry';
import type { AchievementDef, RunResult } from '@/sim/types';

const modules = import.meta.glob<{ default: AchievementDef }>(
  [
    '/src/content/achievements/ach-win-jokjebi.ts',
    '/src/content/achievements/ach-win-yeou.ts',
    '/src/content/achievements/ach-win-bueongi.ts',
    '/src/content/achievements/ach-win-sak.ts',
    '/src/content/achievements/ach-win-dokkaebi.ts',
    '/src/content/achievements/ach-win-neoguri.ts',
    '/src/content/achievements/ach-win-dukkeobi.ts',
    '/src/content/achievements/ach-win-horangi.ts',
    '/src/content/achievements/ach-ilgopsonnim.ts',
    '/src/content/achievements/ach-nuntteugi.ts',
    '/src/content/achievements/ach-gutpan.ts',
    '/src/content/achievements/ach-dununtteugi.ts',
    '/src/content/achievements/ach-jeongmatneun.ts',
    '/src/content/achievements/ach-satba.ts',
    '/src/content/achievements/ach-daejangsanyang.ts',
    '/src/content/achievements/ach-byeotsujip.ts',
    '/src/content/achievements/ach-sedaejjae.ts',
    '/src/content/achievements/ach-nedaejjae.ts',
    '/src/content/achievements/ach-jongson.ts',
    '/src/content/achievements/ach-daega.ts',
    '/src/content/achievements/ach-jeongye.ts',
    '/src/content/achievements/ach-seoreungogae.ts',
    '/src/content/achievements/ach-sonimojara.ts',
    '/src/content/achievements/ach-swingogae.ts',
  ],
  { eager: true },
);

/** 폴더에 있는 업적 파일 이름(싣지 않고 이름만). 자동 등록은 `_` 로 시작하지 않는 .ts 를 전부 읽는다 */
const folder = Object.keys(import.meta.glob('/src/content/achievements/*.ts'));

interface Row {
  id: string;
  name: string;
  desc: string;
  counter: string;
  gte: number;
  feathers: number;
  eggs: number;
  hidden: boolean;
}

const row = (
  id: string,
  name: string,
  desc: string,
  counter: string,
  gte: number,
  feathers: number,
  eggs = 0,
  hidden = false,
): Row => ({ id, name, desc, counter, gte, feathers, eggs, hidden });

/** 설계서의 표 (meta.md §4 밤손님 · 각성 · 서열 · 한 판의 기록) */
const PLAN: Row[] = [
  // 밤손님 9
  row('ach.win.jokjebi', '단골 대접', '족제비로 밤을 지킨다.', 'win:jokjebi', 1, 80, 1),
  row('ach.win.yeou', '꼬리 아홉', '여우로 밤을 지킨다.', 'win:yeou', 1, 80, 1),
  row('ach.win.bueongi', '소리 없이', '부엉이로 밤을 지킨다.', 'win:bueongi', 1, 80, 1),
  row('ach.win.sak', '발톱 자국', '삵으로 밤을 지킨다.', 'win:sak', 1, 80, 1),
  row('ach.win.dokkaebi', '모래판 주인', '도깨비로 밤을 지킨다.', 'win:dokkaebi', 1, 80, 1),
  row('ach.win.neoguri', '덫 값', '너구리로 밤을 지킨다.', 'win:neoguri', 1, 80, 1),
  row('ach.win.dukkeobi', '헌 집 새 집', '두꺼비로 밤을 지킨다.', 'win:dukkeobi', 1, 80, 1),
  row('ach.win.horangi', '곶감보다 무섭다', '호랑이로 밤을 지킨다.', 'win:horangi', 1, 80, 1, true),
  row('ach.ilgopsonnim', '일곱 손님', '일곱 밤손님으로 한 번씩 밤을 지킨다.', 'max:roster', 7, 300, 5),
  // 각성 3
  row('ach.nuntteugi', '세 번 눈뜨기', '각성이나 비기를 3번 연다.', 'awakens', 3, 60),
  row('ach.gutpan', '굿 한 판', '각성이나 비기를 5번 연다.', 'awakens', 5, 80),
  row('ach.dununtteugi', '두 눈 뜨기', '한 판에서 각성이나 비기를 둘 연다.', 'max:awakensRun', 2, 150, 1, true),
  // 서열 9
  row('ach.jeongmatneun', '정 맞는 돌', '대장닭을 400마리 잡는다.', 'usurps', 400, 40),
  row('ach.satba', '샅바 싸움', '대장닭을 1,000마리 잡는다.', 'usurps', 1000, 60),
  row('ach.daejangsanyang', '대장 사냥꾼', '대장닭을 3,000마리 잡는다.', 'usurps', 3000, 100),
  row('ach.byeotsujip', '볏 수집가', '대장닭을 20,000마리 잡는다.', 'usurps', 20000, 400, 5),
  row('ach.sedaejjae', '세 대째', '한 무리의 대장을 세 번 갈아 치운다.', 'max:usurpChain', 3, 50),
  row('ach.nedaejjae', '네 대째', '한 무리의 대장을 네 번 갈아 치운다.', 'max:usurpChain', 4, 70),
  row('ach.jongson', '다섯 대 종손', '한 무리의 대장을 다섯 번 갈아 치운다.', 'max:usurpChain', 5, 100),
  row('ach.daega', '대가 끊겼다', '한 무리의 대장을 일곱 번 갈아 치운다.', 'max:usurpChain', 7, 300, 3, true),
  row('ach.jeongye', '정예 사냥', '정예를 15마리 잡는다.', 'eliteKills', 15, 40),
  // 한 판의 기록 3
  row('ach.seoreungogae', '서른 고개', '한 판에서 30단계에 오른다.', 'max:level', 30, 80),
  row('ach.sonimojara', '손이 모자라다', '한 판에 패를 30장 쥔다.', 'max:cardsHeld', 30, 150, 1, true),
  row('ach.swingogae', '쉰 고개', '한 판에서 50단계에 오른다.', 'max:level', 50, 300, 3, true),
];

/** 호랑이를 뺀 밤손님 일곱. 「일곱 손님」 이 호랑이를 연다 */
const SEVEN = ['jokjebi', 'yeou', 'bueongi', 'sak', 'dokkaebi', 'neoguri', 'dukkeobi'];

const MINE = new Set(PLAN.map((r) => r.id));
const fileOf = (id: string): string => `/src/content/achievements/${id.replace(/\./g, '-')}.ts`;
const len = (s: string): number => [...s].length;
const plan = (id: string): Row => PLAN.find((r) => r.id === id)!;

// ── 굴 ─────────────────────────────────────────────────────────────────────

/** 저장소 없이 도는 굴 하나 */
function freshMeta(): Meta {
  const meta = createMeta({ storage: null, page: null, host: () => null, now: () => 1_000 });
  meta.load();
  return meta;
}

interface Finish extends Partial<Omit<RunResult, 'build'>> {
  /** 그 판의 밤손님 */
  charId?: string;
}

/** 판 결과 하나. 깃털 · 황금알은 0 으로 두어 업적 보상만 보이게 한다 */
function result(f: Finish = {}): RunResult {
  const { charId = 'jokjebi', ...over } = f;
  return {
    won: false,
    act: 3,
    depth: 0,
    time: 900,
    kills: 0,
    bossKills: [],
    killedBy: null,
    level: 10,
    feathers: 0,
    eggs: 0,
    accountXp: 0,
    counters: {},
    build: {
      charId,
      weapon: { defId: 'saechong', level: 3, awakened: false, cd: 0, charge: 0, shots: 0 },
      skills: [],
      cards: [],
      sets: [],
    },
    ...over,
  };
}

const story = { mode: 'story', depth: 0 } as const;

interface Step {
  rewards: RunRewards;
  /** 이 판으로 늘어난 깃털 · 황금알 (저장에서 읽는다) */
  feathers: number;
  eggs: number;
}

/** 판 하나를 굴에 들이고, 저장에 실제로 들어온 깃털 · 황금알을 함께 돌려준다 */
function play(meta: Meta, f: Finish = {}): Step {
  const before = meta.save.value;
  const rewards = meta.applyRunResult(result(f), story);
  const after = meta.save.value;
  return { rewards, feathers: after.feathers - before.feathers, eggs: after.eggs - before.eggs };
}

/** 그 판에서 이룬 업적의 보상이 저장에 그대로 들어왔다 */
function expectPaid(step: Step): void {
  let feathers = 0;
  let eggs = step.rewards.firstKills?.length ?? 0;
  for (const id of step.rewards.achievements) {
    const def = Achievements.get(id);
    feathers += def.reward?.feathers ?? 0;
    eggs += def.reward?.eggs ?? 0;
  }
  expect(step.feathers).toBe(feathers);
  expect(step.eggs).toBe(eggs);
  expect(step.rewards.feathers).toBe(feathers);
  expect(step.rewards.eggs).toBe(eggs);
}

const done = (meta: Meta, id: string): boolean => Object.prototype.hasOwnProperty.call(meta.save.value.achievements, id);
const mineIn = (step: Step): string[] => step.rewards.achievements.filter((id) => MINE.has(id)).sort();
const sum = (ids: string[]): { feathers: number; eggs: number } => ({
  feathers: ids.reduce((n, id) => n + plan(id).feathers, 0),
  eggs: ids.reduce((n, id) => n + plan(id).eggs, 0),
});

/**
 * 굴이 max:roster 를 숙련 기록에서 스스로 적는가(INDEX §2.2.4, 엔진 묶음 E5).
 * 들기 전에는 판 결과가 알려 준 값으로만 시험하고, 들고 나면 이긴 밤손님 일곱으로도 시험한다.
 */
const STAMPS_ROSTER = ((): boolean => {
  const meta = freshMeta();
  play(meta, { won: true });
  return meta.save.value.counters['max:roster'] === 1;
})();

// ── 등록 ────────────────────────────────────────────────────────────────────

describe('업적 AC5 · AC6: 등록', () => {
  it('설계서의 스물넷이 파일 이름 그대로 실린다', () => {
    expect(PLAN).toHaveLength(24);
    expect(MINE.size).toBe(24);
    for (const r of PLAN) {
      const file = fileOf(r.id);
      expect(modules[file], file).toBeDefined();
      expect(modules[file]!.default.id).toBe(r.id);
      expect(modules[file]!.default).toBe(Achievements.get(r.id));
      expect(folder).toContain(file);
    }
    expect(Object.keys(modules)).toHaveLength(PLAN.length);
  });

  it.each(PLAN)('$id: 이름 · 한 줄 · 조건 · 보상 · 숨김이 표와 같다', (r) => {
    const def = Achievements.get(r.id);
    expect(def.name).toEqual({ ko: r.name });
    expect(def.desc).toEqual({ ko: r.desc });
    expect(def.goal).toEqual({ counter: r.counter, gte: r.gte });
    expect(def.reward).toEqual(r.eggs > 0 ? { feathers: r.feathers, eggs: r.eggs } : { feathers: r.feathers });
    expect(def.hidden === true).toBe(r.hidden);
    // 보상은 화면이 reward 에서 읽는다. 더 보기 줄은 두지 않는다
    expect(def.detail).toBeUndefined();
  });

  it('화면 글: 이름 10자 · 한 줄 34자 안, 해라체로 끝나고 쓰지 않는 꼴이 없다', () => {
    for (const r of PLAN) {
      const { name, desc } = Achievements.get(r.id);
      expect(len(name.ko), `${r.id} "${name.ko}"`).toBeLessThanOrEqual(10);
      expect(len(desc.ko), `${r.id} "${desc.ko}"`).toBeLessThanOrEqual(34);
      expect(name.ko.trim()).toBe(name.ko);
      expect(desc.ko.trim()).toBe(desc.ko);
      expect(desc.ko, r.id).toMatch(/다\.$/);
      for (const t of [name.ko, desc.ko]) {
        expect(/[—…!]|\.\.\.|\p{Extended_Pictographic}/u.test(t), `${r.id} "${t}"`).toBe(false);
        expect(/엘리트|스킬|레벨|스테이지|아이템|당신/.test(t), `${r.id} "${t}"`).toBe(false);
      }
    }
  });

  it('숨긴 것은 다섯: 호랑이 · 한 판의 두 각성 · 일곱 대째 · 패 서른 장 · 쉰 고개', () => {
    const hidden = PLAN.filter((r) => Achievements.get(r.id).hidden === true).map((r) => r.id);
    expect(hidden).toEqual(['ach.win.horangi', 'ach.dununtteugi', 'ach.daega', 'ach.sonimojara', 'ach.swingogae']);
  });

  it('보상 합: 깃털 2,920 · 황금알 26 (등록된 정의에서 센다)', () => {
    let feathers = 0;
    let eggs = 0;
    for (const r of PLAN) {
      const reward = Achievements.get(r.id).reward;
      feathers += reward?.feathers ?? 0;
      eggs += reward?.eggs ?? 0;
    }
    expect({ feathers, eggs }).toEqual({ feathers: 2920, eggs: 26 });
    expect(sum(PLAN.map((r) => r.id))).toEqual({ feathers, eggs });
  });
});

// ── 카운터 종류마다 굴을 거쳐 이룬다 ─────────────────────────────────────────

describe('업적 AC5 · AC6: 판 결과로 이룬다', () => {
  it('win:<밤손님> · 그 밤손님으로 이긴 판만 그 업적을 채운다', () => {
    const wins = PLAN.filter((r) => r.counter.startsWith('win:'));
    expect(wins.map((r) => r.counter.slice(4))).toEqual([...SEVEN, 'horangi']);
    for (const r of wins) {
      const charId = r.counter.slice(4);
      const other = charId === 'jokjebi' ? 'yeou' : 'jokjebi';
      const meta = freshMeta();
      // 그 밤손님으로 진 판은 세지 않는다
      expect(mineIn(play(meta, { charId, act: 5 }))).toEqual([]);
      expect(meta.save.value.counters[r.counter]).toBeUndefined();
      // 다른 밤손님으로 이긴 판은 그쪽 업적만 채운다
      const elsewhere = play(meta, { charId: other, won: true, act: 5 });
      expect(mineIn(elsewhere)).toEqual([`ach.win.${other}`]);
      expect(done(meta, r.id)).toBe(false);
      // 판 결과의 밤손님(build.charId)만으로 굴이 win:<id> 를 적는다
      const hit = play(meta, { charId, won: true, act: 5 });
      expect(meta.save.value.counters[r.counter]).toBe(1);
      expect(mineIn(hit)).toEqual([r.id]);
      expect(hit.feathers).toBe(80);
      expect(hit.eggs).toBe(1);
      expect(meta.save.value.fresh).toContain(r.id);
      expectPaid(hit);
      // 두 번째로 이겨도 다시 주지 않는다
      const again = play(meta, { charId, won: true, act: 5 });
      expect(mineIn(again)).toEqual([]);
      expect(again.feathers).toBe(0);
    }
  });

  it('max:roster · 판이 알려 준 값이 일곱에 닿으면 「일곱 손님」', () => {
    const meta = freshMeta();
    expect(mineIn(play(meta, { counters: { 'max:roster': 6 } }))).toEqual([]);
    expect(mineIn(play(meta, { counters: { 'max:roster': 6 } }))).toEqual([]);
    expect(meta.save.value.counters['max:roster']).toBe(6);
    expect(done(meta, 'ach.ilgopsonnim')).toBe(false);
    const seventh = play(meta, { counters: { 'max:roster': 7 } });
    expect(mineIn(seventh)).toEqual(['ach.ilgopsonnim']);
    expect(seventh.feathers).toBe(300);
    expect(seventh.eggs).toBe(5);
    expectPaid(seventh);
  });

  it.runIf(STAMPS_ROSTER)('max:roster · 굴이 숙련 기록에서 센다: 한 밤손님으로 여러 번 이겨도 하나, 일곱째 밤손님에서 「일곱 손님」', () => {
    const meta = freshMeta();
    for (let i = 0; i < 3; i++) play(meta, { charId: 'jokjebi', won: true, act: 5 });
    expect(meta.save.value.counters['max:roster']).toBe(1);
    // 진 판의 밤손님은 세지 않는다
    play(meta, { charId: 'horangi', act: 5 });
    expect(meta.save.value.counters['max:roster']).toBe(1);
    for (const charId of SEVEN.slice(1, 6)) {
      const step = play(meta, { charId, won: true, act: 5 });
      expect(mineIn(step)).toEqual([`ach.win.${charId}`]);
    }
    expect(meta.save.value.counters['max:roster']).toBe(6);
    expect(done(meta, 'ach.ilgopsonnim')).toBe(false);
    const last = play(meta, { charId: SEVEN[6]!, won: true, act: 5 });
    expect(meta.save.value.counters['max:roster']).toBe(7);
    expect(mineIn(last)).toEqual(['ach.ilgopsonnim', `ach.win.${SEVEN[6]}`].sort());
    expect(last.feathers).toBe(300 + 80);
    expect(last.eggs).toBe(5 + 1);
    expectPaid(last);
  });

  it('awakens · max:awakensRun · 여러 판에 나눠 연 각성은 「세 번 눈뜨기」 「굿 한 판」 만 채운다', () => {
    const meta = freshMeta();
    const once = { counters: { awakens: 1, 'max:awakensRun': 1 } };
    expect(mineIn(play(meta, once))).toEqual([]);
    expect(mineIn(play(meta, once))).toEqual([]);
    const third = play(meta, once);
    expect(meta.save.value.counters.awakens).toBe(3);
    expect(mineIn(third)).toEqual(['ach.nuntteugi']);
    expect(third.feathers).toBe(60);
    expectPaid(third);
    // 각성 없는 판은 아무것도 바꾸지 않는다
    expect(mineIn(play(meta))).toEqual([]);
    expect(mineIn(play(meta, once))).toEqual([]);
    expect(meta.save.value.counters.awakens).toBe(4);
    expect(meta.save.value.counters['max:awakensRun']).toBe(1);
    expect(done(meta, 'ach.dununtteugi')).toBe(false);
    // 한 판에 둘을 열면 다섯째와 둘째 눈이 함께
    const both = play(meta, { counters: { awakens: 2, 'max:awakensRun': 2 } });
    expect(meta.save.value.counters.awakens).toBe(6);
    expect(mineIn(both)).toEqual(['ach.dununtteugi', 'ach.gutpan']);
    expect(both.feathers).toBe(80 + 150);
    expect(both.eggs).toBe(1);
    expectPaid(both);
  });

  it('usurps · 대장닭 400 · 1,000 · 3,000 · 20,000 에서 차례로 열린다', () => {
    const meta = freshMeta();
    const steps: Array<[number, string[]]> = [
      [399, []],
      [1, ['ach.jeongmatneun']],
      [599, []],
      [1, ['ach.satba']],
      [1999, []],
      [1, ['ach.daejangsanyang']],
      [16999, []],
      [1, ['ach.byeotsujip']],
    ];
    let total = 0;
    for (const [usurps, expected] of steps) {
      total += usurps;
      const step = play(meta, { counters: { usurps } });
      expect(meta.save.value.counters.usurps).toBe(total);
      expect(mineIn(step)).toEqual(expected);
      expectPaid(step);
    }
    expect(total).toBe(20000);
    // 한 판에 몰아 잡아도 넷이 한꺼번에 열리고 보상도 넷 몫이다
    const rush = play(freshMeta(), { counters: { usurps: 20000 } });
    expect(mineIn(rush)).toEqual(['ach.byeotsujip', 'ach.daejangsanyang', 'ach.jeongmatneun', 'ach.satba']);
    expect(rush.feathers).toBe(40 + 60 + 100 + 400);
    expect(rush.eggs).toBe(5);
  });

  it('max:usurpChain · 한 무리의 가장 긴 줄만 남는다. 여섯 대째를 여러 판 해도 「대가 끊겼다」 가 아니다', () => {
    const meta = freshMeta();
    const chain = (n: number): Finish => ({ counters: { usurps: n, 'max:usurpChain': n } });
    expect(mineIn(play(meta, chain(2)))).toEqual([]);
    expect(mineIn(play(meta, chain(2)))).toEqual([]);
    expect(meta.save.value.counters['max:usurpChain']).toBe(2);
    expect(mineIn(play(meta, chain(3)))).toEqual(['ach.sedaejjae']);
    expect(mineIn(play(meta, chain(4)))).toEqual(['ach.nedaejjae']);
    const six = play(meta, chain(6));
    expect(mineIn(six)).toEqual(['ach.jongson']);
    expectPaid(six);
    expect(mineIn(play(meta, chain(6)))).toEqual([]);
    expect(mineIn(play(meta, chain(5)))).toEqual([]);
    expect(meta.save.value.counters['max:usurpChain']).toBe(6);
    expect(done(meta, 'ach.daega')).toBe(false);
    const seven = play(meta, chain(7));
    expect(mineIn(seven)).toEqual(['ach.daega']);
    expect(seven.feathers).toBe(300);
    expect(seven.eggs).toBe(3);
    expectPaid(seven);
  });

  it('eliteKills · 여러 판의 정예를 더해 열다섯째에 「정예 사냥」', () => {
    const meta = freshMeta();
    expect(mineIn(play(meta, { counters: { eliteKills: 6 } }))).toEqual([]);
    expect(mineIn(play(meta, { counters: { eliteKills: 8 } }))).toEqual([]);
    expect(meta.save.value.counters.eliteKills).toBe(14);
    const last = play(meta, { counters: { eliteKills: 3 } });
    expect(mineIn(last)).toEqual(['ach.jeongye']);
    expect(last.feathers).toBe(40);
    expectPaid(last);
  });

  it('max:level · 판 결과의 단계만으로 센다. 29단계 두 판은 서른이 아니고, 쉰은 한 판에서만', () => {
    const meta = freshMeta();
    expect(mineIn(play(meta, { level: 29 }))).toEqual([]);
    expect(mineIn(play(meta, { level: 29 }))).toEqual([]);
    expect(meta.save.value.counters['max:level']).toBe(29);
    const thirty = play(meta, { level: 31 });
    expect(mineIn(thirty)).toEqual(['ach.seoreungogae']);
    expect(thirty.feathers).toBe(80);
    expectPaid(thirty);
    expect(mineIn(play(meta, { level: 49 }))).toEqual([]);
    expect(done(meta, 'ach.swingogae')).toBe(false);
    const fifty = play(meta, { level: 50 });
    expect(mineIn(fifty)).toEqual(['ach.swingogae']);
    expect(fifty.feathers).toBe(300);
    expect(fifty.eggs).toBe(3);
    expectPaid(fifty);
    // 처음부터 50단계에 오른 판은 고개 둘을 한꺼번에 넘는다
    const leap = play(freshMeta(), { level: 52 });
    expect(mineIn(leap)).toEqual(['ach.seoreungogae', 'ach.swingogae']);
    expect(leap.feathers).toBe(80 + 300);
  });

  it('max:cardsHeld · 한 판에 쥔 패만 센다. 스무 장 두 판으로는 「손이 모자라다」 가 아니다', () => {
    const meta = freshMeta();
    expect(mineIn(play(meta, { counters: { cards: 20, 'max:cardsHeld': 20 } }))).toEqual([]);
    expect(mineIn(play(meta, { counters: { cards: 20, 'max:cardsHeld': 20 } }))).toEqual([]);
    expect(mineIn(play(meta, { counters: { cards: 29, 'max:cardsHeld': 29 } }))).toEqual([]);
    expect(meta.save.value.counters['max:cardsHeld']).toBe(29);
    expect(meta.save.value.counters.cards).toBe(69);
    const full = play(meta, { counters: { cards: 30, 'max:cardsHeld': 30 } });
    expect(mineIn(full)).toEqual(['ach.sonimojara']);
    expect(full.feathers).toBe(150);
    expect(full.eggs).toBe(1);
    expectPaid(full);
  });

  it.each(PLAN)('$id: 문턱 하나 아래에서는 열리지 않고, 문턱에서 열리며 보상을 준다', (r) => {
    const meta = freshMeta();
    // 문턱 바로 아래 (max: 는 0 도 "적힌 값"이다)
    if (r.gte > 1 || r.counter.startsWith('max:')) {
      const below = play(meta, { counters: { [r.counter]: r.gte - 1 } });
      expect(below.rewards.achievements).not.toContain(r.id);
      expect(done(meta, r.id)).toBe(false);
    }
    const delta: Record<string, number> = { [r.counter]: r.counter.startsWith('max:') ? r.gte : 1 };
    const step = play(meta, { counters: delta });
    expect(step.rewards.achievements).toContain(r.id);
    expect(meta.save.value.achievements[r.id]).toBe(1_000);
    expect(meta.save.value.counters[r.counter]).toBe(r.gte);
    expect(step.feathers).toBe(r.feathers);
    expect(step.eggs).toBe(r.eggs);
    expectPaid(step);
    // 한 번 이룬 것은 다시 주지 않는다
    const again = play(meta, { counters: delta });
    expect(again.rewards.achievements).not.toContain(r.id);
    expect(again.feathers).toBe(0);
  });
});
