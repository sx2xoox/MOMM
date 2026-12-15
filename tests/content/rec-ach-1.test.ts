/**
 * 업적 묶음 AC1 · AC2 (meta.md §4): 첫걸음 10 · 끝없는 밤 2 · 경 5 · 깊이 5.
 *
 * 이 묶음의 파일만 싣는다. 다른 묶음이 같은 폴더에 쓰는 중이어도 이 시험은 제 것만 본다.
 * 카운터는 판이 끝날 때 굴이 받는 판 결과(RunResult)로 채운다: applyResult(굴의 판 결과 들이기)와
 * createMeta().applyRunResult(게임이 부르는 길) 둘 다 지나 본다.
 */
import { describe, expect, it } from 'vitest';
import { createMeta, freshSave } from '@/meta';
import type { RunInfo, SaveData } from '@/meta';
import { settle } from '@/meta/progress';
import { applyResult } from '@/meta/runs';
import { Achievements } from '@/sim/registry';
import type { AchievementDef, RunMode, RunResult } from '@/sim/types';

const files = import.meta.glob<{ default: AchievementDef }>(
  [
    '/src/content/achievements/ach-cheotbam.ts',
    '/src/content/achievements/ach-seoyeol.ts',
    '/src/content/achievements/ach-ipdansok.ts',
    '/src/content/achievements/ach-cheonmari.ts',
    '/src/content/achievements/ach-munteok.ts',
    '/src/content/achievements/ach-heotgeoreum.ts',
    '/src/content/achievements/ach-gugyeong.ts',
    '/src/content/achievements/ach-seumugogae.ts',
    '/src/content/achievements/ach-bamchamgeori.ts',
    '/src/content/achievements/ach-natjil.ts',
    '/src/content/achievements/ach-saebyeokeomneun.ts',
    '/src/content/achievements/ach-haegaijeot.ts',
    '/src/content/achievements/ach-igyeong.ts',
    '/src/content/achievements/ach-samgyeong.ts',
    '/src/content/achievements/ach-sagyeong.ts',
    '/src/content/achievements/ach-ogyeong.ts',
    '/src/content/achievements/ach-bamjigi.ts',
    '/src/content/achievements/ach-gipi1.ts',
    '/src/content/achievements/ach-gipi5.ts',
    '/src/content/achievements/ach-gipi10.ts',
    '/src/content/achievements/ach-gipi15.ts',
    '/src/content/achievements/ach-gipi20.ts',
  ],
  { eager: true },
);

// ── 설계서의 표 (meta.md §4) ────────────────────────────────────────────────

interface Spec {
  id: string;
  name: string;
  desc: string;
  counter: string;
  gte: number;
  feathers: number;
  eggs: number;
  hidden: boolean;
}

const row = (id: string, name: string, desc: string, counter: string, gte: number, feathers: number, eggs = 0, hidden = false): Spec => ({
  id,
  name,
  desc,
  counter,
  gte,
  feathers,
  eggs,
  hidden,
});

