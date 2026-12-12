/**
 * 업적 묶음 AC7 · AC8 (docs/plan/meta.md §4): 족보 7 · 오늘 밤 2 · 시간 3 · 엉뚱한 것 11.
 *
 * 이 묶음의 파일만 싣는다. 다른 묶음이 같은 폴더에 쓰는 중이어도 이 시험은 제 것만 본다.
 * 카운터는 게임이 쓰는 길 그대로 넣는다: 판 결과(RunResult)를 굴에 넘기고(createMeta → applyRunResult),
 * 놀이 시간은 addPlayTime, 오늘 밤은 buildRunConfig 로 판을 열어 굴이 씨앗의 날짜를 알게 한다.
 *
 * 굴이 스스로 적는 새 카운터 셋(max:setKinds · max:dailyStreak · lostTo:<id>)은 엔진 쪽이 지금 더하는 중이다.
 * 그 셋은 두 번 본다. 판이 알려 준 값으로 이루어지는가(늘 돈다), 굴이 판 결과에서 스스로 세어 내는가(굴이 그 카운터를
 * 적기 시작한 뒤부터 돈다. 아래 DERIVES_* 가 굴에 한 판을 넘겨 보고 정한다).
 */
import { describe, expect, it } from 'vitest';
import { createMeta } from '@/meta';
import type { Meta, RunInfo, RunRewards } from '@/meta';
import { Achievements } from '@/sim/registry';
import type { AchievementDef, RunConfig, RunResult } from '@/sim/types';

const modules = import.meta.glob<{ default: AchievementDef }>(
  [
    '/src/content/achievements/ach-baramjabi.ts',
    '/src/content/achievements/ach-heundeulgi.ts',
    '/src/content/achievements/ach-gudeunja.ts',
    '/src/content/achievements/ach-ssangpi.ts',
    '/src/content/achievements/ach-dokbak.ts',
    '/src/content/achievements/ach-jokbobaksa.ts',
    '/src/content/achievements/ach-godori.ts',
    '/src/content/achievements/ach-oneul.ts',
    '/src/content/achievements/ach-iregaegeun.ts',
    '/src/content/achievements/ach-sijin.ts',
    '/src/content/achievements/ach-baeksijin.ts',
    '/src/content/achievements/ach-obaeksijin.ts',
    '/src/content/achievements/ach-saebyeokhyeong.ts',
    '/src/content/achievements/ach-uneunai.ts',
    '/src/content/achievements/ach-yeokma.ts',
    '/src/content/achievements/ach-paeyoksim.ts',
    '/src/content/achievements/ach-chamgyeon.ts',
    '/src/content/achievements/ach-byeongari.ts',
    '/src/content/achievements/ach-gambyeolsa.ts',
    '/src/content/achievements/ach-byeondeok.ts',
    '/src/content/achievements/ach-hamkke.ts',
    '/src/content/achievements/ach-moksumahop.ts',
    '/src/content/achievements/ach-jukkkeutdeut.ts',
  ],
  { eager: true },
);

/** 폴더에 있는 업적 파일 이름(싣지 않고 이름만). 자동 등록은 `_` 로 시작하지 않는 .ts 를 전부 읽는다 */
const folder = Object.keys(import.meta.glob('/src/content/achievements/*.ts'));

// ── 설계서의 표 (meta.md §4 족보 · 오늘 밤 · 시간 · 엉뚱한 것) ─────────────────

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

const row = (id: string, name: string, desc: string, counter: string, gte: number, feathers: number, eggs = 0, hidden = false): Row => ({
  id,
  name,
  desc,
  counter,
  gte,
  feathers,
  eggs,
  hidden,
});

