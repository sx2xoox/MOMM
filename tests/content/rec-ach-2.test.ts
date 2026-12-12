/**
 * 업적 묶음 AC3 · AC4: 우두머리 17 · 울음 4 (docs/plan/meta.md §4).
 * 이 묶음의 파일만 싣는다. 다른 묶음이 함께 쓰는 중이라 그쪽 파일에 기대지 않는다.
 * 카운터는 게임이 쓰는 길 그대로 판 결과(RunResult)로 넣고, 굴(createMeta → applyRunResult → settle)이 거두게 한다.
 */
import { describe, expect, it } from 'vitest';
import { createMeta } from '@/meta';
import type { Meta, RunRewards } from '@/meta';
import { Achievements } from '@/sim/registry';
import type { AchievementDef, RunResult } from '@/sim/types';

const modules = import.meta.glob<{ default: AchievementDef }>(
  [
    '/src/content/achievements/ach-saebyeokjabi.ts',
    '/src/content/achievements/ach-alhalmeom.ts',
    '/src/content/achievements/ach-banban.ts',
    '/src/content/achievements/ach-gamasot.ts',
    '/src/content/achievements/ach-dalgyalgwisin.ts',
    '/src/content/achievements/ach-mujeongran.ts',
    '/src/content/achievements/ach-huindak.ts',
    '/src/content/achievements/ach-ogol.ts',
    '/src/content/achievements/ach-gyeryong.ts',
    '/src/content/achievements/ach-gajjabonghwang.ts',
    '/src/content/achievements/ach-ppurimit.ts',
    '/src/content/achievements/ach-uljianeun.ts',
    '/src/content/achievements/ach-eomi.ts',
    '/src/content/achievements/ach-bujeok.ts',
    '/src/content/achievements/ach-teolkkeut.ts',
    '/src/content/achievements/ach-baramgateun.ts',
    '/src/content/achievements/ach-keunmok.ts',
    '/src/content/achievements/ach-mokcheong.ts',
    '/src/content/achievements/ach-gwibalgeun.ts',
    '/src/content/achievements/ach-moksuin.ts',
    '/src/content/achievements/ach-saebyeokdodun.ts',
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
  eggs: number,
  hidden: boolean,
): Row => ({ id, name, desc, counter, gte, feathers, eggs, hidden });

/** 설계서의 표 (meta.md §4 우두머리 · 울음) */
const PLAN: Row[] = [
  row('ach.saebyeokjabi', '문지기 교대', '새벽잡이를 쓰러뜨린다.', 'boss:saebyeokjabi', 1, 40, 0, false),
  row('ach.alhalmeom', '둥지 털이', '알할멈을 쓰러뜨린다.', 'boss:alhalmeom', 1, 40, 0, false),
  row('ach.banban', '반반 무 많이', '반반을 쓰러뜨린다.', 'boss:banban', 1, 60, 0, false),
  row('ach.gamasot', '설거지', '가마솥을 쓰러뜨린다.', 'boss:gamasot', 1, 60, 0, false),
  row('ach.dalgyalgwisin', '얼굴 찾아 주기', '달걀귀신을 쓰러뜨린다.', 'boss:dalgyalgwisin', 1, 80, 0, true),
  row('ach.mujeongran', '부화 실패', '무정란을 쓰러뜨린다.', 'boss:mujeongran', 1, 80, 0, true),
  row('ach.huindak', '흰 깃 한 줌', '흰닭을 쓰러뜨린다.', 'boss:huindak', 1, 100, 0, true),
  row('ach.ogol', '뼈까지 검다', '오골을 쓰러뜨린다.', 'boss:ogol', 1, 100, 0, true),
  row('ach.gyeryong', '뿌리 뽑기', '계룡을 쓰러뜨린다.', 'boss:gyeryong', 1, 120, 0, true),
  row('ach.gajjabonghwang', '재는 재로', '가짜 봉황을 쓰러뜨린다.', 'boss:gajjabonghwang', 1, 120, 0, true),
  row('ach.ppurimit', '뿌리 밑', '첫닭을 세 번 넘는다.', 'boss:cheotdak', 3, 150, 2, true),
  row('ach.uljianeun', '울지 않은 아침', '첫닭이 한 번도 다 울지 못하게 하고 넘는다.', 'quietCheotdak', 1, 200, 3, true),
  row('ach.eomi', '도로 앉힘', '어미를 도로 앉힌다.', 'boss:eomi', 1, 300, 5, true),
  row('ach.bujeok', '부적 다섯 장', '우두머리를 5번 쓰러뜨린다.', 'bossKills', 5, 50, 0, false),
  row('ach.teolkkeut', '털끝 하나', '한 대도 안 맞고 우두머리를 쓰러뜨린다.', 'max:noHitBoss', 1, 80, 0, false),
  row('ach.baramgateun', '바람 같은 밤', '한 판에서 우두머리 셋을 안 맞고 넘는다.', 'max:noHitBoss', 3, 300, 3, true),
  row('ach.keunmok', '큰 목 막기', '우두머리의 울음을 25번 끊는다.', 'bossCrowCuts', 25, 120, 0, false),
  row('ach.mokcheong', '목청 단속', '울음을 100번 끊는다.', 'crowCuts', 100, 40, 0, false),
  row('ach.gwibalgeun', '귀 밝은 밤', '울음을 200번 끊는다.', 'crowCuts', 200, 60, 0, false),
  row('ach.moksuin', '목 쉰 닭장', '울음을 500번 끊는다.', 'crowCuts', 500, 100, 0, false),
  row('ach.saebyeokdodun', '새벽 도둑', '울음을 3,000번 끊는다.', 'crowCuts', 3000, 300, 3, false),
];

const MINE = new Set(PLAN.map((r) => r.id));
const fileOf = (id: string): string => `/src/content/achievements/${id.replace(/\./g, '-')}.ts`;
const len = (s: string): number => [...s].length;

// ── 굴 ─────────────────────────────────────────────────────────────────────

/** 저장소 없이 도는 굴 하나 */
function freshMeta(): Meta {
  const meta = createMeta({ storage: null, page: null, host: () => null, now: () => 1_000 });
  meta.load();
  return meta;
}

/** 판 결과 하나. 깃털 · 황금알은 0 으로 두어 업적 보상만 보이게 한다 */
function result(over: Partial<RunResult> = {}): RunResult {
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
      charId: 'jokjebi',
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
function play(meta: Meta, over: Partial<RunResult>): Step {
  const before = meta.save.value;
  const rewards = meta.applyRunResult(result(over), story);
  const after = meta.save.value;
  return { rewards, feathers: after.feathers - before.feathers, eggs: after.eggs - before.eggs };
}

/** 그 판에서 이룬 업적의 보상이 저장에 그대로 들어왔다 (처음 잡은 우두머리의 황금알 하나씩은 따로 센다) */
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
const mineIn = (step: Step): string[] => step.rewards.achievements.filter((id) => MINE.has(id));

// ── 등록 ────────────────────────────────────────────────────────────────────

describe('업적 AC3 · AC4: 등록', () => {
  it('설계서의 스물하나가 파일 이름 그대로 실린다', () => {
    expect(PLAN).toHaveLength(21);
    for (const r of PLAN) {
      const file = fileOf(r.id);
      expect(modules[file], file).toBeDefined();
      expect(modules[file]!.default.id).toBe(r.id);
      expect(folder).toContain(file);
      expect(Achievements.has(r.id)).toBe(true);
    }
    expect(Object.keys(modules)).toHaveLength(PLAN.length);
  });

  it.each(PLAN)('$id: 이름 · 한 줄 · 조건 · 보상 · 숨김이 표와 같다', (r) => {
    const def = Achievements.get(r.id);
    expect(def.name.ko).toBe(r.name);
    expect(def.desc.ko).toBe(r.desc);
    expect(def.goal).toEqual({ counter: r.counter, gte: r.gte });
    expect(def.reward).toEqual(r.eggs > 0 ? { feathers: r.feathers, eggs: r.eggs } : { feathers: r.feathers });
    expect(def.hidden === true).toBe(r.hidden);
    // 보상은 화면이 reward 에서 읽는다. 더 보기 줄은 두지 않는다
    expect(def.detail).toBeUndefined();
    expect(len(def.name.ko)).toBeLessThanOrEqual(10);
    expect(len(def.desc.ko)).toBeLessThanOrEqual(34);
    expect(def.desc.ko.trim()).toBe(def.desc.ko);
    expect(def.desc.ko).toMatch(/다\.$/);
  });

  it('숨긴 것은 열: 삼경부터의 우두머리 일곱 · 첫닭과 어미 셋 · 안 맞고 셋', () => {
    const hidden = PLAN.filter((r) => Achievements.get(r.id).hidden === true).map((r) => r.id);
    expect(hidden).toEqual([
      'ach.dalgyalgwisin',
      'ach.mujeongran',
      'ach.huindak',
      'ach.ogol',
      'ach.gyeryong',
      'ach.gajjabonghwang',
      'ach.ppurimit',
      'ach.uljianeun',
      'ach.eomi',
      'ach.baramgateun',
    ]);
  });

});

// ── 카운터 종류마다 굴을 거쳐 이룬다 ─────────────────────────────────────────

describe('업적 AC3 · AC4: 판 결과로 이룬다', () => {
  it('boss:<id> · 판 결과의 bossKills 만으로 경 우두머리 열과 어미를 하나씩 이룬다', () => {
    const bosses = PLAN.filter((r) => r.counter.startsWith('boss:') && r.gte === 1);
    expect(bosses.map((r) => r.counter.slice(5))).toEqual([
      'saebyeokjabi',
      'alhalmeom',
      'banban',
      'gamasot',
      'dalgyalgwisin',
      'mujeongran',
      'huindak',
      'ogol',
      'gyeryong',
      'gajjabonghwang',
      'eomi',
    ]);
    for (const r of bosses) {
      const meta = freshMeta();
      const boss = r.counter.slice(5);
      // 다른 우두머리만 잡은 판은 이 업적을 채우지 못한다
      const miss = play(meta, { bossKills: ['someone_else'] });
      expect(mineIn(miss)).toEqual([]);
      expect(done(meta, r.id)).toBe(false);
      const hit = play(meta, { won: true, bossKills: [boss] });
      expect(mineIn(hit)).toEqual([r.id]);
      expect(hit.rewards.firstKills).toEqual([boss]);
      expect(done(meta, r.id)).toBe(true);
      expect(meta.save.value.fresh).toContain(r.id);
      expectPaid(hit);
      // 두 번째로 잡아도 다시 주지 않는다
      const again = play(meta, { bossKills: [boss] });
      expect(mineIn(again)).toEqual([]);
      expect(again.feathers).toBe(0);
    }
  });

  it('boss:cheotdak ≥ 3 · 「뿌리 밑」은 첫닭을 세 판에 걸쳐 세 번 넘어야 이룬다', () => {
    const meta = freshMeta();
    // 판 진행 층이 적는 그대로: boss:<id> 와 bossKills 를 판이 직접 알려 준다
    const cheotdak = { won: true, bossKills: ['cheotdak'], counters: { 'boss:cheotdak': 1, bossKills: 1 } };
    expect(mineIn(play(meta, cheotdak))).toEqual([]);
    expect(mineIn(play(meta, cheotdak))).toEqual([]);
    expect(meta.save.value.counters['boss:cheotdak']).toBe(2);
    expect(done(meta, 'ach.ppurimit')).toBe(false);
    const third = play(meta, cheotdak);
    expect(mineIn(third)).toEqual(['ach.ppurimit']);
    expect(third.feathers).toBe(150);
    expect(third.eggs).toBe(2);
    expectPaid(third);
  });

  it('quietCheotdak · 「울지 않은 아침」은 그 카운터 하나로 이룬다', () => {
    const meta = freshMeta();
    // 첫닭을 넘었지만 첫닭이 한 번은 다 울었다
    expect(mineIn(play(meta, { won: true, bossKills: ['cheotdak'], counters: { 'boss:cheotdak': 1, bossKills: 1 } }))).toEqual([]);
    expect(done(meta, 'ach.uljianeun')).toBe(false);
    const quiet = play(meta, {
      won: true,
      bossKills: ['cheotdak'],
      counters: { 'boss:cheotdak': 1, bossKills: 1, quietCheotdak: 1 },
    });
    expect(mineIn(quiet)).toEqual(['ach.uljianeun']);
    expect(quiet.feathers).toBe(200);
    expect(quiet.eggs).toBe(3);
    expectPaid(quiet);
  });

  it('bossKills ≥ 5 · 「부적 다섯 장」은 여러 판의 우두머리를 더해 이룬다', () => {
    const meta = freshMeta();
    const first = play(meta, { bossKills: ['x_one', 'x_two'] });
    expect(mineIn(first)).toEqual([]);
    expect(meta.save.value.counters.bossKills).toBe(2);
    const second = play(meta, { bossKills: ['x_one', 'x_three'] });
    expect(mineIn(second)).toEqual([]);
    const third = play(meta, { bossKills: ['x_two'] });
    expect(meta.save.value.counters.bossKills).toBe(5);
    expect(mineIn(third)).toEqual(['ach.bujeok']);
    expect(third.feathers).toBe(50);
    expectPaid(third);
  });

  it('max:noHitBoss · 한 판의 가장 큰 값만 남아 「털끝 하나」와 「바람 같은 밤」을 가른다', () => {
    const meta = freshMeta();
    // 우두머리를 잡았지만 맞았다: 판 진행 층은 max:noHitBoss 를 적지 않는다
    const hurt = play(meta, { bossKills: ['x_one'] });
    expect(mineIn(hurt)).toEqual([]);
    expect(meta.save.value.counters['max:noHitBoss']).toBeUndefined();

    const one = play(meta, { bossKills: ['x_one'], counters: { 'max:noHitBoss': 1 } });
    expect(mineIn(one)).toEqual(['ach.teolkkeut']);
    expectPaid(one);

    // 두 판에 둘씩 안 맞아도 셋이 되지 않는다
    expect(mineIn(play(meta, { counters: { 'max:noHitBoss': 2 } }))).toEqual([]);
    expect(mineIn(play(meta, { counters: { 'max:noHitBoss': 2 } }))).toEqual([]);
    expect(meta.save.value.counters['max:noHitBoss']).toBe(2);
    expect(done(meta, 'ach.baramgateun')).toBe(false);

    const three = play(meta, { won: true, counters: { 'max:noHitBoss': 3 } });
    expect(mineIn(three)).toEqual(['ach.baramgateun']);
    expect(three.feathers).toBe(300);
    expect(three.eggs).toBe(3);
    expectPaid(three);
  });

  it('bossCrowCuts ≥ 25 · 「큰 목 막기」는 우두머리 울음만 센다', () => {
    const meta = freshMeta();
    // 졸개 울음을 아무리 끊어도(crowCuts) 우두머리 울음은 늘지 않는다
    expect(mineIn(play(meta, { counters: { crowCuts: 60, bossCrowCuts: 12 } }))).toEqual([]);
    expect(mineIn(play(meta, { counters: { crowCuts: 30, bossCrowCuts: 12 } }))).toEqual([]);
    expect(meta.save.value.counters.bossCrowCuts).toBe(24);
    const last = play(meta, { counters: { crowCuts: 1, bossCrowCuts: 1 } });
    expect(last.rewards.achievements).toContain('ach.keunmok');
    expect(mineIn(last)).toEqual(['ach.keunmok']);
    expect(last.feathers).toBe(120);
    expectPaid(last);
  });

  it('crowCuts · 울음 넷이 100 · 200 · 500 · 3,000 에서 차례로 열린다', () => {
    const meta = freshMeta();
    const steps: Array<[number, string[]]> = [
      [99, []],
      [1, ['ach.mokcheong']],
      [99, []],
      [1, ['ach.gwibalgeun']],
      [299, []],
      [1, ['ach.moksuin']],
      [2499, []],
      [1, ['ach.saebyeokdodun']],
    ];
    let total = 0;
    for (const [cuts, expected] of steps) {
      total += cuts;
      const step = play(meta, { counters: { crowCuts: cuts } });
      expect(meta.save.value.counters.crowCuts).toBe(total);
      expect(mineIn(step)).toEqual(expected);
      expectPaid(step);
    }
    expect(total).toBe(3000);
    // 한 판에 몰아 끊어도 넷이 한꺼번에 열리고 보상도 넷 몫이다
    const rush = play(freshMeta(), { counters: { crowCuts: 3000 } });
    expect(mineIn(rush).sort()).toEqual(['ach.gwibalgeun', 'ach.mokcheong', 'ach.moksuin', 'ach.saebyeokdodun']);
    expect(rush.feathers).toBe(40 + 60 + 100 + 300);
    expect(rush.eggs).toBe(3);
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
    expectPaid(step);
  });
});