const SPECS: Spec[] = [
  // 첫걸음 10
  row('ach.cheotbam', '첫 밤', '판을 한 번 끝낸다.', 'runs', 1, 20),
  row('ach.seoyeol', '서열 정리', '대장닭을 30마리 잡는다.', 'usurps', 30, 20),
  row('ach.ipdansok', '입단속', '울음을 25번 끊는다.', 'crowCuts', 25, 25),
  row('ach.cheonmari', '천 마리', '닭을 1,000마리 잡는다.', 'kills', 1000, 25),
  row('ach.munteok', '문턱 넘기', '우두머리를 처음 쓰러뜨린다.', 'bossKills', 1, 30),
  row('ach.heotgeoreum', '헛걸음 다섯', '날이 밝는 것을 5번 본다.', 'dawns', 5, 25),
  row('ach.gugyeong', '구경꾼', '사건을 20번 겪는다.', 'events', 20, 30),
  row('ach.seumugogae', '스무 고개', '한 판에서 20단계에 오른다.', 'max:level', 20, 40),
  row('ach.bamchamgeori', '밤참 거리', '닭을 5,000마리 잡는다.', 'kills', 5000, 40),
  row('ach.natjil', '낫질 한 철', '닭을 15,000마리 잡는다.', 'kills', 15000, 80),
  // 끝없는 밤 2
  row('ach.saebyeokeomneun', '새벽 없는 밤', '끝없는 밤에서 길목 48개를 지난다.', 'max:endless', 48, 200, 2),
  row('ach.haegaijeot', '해가 잊었다', '끝없는 밤에서 길목 120개를 지난다.', 'max:endless', 120, 800, 12, true),
  // 경 5
  row('ach.igyeong', '이경 마중', '이경에 들어선다.', 'max:act', 2, 30),
  row('ach.samgyeong', '삼경 너머', '삼경에 들어선다.', 'max:act', 3, 50),
  row('ach.sagyeong', '사경 고개', '사경에 들어선다.', 'max:act', 4, 70),
  row('ach.ogyeong', '오경 문턱', '오경에 들어선다.', 'max:act', 5, 90),
  row('ach.bamjigi', '밤지기', '처음으로 밤을 지킨다.', 'wins', 1, 100, 3),
  // 깊이 5
  row('ach.gipi1', '한 길 물속', '깊이 1에서 밤을 지킨다.', 'max:depthWon', 1, 100, 2),
  row('ach.gipi5', '숨 참기', '깊이 5에서 밤을 지킨다.', 'max:depthWon', 5, 200, 4),
  row('ach.gipi10', '열 길 물속', '깊이 10에서 밤을 지킨다.', 'max:depthWon', 10, 400, 6),
  row('ach.gipi15', '바닥이 안 보인다', '깊이 15에서 밤을 지킨다.', 'max:depthWon', 15, 600, 8),
  row('ach.gipi20', '바닥을 쳤다', '깊이 20에서 밤을 지킨다.', 'max:depthWon', 20, 800, 15),
];

const IDS = SPECS.map((s) => s.id);
const spec = (id: string): Spec => SPECS.find((s) => s.id === id)!;

// ── 판 결과 만들기 ──────────────────────────────────────────────────────────

interface Finish {
  won?: boolean;
  act?: number;
  level?: number;
  kills?: number;
  bossKills?: string[];
  mode?: RunMode;
  depth?: number;
  /** 끝없는 밤에서 지나온 길목 수 */
  endless?: number;
  /** 판이 싸움 중에 모은 카운터 (usurps · crowCuts · events …) */
  counters?: Record<string, number>;
}

/**
 * 판이 끝날 때 Run.finish 가 내는 결과와 같은 꼴. 깃털 · 황금알은 0 으로 두어 업적 보상만 보이게 한다.
 * counters 칸도 Run.finish 처럼 채운다(판이 알려 준 값이 굴의 짐작보다 앞선다).
 */
function finished(f: Finish = {}): { result: RunResult; info: RunInfo } {
  const won = f.won ?? false;
  const mode = f.mode ?? 'story';
  const depth = f.depth ?? 0;
  const act = f.act ?? (won ? 5 : 1);
  const level = f.level ?? 8;
  const kills = f.kills ?? 0;
  const bossKills = f.bossKills ?? [];
  const c: Record<string, number> = { ...f.counters };
  c.runs = 1;
  c[won ? 'wins' : 'dawns'] = 1;
  c.kills = kills;
  c.playSeconds = 600;
  c['char:jokjebi'] = 1;
  c['max:act'] = act;
  c['max:level'] = level;
  if (bossKills.length > 0) {
    c.bossKills = bossKills.length;
    for (const id of bossKills) c[`boss:${id}`] = (c[`boss:${id}`] ?? 0) + 1;
  }
  if (mode === 'endless') c['max:endless'] = f.endless ?? 0;
  if (won) {
    c['win:jokjebi'] = 1;
    c['weapon:saechong'] = 1;
    c['max:depthWon'] = depth;
    if (mode === 'daily') c.daily = 1;
  }
  const result: RunResult = {
    won,
    act,
    depth,
    time: 600,
    kills,
    bossKills,
    killedBy: won ? null : 'jangdak',
    level,
    feathers: 0,
    eggs: 0,
    accountXp: 0,
    counters: c,
    build: {
      charId: 'jokjebi',
      weapon: { defId: 'saechong', level: 3, awakened: false, cd: 0, charge: 0, shots: 0 },
      skills: [],
      cards: [],
      sets: [],
    },
  };
  return { result, info: { mode, depth } };
}