const PLAN: Row[] = [
  // 족보 7
  row('ach.baramjabi', '바람잡이 노릇', '바람잡이 족보를 맞춘다.', 'set:baramjabi', 1, 40),
  row('ach.heundeulgi', '세 번 흔들기', '흔들기 족보를 세 판에서 맞춘다.', 'set:heundeulgi', 3, 60),
  row('ach.gudeunja', '꽁꽁 세 판', '굳은자 족보를 세 판에서 맞춘다.', 'set:gudeunja', 3, 60),
  row('ach.ssangpi', '쌍피 한 쌍', '쌍피 족보를 맞춘다.', 'set:ssangpi', 1, 40),
  row('ach.dokbak', '독박 쓰기', '독박 족보를 맞춘다.', 'set:dokbak', 1, 100),
  row('ach.jokbobaksa', '족보 박사', '족보 24가지를 모두 맞춘다.', 'max:setKinds', 24, 600, 8),
  row('ach.godori', '새 다섯 마리', '고도리 족보를 맞춘다.', 'set:godori', 1, 150, 0, true),
  // 오늘 밤 2
  row('ach.oneul', '오늘은 지켰다', '오늘 밤을 끝까지 지킨다.', 'daily', 1, 80),
  row('ach.iregaegeun', '이레 개근', '7일 잇달아 오늘 밤에 나선다.', 'max:dailyStreak', 7, 200, 2),
  // 시간 3
  row('ach.sijin', '두 시진', '밤을 4시간 지샌다.', 'playSeconds', 14400, 40),
  row('ach.baeksijin', '백 시진', '밤을 200시간 지샌다.', 'playSeconds', 720000, 600, 5),
  row('ach.obaeksijin', '오백 시진', '밤을 1,000시간 지샌다.', 'playSeconds', 3600000, 1000, 20, true),
  // 엉뚱한 것 11
  row('ach.saebyeokhyeong', '새벽형', '날이 밝는 것을 100번 본다.', 'dawns', 100, 300, 3, true),
  row('ach.uneunai', '울어야 준다', '날이 밝는 것을 25번 본다.', 'dawns', 25, 80),
  row('ach.yeokma', '발 붙일 데 없다', '판을 300번 나선다.', 'runs', 300, 500, 5),
  row('ach.paeyoksim', '패 욕심', '패를 2,500장 받는다.', 'cards', 2500, 500, 5),
  row('ach.chamgyeon', '길목 참견', '사건을 40번 겪는다.', 'events', 40, 80),
  row('ach.byeongari', '병아리한테', '병아리에게 날이 밝는다.', 'lostTo:byeongari', 1, 50, 0, true),
  row('ach.gambyeolsa', '병아리 감별사', '병아리를 10,000마리 잡는다.', 'kill:byeongari', 10000, 200, 2, true),
  row('ach.byeondeok', '변덕쟁이', '변덕 셋을 켜고 밤을 지킨다.', 'max:whimsWon', 3, 200, 2),
  row('ach.hamkke', '둘이 지킨 밤', '함께하기로 밤을 지킨다.', 'coopWins', 1, 150, 2),
  row('ach.moksumahop', '목숨이 아홉', '되살아나기를 9번 쓴다.', 'revives', 9, 150, 1, true),
  row('ach.jukkkeutdeut', '변덕이 죽 끓듯', '변덕 여섯을 켜고 밤을 지킨다.', 'max:whimsWon', 6, 500, 5, true),
];

const MINE = new Set(PLAN.map((r) => r.id));
const plan = (id: string): Row => PLAN.find((r) => r.id === id)!;
const fileOf = (id: string): string => `/src/content/achievements/${id.replace(/\./g, '-')}.ts`;
const len = (s: string): number => [...s].length;

/** 족보 24가지 (cards.md: 기운 족보 열여섯 · 이름 족보 여덟) */
const SET_IDS = [
  'heundeulgi', 'poktan', 'gudeunja', 'seutop', 'ttadak', 'sseurigo', 'ssangpi', 'dokbak',
  'mitjangppaegi', 'nakjangburip', 'palttaeng', 'sampalgwangttaeng', 'baramjabi', 'ssaksseuri', 'kkeutbal', 'jangttaeng',
  'godori', 'hongdan', 'cheongdan', 'chodan', 'samgwang', 'meongteongguri', 'pibak', 'chongtong',
];

// ── 굴 ─────────────────────────────────────────────────────────────────────

/** 저장소 없이 도는 굴 하나. clock 을 옮기면 굴의 "지금"이 바뀐다 */
function freshMeta(clock: { t: number } = { t: localTime(2026, 12, 1) }): Meta {
  const meta = createMeta({ storage: null, page: null, host: () => null, now: () => clock.t });
  meta.load();
  return meta;
}

/** 그 기기의 날짜로 저녁 아홉 시 (굴은 오늘 밤 날짜를 기기의 날짜로 센다) */
function localTime(y: number, m: number, d: number): number {
  return new Date(y, m - 1, d, 21, 0, 0).getTime();
}

/** 판 결과 하나. 깃털 · 황금알은 0 으로 두어 업적 보상만 보이게 한다. 놀이 시간도 0 이다(시간 업적은 따로 본다) */
function result(over: Partial<RunResult> = {}): RunResult {
  return {
    won: false,
    act: 2,
    depth: 0,
    time: 0,
    kills: 0,
    bossKills: [],
    killedBy: null,
    level: 10,
    feathers: 0,
    eggs: 0,
    accountXp: 0,
    counters: {},
    build: {
      charId: 'jokjebi',
      weapon: { defId: 'saechong', level: 3, awakened: false, cd: 0, charge: 0, shots: 0 },
      skills: [],
      cards: [],
      sets: [],
    },
    ...over,
  };
}

const story: RunInfo = { mode: 'story', depth: 0 };

interface Step {
  rewards: RunRewards;
  /** 이 판으로 저장에 실제로 들어온 깃털 · 황금알 */
  feathers: number;
  eggs: number;
}