/** 그 카운터를 마지막 한 칸 채우는 판. 앞서 둔 값은 prime 이 넣는다 */
function closing(s: Spec): { result: RunResult; info: RunInfo } {
  switch (s.counter) {
    case 'runs':
    case 'dawns':
      return finished();
    case 'wins':
      return finished({ won: true });
    case 'kills':
      return finished({ kills: 1 });
    case 'bossKills':
      return finished({ act: 2, bossKills: ['saebyeokjabi'] });
    case 'usurps':
    case 'crowCuts':
    case 'events':
      return finished({ counters: { [s.counter]: 1 } });
    case 'max:level':
      return finished({ level: s.gte });
    case 'max:act':
      return finished({ act: s.gte });
    case 'max:endless':
      return finished({ mode: 'endless', act: 6, endless: s.gte });
    case 'max:depthWon':
      return finished({ won: true, depth: s.gte });
    default:
      throw new Error(`이 시험이 모르는 카운터: ${s.counter}`);
  }
}

/** 문턱 바로 아래까지 채운 저장. 이 묶음의 다른 업적은 이미 이룬 것으로 두어 보상이 섞이지 않게 한다 */
function primed(s: Spec): SaveData {
  const d = freshSave(0);
  for (const id of IDS) if (id !== s.id) d.achievements[id] = 0;
  d.counters[s.counter] = s.gte - 1;
  return d;
}

// ── 시험 ────────────────────────────────────────────────────────────────────

describe('업적 AC1 · AC2: 등록', () => {
  it('22개가 파일마다 하나씩, 설계서의 값 그대로 등록된다', () => {
    expect(Object.keys(files)).toHaveLength(22);
    const exported = Object.entries(files).map(([path, mod]) => {
      // 파일 이름은 id 의 점을 줄표로 바꾼 것이다
      expect(path.endsWith(`/${mod.default.id.replace(/\./g, '-')}.ts`)).toBe(true);
      return mod.default.id;
    });
    expect(exported.sort()).toEqual([...IDS].sort());
    for (const s of SPECS) {
      const def = Achievements.get(s.id);
      expect(def).toBe(Object.values(files).find((m) => m.default.id === s.id)!.default);
      expect(def.name).toEqual({ ko: s.name });
      expect(def.desc).toEqual({ ko: s.desc });
      expect(def.goal).toEqual({ counter: s.counter, gte: s.gte });
      expect(def.reward).toEqual(s.eggs > 0 ? { feathers: s.feathers, eggs: s.eggs } : { feathers: s.feathers });
      expect(def.hidden === true, s.id).toBe(s.hidden);
      // 보상은 화면이 reward 에서 읽어 보인다. detail 은 두지 않는다
      expect(def.detail, s.id).toBeUndefined();
    }
  });

  it('숨긴 것은 「해가 잊었다」 하나뿐이다', () => {
    expect(SPECS.filter((s) => s.hidden).map((s) => s.id)).toEqual(['ach.haegaijeot']);
    expect(IDS.filter((id) => Achievements.get(id).hidden === true)).toEqual(['ach.haegaijeot']);
  });

  it('화면 글: 이름 10자 · 한 줄 34자 안, 해라체로 끝나고 쓰지 않는 꼴이 없다', () => {
    const len = (t: string): number => [...t].length;
    for (const id of IDS) {
      const def = Achievements.get(id);
      const name = def.name.ko;
      const desc = def.desc.ko;
      expect(len(name), `${id} name "${name}"`).toBeLessThanOrEqual(10);
      expect(len(desc), `${id} desc "${desc}"`).toBeLessThanOrEqual(34);
      expect(name.trim()).toBe(name);
      expect(desc.trim()).toBe(desc);
      expect(desc.endsWith('다.'), `${id} desc "${desc}"`).toBe(true);
      for (const t of [name, desc]) {
        expect(/[—…!]|\.\.\.|\p{Extended_Pictographic}/u.test(t), `${id} "${t}"`).toBe(false);
        expect(/스테이지|레벨|엘리트|게임 오버|당신/.test(t), `${id} "${t}"`).toBe(false);
      }
    }
  });

});