/** 판 하나를 굴에 들인다. info 가 null 이면 굴이 buildRunConfig 로 연 판의 방식을 쓴다 */
function play(meta: Meta, over: Partial<RunResult> = {}, info: RunInfo | null = story): Step {
  const before = meta.save.value;
  const rewards = meta.applyRunResult(result(over), info ?? undefined);
  const after = meta.save.value;
  return { rewards, feathers: after.feathers - before.feathers, eggs: after.eggs - before.eggs };
}

/** 그날 저녁으로 시계를 옮기고 굴이 오늘 밤 판의 설정을 만든다(씨앗에 날짜가 든다) */
function openDaily(meta: Meta, clock: { t: number }, day: number): RunConfig {
  clock.t = localTime(2026, 12, day);
  return meta.buildRunConfig({ charId: 'jokjebi', depth: 0, whims: [], mode: 'daily' });
}

/** 오늘 밤 판 하나: 굴이 연 판의 결과를 방식을 따로 알리지 않고 들인다(게임이 하는 그대로) */
function playDaily(meta: Meta, clock: { t: number }, day: number, over: Partial<RunResult> = {}): Step {
  const config = openDaily(meta, clock, day);
  expect(config.mode).toBe('daily');
  expect(config.seed).toBe(meta.dailySeed());
  return play(meta, over, null);
}

/** 그 판에서 이룬 업적의 보상이 저장에 그대로 들어왔다 */
function expectPaid(step: Step): void {
  let feathers = 0;
  let eggs = 0;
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
const counter = (meta: Meta, key: string): number | undefined => meta.save.value.counters[key];

/** set:<id> 를 판 진행 층이 적는 그대로(판마다 한 번) n 가지 알려 준다 */
const setsOf = (n: number): Record<string, number> => Object.fromEntries(SET_IDS.slice(0, n).map((id) => [`set:${id}`, 1]));

// ── 굴이 스스로 적는 카운터를 이미 세는가 ─────────────────────────────────────

/** 굴에 판 하나를 넘겨 보고 그 카운터가 적혔는지 본다 */
function derives(key: string, feed: (meta: Meta, clock: { t: number }) => void): boolean {
  const clock = { t: localTime(2026, 12, 1) };
  const meta = freshMeta(clock);
  feed(meta, clock);
  return counter(meta, key) !== undefined;
}

const DERIVES_SET_KINDS = derives('max:setKinds', (meta) => play(meta, { counters: setsOf(2) }));
const DERIVES_STREAK = derives('max:dailyStreak', (meta, clock) => {
  openDaily(meta, clock, 1);
  meta.applyRunResult(result());
});
const DERIVES_LOST_TO = derives('lostTo:byeongari', (meta) => play(meta, { killedBy: 'byeongari' }));

// ── 등록 ────────────────────────────────────────────────────────────────────

describe('업적 AC7 · AC8: 등록', () => {
  it('설계서의 스물셋이 파일 이름 그대로 하나씩 실린다', () => {
    expect(PLAN).toHaveLength(23);
    expect(Object.keys(modules)).toHaveLength(PLAN.length);
    for (const r of PLAN) {
      const file = fileOf(r.id);
      expect(modules[file], file).toBeDefined();
      expect(modules[file]!.default.id).toBe(r.id);
      expect(folder).toContain(file);
      expect(Achievements.get(r.id)).toBe(modules[file]!.default);
    }
  });

  it.each(PLAN)('$id: 이름 · 한 줄 · 조건 · 보상 · 숨김이 표와 같다', (r) => {
    const def = Achievements.get(r.id);
    expect(def.name).toEqual({ ko: r.name });
    expect(def.desc).toEqual({ ko: r.desc });
    expect(def.goal).toEqual({ counter: r.counter, gte: r.gte });
    expect(def.reward).toEqual(r.eggs > 0 ? { feathers: r.feathers, eggs: r.eggs } : { feathers: r.feathers });
    expect(def.hidden === true).toBe(r.hidden);
    // 보상은 화면이 reward 에서 읽어 보인다. 더 보기 줄은 두지 않는다
    expect(def.detail).toBeUndefined();
  });

  it('숨긴 것은 일곱: 고도리 · 천 시간 · 엉뚱한 짓 다섯', () => {
    const hidden = PLAN.filter((r) => Achievements.get(r.id).hidden === true).map((r) => r.id);
    expect(hidden).toEqual([
      'ach.godori',
      'ach.obaeksijin',
      'ach.saebyeokhyeong',
      'ach.byeongari',
      'ach.gambyeolsa',
      'ach.moksumahop',
      'ach.jukkkeutdeut',
    ]);
  });

  it('화면 글: 이름 10자 · 한 줄 34자 안, 해라체로 끝나고 쓰지 않는 꼴이 없다', () => {
    for (const r of PLAN) {
      const { name, desc } = Achievements.get(r.id);
      expect(len(name.ko), `${r.id} name "${name.ko}"`).toBeLessThanOrEqual(10);
      expect(len(desc.ko), `${r.id} desc "${desc.ko}"`).toBeLessThanOrEqual(34);
      expect(name.ko.trim()).toBe(name.ko);
      expect(desc.ko.trim()).toBe(desc.ko);
      expect(desc.ko, r.id).toMatch(/다\.$/);
      for (const t of [name.ko, desc.ko]) {
        expect(/[—…!]|\.\.\.|\p{Extended_Pictographic}/u.test(t), `${r.id} "${t}"`).toBe(false);
        expect(/스테이지|레벨|엘리트|게임 오버|당신|부활|세트|시너지|캐릭터|멀티/.test(t), `${r.id} "${t}"`).toBe(false);
      }
    }
  });

  it('족보 박사가 세는 족보는 24가지다', () => {
    expect(new Set(SET_IDS).size).toBe(24);
    expect(plan('ach.jokbobaksa').gte).toBe(SET_IDS.length);
  });
});

// ── 표 전체: 문턱 하나 아래에서는 안 열리고, 문턱에서 열리며 보상을 준다 ────────────

/** 그 카운터를 value 로 만드는 판 결과. 굴이 스스로 세는 카운터는 그 바탕(set:<id> · killedBy)도 함께 넣는다 */
function feeding(r: Row, value: number): Partial<RunResult> {
  switch (r.counter) {
    case 'max:setKinds':
      return { counters: { ...setsOf(value), 'max:setKinds': value } };
    case 'lostTo:byeongari':
      return { killedBy: 'byeongari', counters: { 'lostTo:byeongari': value } };
    case 'daily':
    case 'coopWins':
    case 'max:whimsWon':
      // 이긴 판에만 오르는 카운터
      return { won: true, counters: { [r.counter]: value } };
    default:
      return { counters: { [r.counter]: value } };
  }
}

describe('업적 AC7 · AC8: 문턱', () => {
  it.each(PLAN.filter((r) => r.counter !== 'max:dailyStreak'))('$id: $counter ≥ $gte', (r) => {
    const meta = freshMeta();
    // 문턱 바로 아래 (max: 는 0 도 "적힌 값"이다). 더하는 카운터는 남은 한 칸을 다음 판이 채운다
    const additive = !r.counter.startsWith('max:');
    if (r.gte > 1 || !additive) {
      const below = play(meta, feeding(r, r.gte - 1));
      expect(below.rewards.achievements).not.toContain(r.id);
      expect(done(meta, r.id)).toBe(false);
      expectPaid(below);
    }
    const step = play(meta, feeding(r, additive && r.gte > 1 ? 1 : r.gte));
    expect(step.rewards.achievements).toContain(r.id);
    expect(meta.save.value.achievements[r.id]).toBe(localTime(2026, 12, 1));
    expect(meta.save.value.fresh).toContain(r.id);
    expect(counter(meta, r.counter)).toBeGreaterThanOrEqual(r.gte);
    expectPaid(step);
    expect(meta.achievementProgress(r.id)).toEqual({ value: r.gte, goal: r.gte, done: true });
    // 한 번 이룬 것은 다시 주지 않는다
    const again = play(meta, feeding(r, r.gte));
    expect(again.rewards.achievements).not.toContain(r.id);
  });

  it('ach.iregaegeun: max:dailyStreak ≥ 7 (판이 알려 준 값으로)', () => {
    const clock = { t: localTime(2026, 12, 1) };
    const meta = freshMeta(clock);
    // 오늘 밤 엿새: 날마다 잇단 날 수를 알려 준다. 굴이 스스로 세더라도 같은 값이다
    for (let day = 1; day <= 6; day++) {
      const step = playDaily(meta, clock, day, { counters: { 'max:dailyStreak': day } });
      expect(step.rewards.achievements).not.toContain('ach.iregaegeun');
    }
    expect(counter(meta, 'max:dailyStreak')).toBe(6);
    const seventh = playDaily(meta, clock, 7, { counters: { 'max:dailyStreak': 7 } });
    expect(mineIn(seventh)).toEqual(['ach.iregaegeun']);
    expect(seventh.feathers).toBe(200);
    expect(seventh.eggs).toBe(2);
    expectPaid(seventh);
  });
});

// ── 카운터마다 게임이 쓰는 길로 ─────────────────────────────────────────────

describe('업적 AC7 · AC8: 족보', () => {
  it('set:<id> · 한 판에 한 번씩 오르니 세 판에서 맞춰야 「세 번 흔들기」 · 「꽁꽁 세 판」', () => {
    const meta = freshMeta();
    // 첫 판: 흔들기 · 굳은자 · 바람잡이
    const first = play(meta, { counters: { 'set:heundeulgi': 1, 'set:gudeunja': 1, 'set:baramjabi': 1 } });
    expect(mineIn(first)).toEqual(['ach.baramjabi']);
    expect(first.feathers).toBe(40);
    expectPaid(first);
    // 둘째 판: 흔들기만
    expect(mineIn(play(meta, { counters: { 'set:heundeulgi': 1 } }))).toEqual([]);
    expect(counter(meta, 'set:heundeulgi')).toBe(2);
    // 족보 없이 끝난 판은 아무것도 더하지 않는다
    expect(mineIn(play(meta))).toEqual([]);
    expect(counter(meta, 'set:heundeulgi')).toBe(2);
    // 셋째 판: 흔들기 · 굳은자
    const third = play(meta, { counters: { 'set:heundeulgi': 1, 'set:gudeunja': 1 } });
    expect(mineIn(third)).toEqual(['ach.heundeulgi']);
    expect(done(meta, 'ach.gudeunja')).toBe(false);
    expect(meta.achievementProgress('ach.gudeunja')).toEqual({ value: 2, goal: 3, done: false });
    const fourth = play(meta, { counters: { 'set:gudeunja': 1 } });
    expect(mineIn(fourth)).toEqual(['ach.gudeunja']);
    expect(fourth.feathers).toBe(60);
    expectPaid(fourth);
  });

  it('set:<id> · 쌍피 · 독박 · 고도리는 처음 맞춘 판에 열리고, 다른 족보로는 열리지 않는다', () => {
    const meta = freshMeta();
    expect(mineIn(play(meta, { counters: { 'set:hongdan': 1, 'set:poktan': 1 } }))).toEqual([]);
    const poison = play(meta, { counters: { 'set:ssangpi': 1, 'set:dokbak': 1 } });
    expect(mineIn(poison)).toEqual(['ach.dokbak', 'ach.ssangpi']);
    expect(poison.feathers).toBe(40 + 100);
    expectPaid(poison);
    // 고도리는 숨겨 두었다가 맞춘 판에 열린다
    expect(Achievements.get('ach.godori').hidden).toBe(true);
    expect(meta.achievementProgress('ach.godori')).toEqual({ value: 0, goal: 1, done: false });
    const birds = play(meta, { counters: { 'set:godori': 1 } });
    expect(mineIn(birds)).toEqual(['ach.godori']);
    expect(birds.feathers).toBe(150);
  });

  it('max:setKinds · 판이 알려 준 가짓수는 가장 큰 것만 남는다. 12가지 두 판으로는 24가 아니다', () => {
    const meta = freshMeta();
    // 굴이 set:<id> 에서 세어 내도 같은 값이 나오게 가짓수와 그 족보를 함께 알려 준다
    const half = { counters: { ...setsOf(12), 'max:setKinds': 12 } };
    play(meta, half);
    play(meta, half);
    expect(counter(meta, 'max:setKinds')).toBe(12);
    expect(done(meta, 'ach.jokbobaksa')).toBe(false);
    const all = play(meta, { counters: { ...setsOf(24), 'max:setKinds': 24 } });
    expect(all.rewards.achievements).toContain('ach.jokbobaksa');
    expect(counter(meta, 'max:setKinds')).toBe(24);
    expectPaid(all);
  });

  it.runIf(DERIVES_SET_KINDS)('max:setKinds · 굴이 여러 판의 set:<id> 에서 24가지를 세어 「족보 박사」를 준다', () => {
    const meta = freshMeta();
    // 판마다 여덟 가지씩, 앞 판과 겹치게: 8 → 16 → 23 → 24
    play(meta, { counters: setsOf(8) });
    expect(counter(meta, 'max:setKinds')).toBe(8);
    play(meta, { counters: Object.fromEntries(SET_IDS.slice(4, 16).map((id) => [`set:${id}`, 1])) });
    expect(counter(meta, 'max:setKinds')).toBe(16);
    const almost = play(meta, { counters: Object.fromEntries(SET_IDS.slice(10, 23).map((id) => [`set:${id}`, 1])) });
    expect(counter(meta, 'max:setKinds')).toBe(23);
    expect(almost.rewards.achievements).not.toContain('ach.jokbobaksa');
    const last = play(meta, { counters: { 'set:chongtong': 1, 'set:heundeulgi': 1 } });
    expect(counter(meta, 'max:setKinds')).toBe(24);
    expect(last.rewards.achievements).toContain('ach.jokbobaksa');
    expect(last.feathers).toBe(600);
    expect(last.eggs).toBe(8);
    expectPaid(last);
  });
});

describe('업적 AC7 · AC8: 오늘 밤', () => {
  it('daily · 오늘 밤 판을 이겨야 「오늘은 지켰다」. 진 오늘 밤과 이긴 이야기 판은 세지 않는다', () => {
    const clock = { t: localTime(2026, 12, 1) };
    const meta = freshMeta(clock);
    // 판 진행 층은 이긴 오늘 밤 판에만 daily 를 적는다. 여기서는 굴이 판 결과에서 짐작하는 길을 본다
    expect(mineIn(playDaily(meta, clock, 1))).not.toContain('ach.oneul');
    expect(mineIn(play(meta, { won: true }))).not.toContain('ach.oneul');
    expect(counter(meta, 'daily')).toBeUndefined();
    expect(meta.dailyDone()).toBe(false);
    const won = playDaily(meta, clock, 2, { won: true });
    expect(mineIn(won)).toContain('ach.oneul');
    expect(counter(meta, 'daily')).toBe(1);
    expect(meta.dailyDone()).toBe(true);
    expectPaid(won);
  });

  it.runIf(DERIVES_STREAK)('max:dailyStreak · 굴이 오늘 밤 기록의 날짜로 잇단 날을 세고, 하루 빠지면 처음부터', () => {
    const clock = { t: localTime(2026, 12, 1) };
    const meta = freshMeta(clock);
    // 1 · 2 · 3일, 4일은 빠진다
    for (const day of [1, 2, 3]) playDaily(meta, clock, day);
    expect(counter(meta, 'max:dailyStreak')).toBe(3);
    // 5일부터 10일까지 엿새. 이기든 지든 나서기만 하면 센다. 같은 날 두 번은 하루다
    for (const day of [5, 6, 7, 8, 9, 10]) playDaily(meta, clock, day, { won: day % 2 === 0 });
    playDaily(meta, clock, 10);
    // 오늘 밤이 아닌 판은 잇단 날을 늘리지 않는다
    clock.t = localTime(2026, 12, 11);
    play(meta, { won: true });
    expect(counter(meta, 'max:dailyStreak')).toBe(6);
    expect(done(meta, 'ach.iregaegeun')).toBe(false);
    const seventh = playDaily(meta, clock, 11);
    expect(counter(meta, 'max:dailyStreak')).toBe(7);
    expect(mineIn(seventh)).toEqual(['ach.iregaegeun']);
    expect(seventh.feathers).toBe(200);
    expect(seventh.eggs).toBe(2);
    expectPaid(seventh);
  });
});

describe('업적 AC7 · AC8: 시간', () => {
  it('playSeconds · 게임이 틈틈이 넣는 놀이 시간으로 4 · 200 · 1,000시간에 하나씩 열린다', () => {
    const meta = freshMeta();
    const hour = 3600;
    const feathers = (): number => meta.save.value.feathers;
    // 게임 고리가 부르는 그대로. 한 번에 한 시간까지만 받는다
    for (let h = 0; h < 3; h++) meta.addPlayTime(hour);
    meta.addPlayTime(hour - 1);
    expect(counter(meta, 'playSeconds')).toBe(4 * hour - 1);
    expect(done(meta, 'ach.sijin')).toBe(false);
    meta.addPlayTime(1);
    meta.addPlayTime(4); // 5초가 모여야 저장에 붓는다
    expect(done(meta, 'ach.sijin')).toBe(true);
    expect(feathers()).toBe(40);
    expect(meta.save.value.fresh).toContain('ach.sijin');

    let h = 4;
    while (h < 200) {
      meta.addPlayTime(hour);
      h++;
      if (h === 199) expect(done(meta, 'ach.baeksijin')).toBe(false);
    }
    expect(done(meta, 'ach.baeksijin')).toBe(true);
    expect(feathers()).toBe(40 + 600);
    expect(meta.save.value.eggs).toBe(5);

    // 오백 시진은 숨겨 두었지만 진행은 쌓인다
    expect(meta.achievementProgress('ach.obaeksijin')).toEqual({ value: 200 * hour + 4, goal: 3_600_000, done: false });
    while (h < 999) {
      meta.addPlayTime(hour);
      h++;
    }
    meta.addPlayTime(hour - 5);
    expect(counter(meta, 'playSeconds')).toBe(3_599_999);
    expect(done(meta, 'ach.obaeksijin')).toBe(false);
    meta.addPlayTime(5);
    expect(counter(meta, 'playSeconds')).toBe(3_600_004);
    expect(done(meta, 'ach.obaeksijin')).toBe(true);
    expect(feathers()).toBe(40 + 600 + 1000);
    expect(meta.save.value.eggs).toBe(5 + 20);
  });

  it('playSeconds · 판 중에 센 시간은 판이 끝날 때 다시 세지 않는다', () => {
    const meta = freshMeta();
    // 4시간 걸린 판: 마지막 1초를 빼고는 판 중에 이미 넣었다
    for (let i = 0; i < 3; i++) meta.addPlayTime(3600);
    meta.addPlayTime(3599);
    expect(done(meta, 'ach.sijin')).toBe(false);
    const step = play(meta, { time: 14_400, counters: { playSeconds: 14_400 } });
    expect(counter(meta, 'playSeconds')).toBe(14_400);
    expect(mineIn(step)).toEqual(['ach.sijin']);
    expectPaid(step);
    // 다음 판은 새로 센다
    play(meta, { time: 600, counters: { playSeconds: 600 } });
    expect(counter(meta, 'playSeconds')).toBe(15_000);
  });
});

describe('업적 AC7 · AC8: 엉뚱한 것', () => {
  it('dawns · 진 판만 세어 25번째에 「울어야 준다」, 100번째에 숨겨 둔 「새벽형」', () => {
    const meta = freshMeta();
    for (let i = 1; i <= 24; i++) expect(mineIn(play(meta, { act: 1 + (i % 5) }))).toEqual([]);
    // 이긴 판은 날이 밝지 않는다
    play(meta, { won: true });
    expect(counter(meta, 'dawns')).toBe(24);
    const t25 = play(meta);
    expect(mineIn(t25)).toEqual(['ach.uneunai']);
    expect(t25.feathers).toBe(80);
    expectPaid(t25);
    expect(meta.achievementProgress('ach.saebyeokhyeong')).toEqual({ value: 25, goal: 100, done: false });
    for (let i = 26; i <= 99; i++) expect(mineIn(play(meta))).not.toContain('ach.saebyeokhyeong');
    const t100 = play(meta);
    expect(counter(meta, 'dawns')).toBe(100);
    expect(mineIn(t100)).toEqual(['ach.saebyeokhyeong']);
    expect(t100.feathers).toBe(300);
    expect(t100.eggs).toBe(3);
  });

  it('runs · 이기든 지든 판 하나가 하나다. 300번째 판에 「발 붙일 데 없다」', () => {
    const meta = freshMeta();
    for (let i = 1; i <= 299; i++) {
      const step = play(meta, { won: i % 3 === 0 });
      expect(step.rewards.achievements).not.toContain('ach.yeokma');
    }
    expect(counter(meta, 'runs')).toBe(299);
    const last = play(meta, { won: true });
    expect(counter(meta, 'runs')).toBe(300);
    expect(mineIn(last)).toEqual(['ach.yeokma']);
    expect(last.feathers).toBe(500);
    expect(last.eggs).toBe(5);
    expectPaid(last);
  });

  it('cards · 판마다 받은 패가 쌓여 2,500장에 「패 욕심」', () => {
    const meta = freshMeta();
    for (let i = 0; i < 99; i++) play(meta, { counters: { cards: 25 } });
    play(meta, { counters: { cards: 24 } });
    expect(counter(meta, 'cards')).toBe(2499);
    expect(done(meta, 'ach.paeyoksim')).toBe(false);
    const last = play(meta, { counters: { cards: 26 } });
    expect(mineIn(last)).toEqual(['ach.paeyoksim']);
    expectPaid(last);
  });

  it('events · 사건 마흔에 「길목 참견」', () => {
    const meta = freshMeta();
    expect(mineIn(play(meta, { counters: { events: 20 } }))).toEqual([]);
    expect(mineIn(play(meta, { counters: { events: 19 } }))).toEqual([]);
    const last = play(meta, { counters: { events: 3 } });
    expect(counter(meta, 'events')).toBe(42);
    expect(mineIn(last)).toEqual(['ach.chamgyeon']);
    expect(last.feathers).toBe(80);
  });

  it('lostTo:<id> · 판이 알려 준 카운터로 「병아리한테」', () => {
    const meta = freshMeta();
    expect(mineIn(play(meta, { killedBy: 'jangdak', counters: { 'lostTo:jangdak': 1 } }))).toEqual([]);
    const lost = play(meta, { killedBy: 'byeongari', counters: { 'lostTo:byeongari': 1 } });
    expect(mineIn(lost)).toEqual(['ach.byeongari']);
    expect(lost.feathers).toBe(50);
    expectPaid(lost);
  });

  it.runIf(DERIVES_LOST_TO)('lostTo:<id> · 굴이 진 판의 killedBy 로 세어 「병아리한테」를 준다', () => {
    const meta = freshMeta();
    expect(mineIn(play(meta, { killedBy: 'jangdak' }))).toEqual([]);
    expect(counter(meta, 'lostTo:jangdak')).toBe(1);
    // 이긴 판(어미 길목에서 쓰러져도 이긴 판이다)의 killedBy 는 세지 않는다
    expect(mineIn(play(meta, { won: true, killedBy: 'byeongari' }))).toEqual([]);
    expect(counter(meta, 'lostTo:byeongari')).toBeUndefined();
    const lost = play(meta, { killedBy: 'byeongari' });
    expect(counter(meta, 'lostTo:byeongari')).toBe(1);
    expect(mineIn(lost)).toEqual(['ach.byeongari']);
    expectPaid(lost);
  });

  it('kill:<id> · 병아리만 만 마리. 다른 닭은 세지 않는다', () => {
    const meta = freshMeta();
    expect(mineIn(play(meta, { kills: 9000, counters: { 'kill:jangdak': 9000 } }))).toEqual([]);
    play(meta, { kills: 6000, counters: { 'kill:byeongari': 5000, 'kill:amtak': 1000 } });
    play(meta, { kills: 4999, counters: { 'kill:byeongari': 4999 } });
    expect(counter(meta, 'kill:byeongari')).toBe(9999);
    expect(done(meta, 'ach.gambyeolsa')).toBe(false);
    const last = play(meta, { kills: 1, counters: { 'kill:byeongari': 1 } });
    expect(mineIn(last)).toEqual(['ach.gambyeolsa']);
    expect(last.feathers).toBe(200);
    expect(last.eggs).toBe(2);
  });

  it('max:whimsWon · 한 판에 켠 변덕의 수라 판끼리 더하지 않는다. 셋에 「변덕쟁이」, 여섯에 「변덕이 죽 끓듯」', () => {
    const meta = freshMeta();
    expect(mineIn(play(meta, { won: true, counters: { 'max:whimsWon': 2 } }))).toEqual([]);
    expect(mineIn(play(meta, { won: true, counters: { 'max:whimsWon': 2 } }))).toEqual([]);
    expect(counter(meta, 'max:whimsWon')).toBe(2);
    const three = play(meta, { won: true, counters: { 'max:whimsWon': 3 } });
    expect(mineIn(three)).toEqual(['ach.byeondeok']);
    expect(three.feathers).toBe(200);
    expect(three.eggs).toBe(2);
    expect(mineIn(play(meta, { won: true, counters: { 'max:whimsWon': 5 } }))).toEqual([]);
    const six = play(meta, { won: true, counters: { 'max:whimsWon': 6 } });
    expect(mineIn(six)).toEqual(['ach.jukkkeutdeut']);
    expect(six.feathers).toBe(500);
    expect(six.eggs).toBe(5);
    // 처음부터 여섯을 켜고 이기면 둘이 함께
    const rush = play(freshMeta(), { won: true, counters: { 'max:whimsWon': 6 } });
    expect(mineIn(rush)).toEqual(['ach.byeondeok', 'ach.jukkkeutdeut']);
    expect(rush.feathers).toBe(700);
    expect(rush.eggs).toBe(7);
  });

  it('coopWins · 함께하기로 이긴 판에 「둘이 지킨 밤」. 혼자 이긴 판은 아니다', () => {
    const meta = freshMeta();
    expect(mineIn(play(meta, { won: true }))).toEqual([]);
    const coop = play(meta, { won: true, counters: { coopWins: 1 } });
    expect(mineIn(coop)).toEqual(['ach.hamkke']);
    expect(coop.feathers).toBe(150);
    expect(coop.eggs).toBe(2);
  });

  it('revives · 되살아나기가 판을 넘어 쌓여 아홉 번째에 「목숨이 아홉」', () => {
    const meta = freshMeta();
    for (const n of [2, 3, 3]) expect(mineIn(play(meta, { counters: { revives: n } }))).toEqual([]);
    expect(counter(meta, 'revives')).toBe(8);
    expect(meta.achievementProgress('ach.moksumahop')).toEqual({ value: 8, goal: 9, done: false });
    const ninth = play(meta, { counters: { revives: 1 } });
    expect(mineIn(ninth)).toEqual(['ach.moksumahop']);
    expect(ninth.feathers).toBe(150);
    expect(ninth.eggs).toBe(1);
  });
});

describe('업적 AC7 · AC8: 한 밤의 판 하나가 여럿을 함께 연다', () => {
  it('함께하기로 오늘 밤을 이긴 판: 오늘 밤 · 함께하기 · 변덕 · 족보가 한꺼번에, 보상은 저마다', () => {
    const clock = { t: localTime(2026, 12, 1) };
    const meta = freshMeta(clock);
    const step = playDaily(meta, clock, 3, {
      won: true,
      counters: {
        coopWins: 1,
        'max:whimsWon': 3,
        'set:baramjabi': 1,
        'set:ssangpi': 1,
        revives: 1,
        events: 2,
        cards: 22,
      },
    });
    expect(mineIn(step)).toEqual(['ach.baramjabi', 'ach.byeondeok', 'ach.hamkke', 'ach.oneul', 'ach.ssangpi']);
    expect(step.feathers).toBe(40 + 200 + 150 + 80 + 40);
    expect(step.eggs).toBe(2 + 2);
    expectPaid(step);
    for (const id of mineIn(step)) expect(meta.save.value.fresh).toContain(id);
    // 아직 먼 것들의 진행
    expect(meta.achievementProgress('ach.paeyoksim')).toEqual({ value: 22, goal: 2500, done: false });
    expect(meta.achievementProgress('ach.moksumahop')).toEqual({ value: 1, goal: 9, done: false });
    expect(meta.achievementProgress('ach.jukkkeutdeut')).toEqual({ value: 3, goal: 6, done: false });
  });
});