describe('업적 AC1 · AC2: 판 결과가 카운터를 채우면 이루어지고 보상이 들어온다', () => {
  it.each(SPECS.map((s) => [s.id, s] as const))('%s', (_id, s) => {
    const d = primed(s);
    // 문턱 바로 아래에서는 이루어지지 않는다
    expect(settle(d, 1).achievements).toEqual([]);
    const before = { feathers: d.feathers, eggs: d.eggs };
    const { result, info } = closing(s);
    const rewards = applyResult(d, result, info, 2);
    expect(d.counters[s.counter]).toBe(s.gte);
    expect(rewards.achievements).toEqual([s.id]);
    expect(d.achievements[s.id]).toBe(2);
    // 판 결과의 깃털 · 황금알은 0 이다. 우두머리를 처음 잡은 황금알(굴이 더한다)만 따로 뺀다
    const firstEggs = rewards.firstKills?.length ?? 0;
    expect(rewards.feathers).toBe(s.feathers);
    expect(rewards.eggs - firstEggs).toBe(s.eggs);
    expect(d.feathers - before.feathers).toBe(s.feathers);
    expect(d.eggs - before.eggs - firstEggs).toBe(s.eggs);
    expect(d.counters['earned:feathers']).toBe(s.feathers);
    expect(d.fresh).toContain(s.id);
    // 한 번 이룬 것은 다시 주지 않는다
    expect(applyResult(d, closing(s).result, info, 3).achievements).toEqual([]);
    expect(d.achievements[s.id]).toBe(2);
  });
});

describe('업적 AC1 · AC2: 카운터마다', () => {
  /** 이 묶음 업적의 보상 합 */
  const paid = (ids: string[]): { feathers: number; eggs: number } => ({
    feathers: ids.reduce((n, id) => n + spec(id).feathers, 0),
    eggs: ids.reduce((n, id) => n + spec(id).eggs, 0),
  });

  it('runs: 처음 끝낸 판이 진 판이어도 「첫 밤」 이 이루어진다', () => {
    const d = freshSave(0);
    const rewards = applyResult(d, finished({ act: 1 }).result, finished().info, 5);
    expect(rewards.achievements).toEqual(['ach.cheotbam']);
    expect(rewards.feathers).toBe(20);
    expect(d.feathers).toBe(20);
  });

  it('usurps: 판마다 잡은 대장닭이 쌓여 30마리째에 「서열 정리」', () => {
    const d = freshSave(0);
    d.achievements['ach.cheotbam'] = 0;
    for (let i = 0; i < 2; i++) expect(applyResult(d, finished({ counters: { usurps: 12 } }).result, finished().info, i).achievements).toEqual([]);
    expect(d.counters.usurps).toBe(24);
    const rewards = applyResult(d, finished({ counters: { usurps: 6 } }).result, finished().info, 9);
    expect(rewards.achievements).toEqual(['ach.seoyeol']);
    expect(rewards.feathers).toBe(20);
  });

  it('crowCuts: 울음 25번을 끊으면 「입단속」', () => {
    const d = freshSave(0);
    d.achievements['ach.cheotbam'] = 0;
    expect(applyResult(d, finished({ counters: { crowCuts: 24 } }).result, finished().info, 1).achievements).toEqual([]);
    const rewards = applyResult(d, finished({ counters: { crowCuts: 3 } }).result, finished().info, 2);
    expect(rewards.achievements).toEqual(['ach.ipdansok']);
    expect(rewards.feathers).toBe(25);
  });

  it('kills: 1,000 · 5,000 · 15,000 마리에 하나씩, 한 판에 문턱 여럿을 넘으면 함께', () => {
    const d = freshSave(0);
    d.achievements['ach.cheotbam'] = 0;
    expect(applyResult(d, finished({ kills: 999 }).result, finished().info, 1).achievements).toEqual([]);
    expect(applyResult(d, finished({ kills: 1 }).result, finished().info, 2).achievements).toEqual(['ach.cheonmari']);
    expect(applyResult(d, finished({ kills: 3999 }).result, finished().info, 3).achievements).toEqual([]);
    const rewards = applyResult(d, finished({ kills: 20000 }).result, finished().info, 4);
    expect(rewards.achievements.sort()).toEqual(['ach.bamchamgeori', 'ach.natjil']);
    expect(rewards.feathers).toBe(40 + 80);
    expect(d.counters.kills).toBe(24999);
  });

  it('bossKills: 우두머리를 처음 쓰러뜨린 판에 「문턱 넘기」', () => {
    const d = freshSave(0);
    d.achievements['ach.cheotbam'] = 0;
    d.achievements['ach.igyeong'] = 0;
    const rewards = applyResult(d, finished({ act: 2, bossKills: ['saebyeokjabi'] }).result, finished().info, 1);
    expect(rewards.achievements).toEqual(['ach.munteok']);
    // 우두머리를 처음 잡은 황금알 하나는 굴이 따로 준다. 업적 보상은 깃털 30
    expect(rewards.feathers).toBe(30);
    expect(rewards.firstKills).toEqual(['saebyeokjabi']);
  });

  it('dawns: 날이 밝는 것을 다섯 번 보면 「헛걸음 다섯」, 이긴 판은 세지 않는다', () => {
    const d = freshSave(0);
    for (const id of ['ach.cheotbam', 'ach.bamjigi', 'ach.igyeong', 'ach.samgyeong', 'ach.sagyeong', 'ach.ogyeong']) d.achievements[id] = 0;
    for (let i = 0; i < 4; i++) applyResult(d, finished().result, finished().info, i);
    applyResult(d, finished({ won: true }).result, finished().info, 10);
    expect(d.counters.dawns).toBe(4);
    expect(owns(d, 'ach.heotgeoreum')).toBe(false);
    const rewards = applyResult(d, finished().result, finished().info, 11);
    expect(rewards.achievements).toEqual(['ach.heotgeoreum']);
    expect(rewards.feathers).toBe(25);
  });

  it('events: 사건을 스무 번 겪으면 「구경꾼」', () => {
    const d = freshSave(0);
    d.achievements['ach.cheotbam'] = 0;
    expect(applyResult(d, finished({ counters: { events: 19 } }).result, finished().info, 1).achievements).toEqual([]);
    const rewards = applyResult(d, finished({ counters: { events: 2 } }).result, finished().info, 2);
    expect(rewards.achievements).toEqual(['ach.gugyeong']);
    expect(rewards.feathers).toBe(30);
  });

  it('max:level: 단계는 한 판 안에서만 센다. 19단계 두 판으로는 「스무 고개」 가 아니다', () => {
    const d = freshSave(0);
    d.achievements['ach.cheotbam'] = 0;
    applyResult(d, finished({ level: 19 }).result, finished().info, 1);
    applyResult(d, finished({ level: 19 }).result, finished().info, 2);
    expect(d.counters['max:level']).toBe(19);
    expect(owns(d, 'ach.seumugogae')).toBe(false);
    const rewards = applyResult(d, finished({ level: 21 }).result, finished().info, 3);
    expect(rewards.achievements).toEqual(['ach.seumugogae']);
    expect(rewards.feathers).toBe(40);
  });

  it('max:act: 들어선 경마다 하나씩, 오경에서 쓰러져도 넷이 다 이루어진다', () => {
    const d = freshSave(0);
    d.achievements['ach.cheotbam'] = 0;
    expect(applyResult(d, finished({ act: 1 }).result, finished().info, 1).achievements).toEqual([]);
    expect(applyResult(d, finished({ act: 2 }).result, finished().info, 2).achievements).toEqual(['ach.igyeong']);
    const rewards = applyResult(d, finished({ act: 5 }).result, finished().info, 3);
    expect(rewards.achievements.sort()).toEqual(['ach.ogyeong', 'ach.sagyeong', 'ach.samgyeong']);
    expect(rewards.feathers).toBe(50 + 70 + 90);
  });

  it('wins: 처음 밤을 지킨 판에 「밤지기」 가 깃털 100 · 황금알 3 을 준다', () => {
    const d = freshSave(0);
    for (const id of ['ach.cheotbam', 'ach.igyeong', 'ach.samgyeong', 'ach.sagyeong', 'ach.ogyeong']) d.achievements[id] = 0;
    const rewards = applyResult(d, finished({ won: true }).result, finished().info, 1);
    expect(rewards.achievements).toEqual(['ach.bamjigi']);
    expect(rewards.feathers).toBe(100);
    expect(rewards.eggs).toBe(3);
    expect(d.eggs).toBe(3);
  });

  it('max:depthWon: 진 판의 깊이는 세지 않고, 깊이 20 을 이기면 깊이 업적 다섯이 한꺼번에', () => {
    const d = freshSave(0);
    for (const id of ['ach.cheotbam', 'ach.bamjigi', 'ach.igyeong', 'ach.samgyeong', 'ach.sagyeong', 'ach.ogyeong']) d.achievements[id] = 0;
    expect(applyResult(d, finished({ won: true, depth: 0 }).result, finished({ depth: 0 }).info, 1).achievements).toEqual([]);
    const lost = finished({ act: 5, depth: 5 });
    expect(applyResult(d, lost.result, lost.info, 2).achievements).toEqual([]);
    expect(d.counters['max:depthWon']).toBe(0);
    const one = finished({ won: true, depth: 1 });
    expect(applyResult(d, one.result, one.info, 3).achievements).toEqual(['ach.gipi1']);
    const deep = finished({ won: true, depth: 20 });
    const rewards = applyResult(d, deep.result, deep.info, 4);
    const expected = ['ach.gipi10', 'ach.gipi15', 'ach.gipi20', 'ach.gipi5'];
    expect(rewards.achievements.sort()).toEqual(expected);
    expect(rewards.feathers).toBe(paid(expected).feathers);
    expect(rewards.eggs).toBe(paid(expected).eggs);
  });

  it('max:endless: 끝없는 밤의 길목은 판마다 가장 먼 것만 남는다. 40 두 판으로는 48 이 아니다', () => {
    const d = freshSave(0);
    for (const id of ['ach.cheotbam', 'ach.igyeong', 'ach.samgyeong', 'ach.sagyeong', 'ach.ogyeong', 'ach.heotgeoreum']) d.achievements[id] = 0;
    for (let i = 0; i < 2; i++) {
      const r = finished({ mode: 'endless', act: 6, endless: 40 });
      expect(applyResult(d, r.result, r.info, i).achievements).toEqual([]);
    }
    expect(d.counters['max:endless']).toBe(40);
    // 이야기 판은 이 카운터를 적지 않는다
    applyResult(d, finished({ act: 5 }).result, finished().info, 5);
    expect(d.counters['max:endless']).toBe(40);
    const r48 = finished({ mode: 'endless', act: 8, endless: 48 });
    expect(applyResult(d, r48.result, r48.info, 6).achievements).toEqual(['ach.saebyeokeomneun']);
    const r130 = finished({ mode: 'endless', act: 14, endless: 130 });
    const rewards = applyResult(d, r130.result, r130.info, 7);
    expect(rewards.achievements).toEqual(['ach.haegaijeot']);
    expect(rewards.feathers).toBe(800);
    expect(rewards.eggs).toBe(12);
  });
});

describe('업적 AC1 · AC2: 게임이 부르는 굴(createMeta)', () => {
  it('첫 판들을 지나며 진행 막대가 차고, 숨긴 것은 이룰 때까지 목표만 쥔다', () => {
    let clock = 1_000;
    const meta = createMeta({ storage: null, page: null, host: () => null, now: () => clock });
    meta.load();

    // 이경에서 진 판: 닭 1,200 · 대장닭 31 · 울음 25 · 사건 3 · 12단계
    clock += 1;
    const first = finished({ act: 2, level: 12, kills: 1200, counters: { usurps: 31, crowCuts: 25, events: 3 } });
    const r1 = meta.applyRunResult(first.result, first.info);
    expect(r1.achievements.sort()).toEqual(['ach.cheonmari', 'ach.cheotbam', 'ach.igyeong', 'ach.ipdansok', 'ach.seoyeol']);
    expect(r1.feathers).toBe(25 + 20 + 30 + 25 + 20);
    expect(meta.save.value.feathers).toBe(120);
    expect(meta.achievementProgress('ach.gugyeong')).toEqual({ value: 3, goal: 20, done: false });
    expect(meta.achievementProgress('ach.bamchamgeori')).toEqual({ value: 1200, goal: 5000, done: false });
    expect(meta.achievementProgress('ach.cheonmari')).toEqual({ value: 1000, goal: 1000, done: true });

    // 끝없는 밤 52 길목: 「새벽 없는 밤」, 「해가 잊었다」 는 아직
    clock += 1;
    const endless = finished({ mode: 'endless', act: 9, level: 31, endless: 52, bossKills: ['saebyeokjabi'] });
    const r2 = meta.applyRunResult(endless.result, endless.info);
    // 아홉째 경까지 갔으니 삼경 · 사경 · 오경도 함께 넘었다
    expect(r2.achievements.sort()).toEqual([
      'ach.munteok',
      'ach.ogyeong',
      'ach.saebyeokeomneun',
      'ach.sagyeong',
      'ach.samgyeong',
      'ach.seumugogae',
    ]);
    expect(r2.feathers).toBe(30 + 90 + 200 + 70 + 50 + 40);
    // 황금알: 「새벽 없는 밤」 2 + 새벽잡이를 처음 잡은 1
    expect(r2.eggs).toBe(3);
    expect(meta.achievementProgress('ach.haegaijeot')).toEqual({ value: 52, goal: 120, done: false });
    expect(Achievements.get('ach.haegaijeot').hidden).toBe(true);

    // 깊이 1 을 이기면 「밤지기」 와 「한 길 물속」
    clock += 1;
    const win = finished({ won: true, depth: 1, level: 24 });
    const r3 = meta.applyRunResult(win.result, win.info);
    expect(r3.achievements.sort()).toEqual(['ach.bamjigi', 'ach.gipi1']);
    expect(r3.feathers).toBe(100 + 100);
    expect(r3.eggs).toBe(3 + 2);
    expect(meta.save.value.achievements['ach.gipi1']).toBe(clock);
  });
});

function owns(d: SaveData, id: string): boolean {
  return Object.prototype.hasOwnProperty.call(d.achievements, id);
}
