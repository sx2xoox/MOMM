/**
 * 토막 묶음 T1 (story.md §2.1 · §2.2: st.100.intro · st.201–st.208) · T3 (§2.4: st.411–st.470).
 *
 * 무엇을 보나
 *  - 등록: 파일마다 하나, 파일 이름은 id 의 점을 줄표로, 때(when) · 줄이 설계서 그대로, id 의 숫자가 도감에 놓이는 차례다.
 *  - 글: 줄 40자 · 다섯 줄 안, 마침표로 끝나고 쓰지 않는 말 · 꼴이 없다. 어미는 쓰러지지 않는다.
 *  - 판에서 실제로 걸리는가:
 *    · intro · char:<id> 는 판이 열릴 때 판 진행 층이 찾는다. 첫 판이면 첫 밤 → 그 밤손님 → 초경, 종이 석 장(9줄).
 *    · boss:<id> 는 그 우두머리가 쓰러진 뒤, 보상을 고르고 지도로 돌아가기 앞에 뜬다. 첫닭 뒤에는 「처음 지킨 밤」 이 결과 앞에 뒤따르고,
 *      첫닭이 끝내 울지 않았으면 이야기꾼의 두 줄 · 어미 싸움 · 어미 토막 · 「처음 지킨 밤」 의 차례다.
 *    · 판 세션(src/game/session.ts)을 브라우저 없이 열어, 덧판이 읽는 S.story 에 실린 토막을 그대로 모은다.
 *    · 토막은 혼자일 때만, 한 번씩만 나온다.
 *  진짜 콘텐츠(@/content)를 다 싣는다. 밤손님(A1)이나 우두머리(B5)가 아직 쓰이는 중이면 같은 id 로 대역을 세운다
 *  (족제비 · 새벽잡이의 사본). 진짜가 들어오면 대역은 서지 않고 진짜로 돈다. 대역이 섰는지는 describe 이름에 적힌다.
 *  진짜 정의가 끝내 없으면 콘텐츠 문지기(rules.test.ts 「이야기」)가 when 의 id 를 잡는다.
 */
import '@/content';
import { afterEach, describe, expect, it } from 'vitest';
import { closeRun, configureSessions, openRun, session, type RunSession } from '@/game/session';
import * as S from '@/game/state';
import { t } from '@/i18n/ko';
import type { InputFrame } from '@/input/types';
import { createMeta, freshSave, SAVE_KEY } from '@/meta';
import type { Meta, StorageLike } from '@/meta';
import { Bosses, Characters, defineBoss, defineCharacter, Lores, Stories } from '@/sim/registry';
import { hurtPlayer } from '@/sim/damage';
import type { SimPlayer } from '@/sim/internal';
import { FINAL_BOSS, HIDDEN_BOSS, OMEN_LINES, OMEN_STORY, pilotStep, Run, storyDue } from '@/sim/run';
import type { RunHooks } from '@/sim/run';
import { killAll } from '@/sim/testkit';
import type { BossDef, MapNode, RunConfig, StoryDef } from '@/sim/types';
import { byOrder } from '@/ui/logic/codex';

const storyFiles = import.meta.glob<{ default: StoryDef }>(
  [
    '/src/content/story/st-100-intro.ts',
    '/src/content/story/st-201-jokjebi.ts',
    '/src/content/story/st-202-yeou.ts',
    '/src/content/story/st-203-bueongi.ts',
    '/src/content/story/st-204-sak.ts',
    '/src/content/story/st-205-dokkaebi.ts',
    '/src/content/story/st-206-neoguri.ts',
    '/src/content/story/st-207-dukkeobi.ts',
    '/src/content/story/st-208-horangi.ts',
    '/src/content/story/st-411-saebyeokjabi.ts',
    '/src/content/story/st-412-alhalmeom.ts',
    '/src/content/story/st-421-banban.ts',
    '/src/content/story/st-422-gamasot.ts',
    '/src/content/story/st-431-dalgyalgwisin.ts',
    '/src/content/story/st-432-mujeongran.ts',
    '/src/content/story/st-441-huindak.ts',
    '/src/content/story/st-442-ogol.ts',
    '/src/content/story/st-451-gyeryong.ts',
    '/src/content/story/st-452-gajjabonghwang.ts',
    '/src/content/story/st-460-cheotdak.ts',
    '/src/content/story/st-470-eomi.ts',
  ],
  { eager: true },
);

// ── 설계서의 글 (story.md §2.1 · §2.2 · §2.4) ───────────────────────────────

interface StorySpec {
  id: string;
  when: string;
  lines: string[];
}
const story = (id: string, when: string, lines: string[]): StorySpec => ({ id, when, lines });

const INTRO = story('st.100.intro', 'intro', [
  '밤에 닭이 울었다. 좋은 징조는 아니다.',
  '닭이 울면 날이 밝는다. 적어도 닭은 그렇게 믿는다.',
  '요즘은 자정에도 운다. 밤이 반 토막이 났다.',
  '밤에 사는 것 하나가 굴을 나섰다. 조용히 시키러 간다.',
]);

const GUEST_STORIES: StorySpec[] = [
  story('st.201.jokjebi', 'char:jokjebi', ['족제비는 닭장 세 곳을 돌며 알을 거둔다.', '밤이 짧아져 요즘은 두 곳밖에 못 돈다.', '나선 까닭은 그것이다. 밤 걱정은 가는 길에 생각해 냈다.']),
  story('st.202.yeou', 'char:yeou', ['여우는 사람으로 둔갑해 장 구경 가는 재미로 산다.', '닭이 울면 둔갑이 풀린다. 요즘은 자정에 꼬리가 나온다.', '엿을 사 먹다 들킨 것이 이번 달만 세 번이다.']),
  story('st.203.bueongi', 'char:bueongi', ['부엉이는 귀로 사냥한다.', '닭이 울면 쥐 발소리가 묻힌다. 사흘을 굶었다.', '닭에게 유감은 없다고 한다. 조용하기만 하면 된다고 한다.']),
  story('st.204.sak', 'char:sak', ['삵은 작년에 장닭에게 코를 쪼였다.', '그 얘기를 아직도 한다. 굴에서는 다들 외웠다.', '밤이 어쩌고는 핑계다. 그 장닭을 찾으러 간다.']),
  story('st.205.dokkaebi', 'char:dokkaebi', ['도깨비는 씨름을 하다가도 닭이 울면 가야 한다.', '요즘은 첫 판도 못 끝낸다.', '전적이 전부 비긴 판이다. 그게 분해서 나섰다.']),
  story('st.206.neoguri', 'char:neoguri', ['너구리는 닭장 뒤에 덫을 여섯 개 놓았다.', '닭이 일찍 우는 바람에 거두러 갈 틈이 없다.', '덫값이 아깝다고 했다. 까닭은 그게 전부다.']),
  story('st.207.dukkeobi', 'char:dukkeobi', ['두꺼비는 밤에 운다. 목청에는 자신이 있다.', '요즘은 제 울음이 닭 울음에 묻힌다.', '우는 것끼리 가릴 일이 있다며 나섰다.']),
  story('st.208.horangi', 'char:horangi', ['호랑이는 담배 한 대를 피우는 데 밤 하나가 든다.', '요즘은 반 대에서 날이 샌다.', '가장 늦게 나섰다. 피우던 것은 마저 피우고 왔다.']),
];

const BOSS_STORIES: StorySpec[] = [
  story('st.411.saebyeokjabi', 'boss:saebyeokjabi', ['새벽잡이가 쓰러졌다. 마당이 조용해졌다.', '그런데 동쪽에서 다른 닭이 운다. 더 멀리서.', '새벽잡이는 받아 우는 닭이었다. 메기는 닭은 따로 있다.']),
  story('st.412.alhalmeom', 'boss:alhalmeom', ['알할멈이 주저앉았다. 치마폭에서 알이 굴러 나왔다.', '전부 식은 알이다. 할멈은 그래도 품고 있었다.', '품는 쪽은 그런 것을 따지지 않는다.']),
  story('st.421.banban', 'boss:banban', ['반반이 갈라졌다. 후라이드는 왼쪽, 양념은 오른쪽으로 누웠다.', '평생 어느 쪽이 먼저냐로 다퉜다고 한다.', '한 마리였다는 얘기는 서로 꺼내지 않았다.']),
  story('st.422.gamasot', 'boss:gamasot', ['가마솥이 엎어졌다. 국물이 골목을 적셨다.', '뚝배기 속은 따뜻했을 것이다. 나오기 싫었을 만하다.', '자정의 울음만 아니었으면 지금도 자고 있었다.']),
  story('st.431.dalgyalgwisin', 'boss:dalgyalgwisin', ['달걀귀신이 흩어졌다. 얼굴은 끝내 없었다.', '깨지 못한 알들을 전부 제 새끼라고 불렀다.', '알들은 대답한 적이 없다. 귀신은 서운해하지 않았다.']),
  story('st.432.mujeongran', 'boss:mujeongran', ['무정란이 갈라졌다. 나온 것은 없었다.', '빈 알을 누가 이만큼 품었는지는 모른다.', '기다린 만큼 알은 커졌다. 깨는 것과는 다른 일이다.']),
  story('st.441.huindak', 'boss:huindak', ['흰닭이 가지에서 내려왔다. 다시 올라가지 않았다.', '옛날에 한 번 울어 금궤를 알렸다는 닭이다.', '그 한 번으로 여태 대접을 받았다. 닭으로서는 잘 풀린 편이다.']),
  story('st.442.ogol', 'boss:ogol', ['오골이 칼을 거두고 쓰러졌다. 끝까지 울지 않았다.', '밤에 일하는 닭이었다. 사정은 밤손님과 같다.', '삯을 닭 쪽에서 받았다. 다른 점은 그것뿐이다.']),
  story('st.451.gyeryong', 'boss:gyeryong', ['계룡이 똬리를 풀고 늘어졌다.', '용이 되다 만 닭인지 닭이 되다 만 용인지는 본인도 모른다.', '어느 쪽이 먼저냐고 묻는 이가 많았다. 그래서 사나워졌다.']),
  story('st.452.gajjabonghwang', 'boss:gajjabonghwang', ['가짜 봉황이 꺼졌다. 이번에는 재에서 일어나지 않았다.', '제가 닭이라는 것은 그때 처음 알았을 것이다.', '닭으로는 꽤 훌륭했다. 그 말을 해 준 닭이 없었다.']),
  story('st.460.cheotdak', 'boss:cheotdak', [
    '첫닭이 가지에서 떨어졌다. 생각보다 작은 닭이다.',
    '나무에 가장 가까이 앉아 빛을 가장 먼저 본다. 그래서 첫닭이다.',
    '하루만 안 울어 보면 알 일을 여태 못 해 보았다.',
    '그 하루가 무서웠다고 한다. 오늘이 그 하루다.',
  ]),
  story('st.470.eomi', 'boss:eomi', [
    '어미가 도로 앉았다. 날개 밑으로 빛이 들어갔다.',
    '품고 있는 것은 해다. 아직 깨지 않은 알이다.',
    '하루에 한 번 일어나 알을 굴린다. 그동안이 낮이다.',
    '닭이 울면 깬다. 자정에 울어도 깬다. 그래서 성이 나 있었다.',
    '밤은 어미가 알을 품는 시간이다. 조용히 해야 한다.',
  ]),
];

const STORY: StorySpec[] = [INTRO, ...GUEST_STORIES, ...BOSS_STORIES];
const STORY_IDS = STORY.map((s) => s.id);
const spec = (id: string): StorySpec => STORY.find((s) => s.id === id)!;
const storyOf = (when: string): string => STORY.find((s) => s.when === when)!.id;
const ko = (list: readonly { ko: string }[]): string[] => list.map((l) => l.ko);

/** roster.md 의 밤손님 여덟과 우두머리 열둘 (설계서 7장) */
const GUESTS = ['jokjebi', 'yeou', 'bueongi', 'sak', 'dokkaebi', 'neoguri', 'dukkeobi', 'horangi'] as const;
const BOSSES = [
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
  'cheotdak',
  'eomi',
] as const;
/** 우두머리가 서는 경 (어미는 지도에 미리 서지 않는다: 0) */
const BOSS_ACT: Record<(typeof BOSSES)[number], BossDef['act']> = {
  saebyeokjabi: 1,
  alhalmeom: 1,
  banban: 2,
  gamasot: 2,
  dalgyalgwisin: 3,
  mujeongran: 3,
  huindak: 4,
  ogol: 4,
  gyeryong: 5,
  gajjabonghwang: 5,
  cheotdak: 5,
  eomi: 0,
};
/** 경의 우두머리 길목에서 쓰러뜨려 보는 열하나 (어미는 첫닭 뒤에 이어 붙는 제자리에서만 본다) */
const ACT_BOSSES = BOSSES.filter((id) => id !== HIDDEN_BOSS);

// ── 대역 (다른 묶음이 아직 쓰는 중인 밤손님 · 우두머리) ─────────────────────

const standIns: string[] = [];
for (const id of GUESTS) {
  if (Characters.has(id)) continue;
  defineCharacter({ ...Characters.get('jokjebi'), id });
  standIns.push(id);
}
for (const id of BOSSES) {
  if (Bosses.has(id)) continue;
  const { unlock: _unlock, ...base } = Bosses.get('saebyeokjabi');
  defineBoss({ ...base, id, act: BOSS_ACT[id] });
  standIns.push(id);
}
const STAND_INS = standIns.length > 0 ? `대역: ${standIns.join(' · ')}` : '대역 없음';

// ── 판 ──────────────────────────────────────────────────────────────────────

const IDLE: InputFrame = { mx: 0, my: 0, aim: 0, aimDist: 200, fire: false, dash: false, skill: false, interact: false };

function config(seed: string, charId: string = 'jokjebi', over: Partial<RunConfig> = {}): RunConfig {
  const players = over.players ?? [{ slot: 0, name: '시험', charId, local: true }];
  return {
    seed,
    mode: 'story',
    depth: 0,
    whims: [],
    players,
    metaMods: players.map(() => []),
    perks: players.map(() => []),
    unlocked: [],
    ...over,
  };
}

const hooks = (seen: (id: string) => boolean): Partial<RunHooks> => ({ seenStory: seen, flow: () => undefined });

/**
 * 싸움을 곧바로 끝낸다 (tests/run/_defs.ts 의 winFight 와 같은 수): 닭이 나오는 족족 쓰러뜨리고 밤손님은 다치지 않게 둔다.
 * 세계는 진짜로 굴러가므로 우두머리의 단계 · 등장 · 쓰러짐이 판 진행 층에 실제와 같은 신호로 간다. each 는 틱마다 먼저 불린다.
 */
function winFight(run: Run, each?: () => void, maxSeconds = 240): void {
  const limit = Math.round(maxSeconds * 60);
  for (let i = 0; i < limit && (run.phase === 'combat' || run.phase === 'levelup'); i++) {
    if (run.phase === 'levelup') {
      if (!pilotStep(run)) throw new Error('단계 올림에서 멈췄다');
      continue;
    }
    const w = run.world;
    for (const p of w.players) (p as { iframes: number }).iframes = 1;
    each?.();
    if (i % 6 === 0) killAll(w, 0);
    for (const pk of w.pickups) pk.towardId = 0;
    run.step([IDLE]);
    w.fx.length = 0;
  }
  if (run.phase === 'combat' || run.phase === 'levelup') throw new Error(`싸움이 ${maxSeconds}초 안에 끝나지 않았다`);
}

/** 판 진행 층에서 뜨는 토막을 읽어 넘기며 모은다 */
function readStories(run: Run, shown: string[]): void {
  for (let guard = 0; guard < 16 && run.phase === 'story'; guard++) {
    shown.push(run.storyId!);
    expect(run.ackStory()).toBe(true);
  }
}

/** 지도에 설 때까지 (토막은 모은다) */
function toMap(run: Run, shown: string[]): void {
  for (let guard = 0; guard < 400 && run.phase !== 'map'; guard++) {
    if (run.phase === 'story') readStories(run, shown);
    else if (run.phase === 'combat' || run.phase === 'levelup') winFight(run);
    else if (!pilotStep(run)) throw new Error(`${run.phase} 에서 멈췄다`);
  }
  expect(run.phase).toBe('map');
}

/** 이 경의 끝 길목 (우두머리) */
const lastNode = (run: Run): MapNode => {
  const nodes = run.map.nodes;
  return nodes.find((n) => n.kind === 'boss' && n.next.length === 0) ?? nodes[nodes.length - 1]!;
};

/** 그 길목 바로 앞에 선 셈 치고 그리로 간다 (개발 도구의 ?act= 건너뛰기와 같은 수) */
function travel(run: Run, node: MapNode, pick: (id: number) => boolean = (id) => run.pickNode(id)): void {
  const parent = run.map.nodes.find((n) => n.next.includes(node.id));
  if (parent) (run.map as { at: number }).at = parent.id;
  expect(pick(node.id)).toBe(true);
}

// ── 굴과 판 세션 ────────────────────────────────────────────────────────────

/** 이 저장을 담은 저장소로 굴을 연다 (게임이 여는 길: createMeta → load) */
function metaWith(edit: (d: ReturnType<typeof freshSave>) => void = () => undefined): Meta {
  const d = freshSave(0);
  edit(d);
  const kept = new Map<string, string>([[SAVE_KEY, JSON.stringify(d)]]);
  const storage: StorageLike = {
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => void kept.set(k, v),
    removeItem: (k) => void kept.delete(k),
  };
  const m = createMeta({ storage, page: null, host: () => null });
  m.load();
  return m;
}

interface Shown {
  id: string;
  /** 그 토막이 뜬 때의 경 */
  act: number;
  at: 'run' | 'end';
  lines: string[];
}

function open(meta: Meta, seed: string, charId = 'jokjebi'): RunSession {
  configureSessions({ meta });
  const s = openRun({ charId, weaponId: null, depth: 0, whims: [], mode: 'story', seed });
  expect(s).not.toBeNull();
  return s!;
}

/**
 * 덧판이 하듯 S.story 의 토막을 읽고 넘기며 판을 몬다. 지도에서는 onMap 이 길목을 고르고, 참을 돌려주면 멈춘다.
 * 싸움은 winFight 로(each 는 싸움의 틱마다), 그 밖의 고르기는 판 세션의 단추로 넘긴다. 판이 끝나면 결과 앞의 토막까지 읽는다.
 */
function drive(s: RunSession, shown: Shown[], onMap: () => boolean, each?: () => void): void {
  for (let guard = 0; guard < 2000; guard++) {
    expect(S.crash.value).toBeNull();
    const st = S.story.value;
    if (st !== null) {
      shown.push({ id: st.id, act: s.run.act, at: st.at, lines: ko(st.lines) });
      expect(session.ackStory()).toBe(true);
      continue;
    }
    const phase = s.run.phase;
    if (phase === 'ended') return;
    if (phase === 'map') {
      if (onMap()) return;
      continue;
    }
    if (phase === 'combat' || phase === 'levelup') {
      winFight(s.run, each);
      continue;
    }
    if (!(session.leaveOffer() || session.restChoose('heal') || session.skipOffer() || pilotStep(s.run))) throw new Error(`${phase} 에서 멈췄다`);
  }
  throw new Error('판이 끝나지 않았다');
}

/** 첫 지도에서 멈춘다 */
const stopAtMap = (): boolean => true;

/**
 * 경 넷은 끝 길목을 쉼터로 바꿔 건너뛰고(싸우지 않는다), 오경에서는 끝 우두머리(첫닭) 길목으로 곧장 간다.
 * 다음 경으로 넘어갈 때마다 그 경의 토막이 뜬다.
 */
function toFinal(s: RunSession): () => boolean {
  return () => {
    const node = lastNode(s.run);
    if (s.run.act < 5) node.kind = 'rest';
    else expect(node.bossId).toBe(FINAL_BOSS);
    travel(s.run, node, (id) => session.pickNode(id));
    return false;
  };
}

afterEach(() => {
  closeRun(null);
});

// ── 시험 ────────────────────────────────────────────────────────────────────

describe('토막 T1 · T3: 등록', () => {
  it('토막 21개가 파일마다 하나씩, 설계서의 때 · 줄 그대로 등록된다', () => {
    expect(Object.keys(storyFiles)).toHaveLength(21);
    for (const [path, mod] of Object.entries(storyFiles)) {
      // 파일 이름은 id 의 점을 줄표로 바꾼 것이다
      expect(path.endsWith(`/${mod.default.id.replace(/\./g, '-')}.ts`), path).toBe(true);
    }
    expect(Object.values(storyFiles).map((m) => m.default.id).sort()).toEqual([...STORY_IDS].sort());
    for (const s of STORY) {
      const def = Stories.get(s.id);
      expect(def).toBe(Object.values(storyFiles).find((m) => m.default.id === s.id)!.default);
      expect(def.when, s.id).toBe(s.when);
      expect(ko(def.lines), s.id).toEqual(s.lines);
    }
  });

  it('줄 수가 설계서의 표대로다: 첫 밤 4 · 밤손님 3 · 우두머리 3 · 첫닭 4 · 어미 5', () => {
    const count = (id: string): number => Stories.get(id).lines.length;
    expect(count('st.100.intro')).toBe(4);
    for (const s of GUEST_STORIES) expect(count(s.id), s.id).toBe(3);
    for (const s of BOSS_STORIES) expect(count(s.id), s.id).toBe(s.id === 'st.460.cheotdak' ? 4 : s.id === 'st.470.eomi' ? 5 : 3);
  });

  it('밤손님 여덟 · 우두머리 열둘에 하나씩, 한 때에 토막 하나다', () => {
    expect(GUEST_STORIES.map((s) => s.when)).toEqual(GUESTS.map((id) => `char:${id}`));
    expect(BOSS_STORIES.map((s) => s.when)).toEqual(BOSSES.map((id) => `boss:${id}`));
    // 같은 때의 다른 토막이 앞에 있으면 이 묶음의 것이 밀린다: 등록된 토막 전부에서 이 때는 이 토막 하나뿐이다
    for (const s of STORY) {
      expect(
        Stories.all()
          .filter((d) => d.when === s.when)
          .map((d) => d.id),
        s.when,
      ).toEqual([s.id]);
    }
  });

  it('id 의 숫자가 도감에 놓이는 순서다: 첫 밤 → 밤손님 → 경 → 우두머리 → 새벽 → 지킨 밤', () => {
    const num = (id: string): number => Number(id.split('.')[1]);
    const byPath = Object.keys(storyFiles)
      .sort()
      .map((p) => storyFiles[p]!.default.id);
    expect(byPath).toEqual(STORY_IDS);
    expect(byPath.map(num)).toEqual([100, 201, 202, 203, 204, 205, 206, 207, 208, 411, 412, 421, 422, 431, 432, 441, 442, 451, 452, 460, 470]);
    // 도감 「이야기」 탭이 늘어놓는 차례(byOrder: order 가 없으면 id 순)에서도 숫자가 커지기만 하고, 첫 밤이 맨 앞이다
    const told = byOrder(Stories.all())
      .map((d) => d.id)
      .filter((id) => /^st\.\d+\./.test(id))
      .map(num);
    expect(told).toEqual([...told].sort((a, b) => a - b));
    expect(told[0]).toBe(100);
    for (const s of STORY) expect(Stories.get(s.id).order, s.id).toBeUndefined();
  });

  it('도감에 뜨는 이름: 「첫 밤」 · 「족제비의 첫 밤」 · 「새벽잡이, 쓰러진 뒤」 · 어미만 「어미, 도로 앉은 뒤」', () => {
    expect(t('tale.intro')).toBe('첫 밤');
    expect(t('tale.char', { name: '족제비' })).toBe('족제비의 첫 밤');
    expect(t('tale.boss', { name: '새벽잡이' })).toBe('새벽잡이, 쓰러진 뒤');
    expect(t('tale.bossEomi')).toBe('어미, 도로 앉은 뒤');
  });
});

describe('토막 T1 · T3: 글', () => {
  it('줄 40자 · 다섯 줄 안, 마침표로 끝나고 쓰지 않는 꼴 · 말이 없다', () => {
    for (const s of STORY) {
      const def = Stories.get(s.id);
      expect(def.lines.length, s.id).toBeGreaterThanOrEqual(1);
      expect(def.lines.length, s.id).toBeLessThanOrEqual(5);
      for (const { ko: line } of def.lines) {
        expect([...line].length, `${s.id} "${line}"`).toBeLessThanOrEqual(40);
        expect(line.trim(), `${s.id} "${line}"`).toBe(line);
        expect(line.endsWith('.'), `${s.id} "${line}"`).toBe(true);
        expect(/[—…!?\n\t]|\.\.\.|\p{Extended_Pictographic}/u.test(line), `${s.id} "${line}"`).toBe(false);
        expect(
          /스테이지|레벨|엘리트|게임 오버|당신|버프|스택|쿨타임|아이템|스킬|캐릭터|경험치|골드|코인|강력한|압도적|궁극|전설의|진정한|보스/.test(line),
          `${s.id} "${line}"`,
        ).toBe(false);
      }
    }
  });

  it('어미는 쓰러지지 않는다: 도로 앉는다. 해가 깰지는 「아직」 까지만 말한다', () => {
    const eomi = ko(Stories.get('st.470.eomi').lines).join(' ');
    expect(eomi).not.toMatch(/쓰러/);
    expect(eomi).toMatch(/도로 앉았다/);
    expect(eomi).toMatch(/아직 깨지 않은 알/);
  });

  it('「품는 쪽은 그런 것을 따지지 않는다」 는 알할멈의 토막과 도감 「아직」 두 곳에만 있다', () => {
    const PHRASE = '품는 쪽은 그런 것을 따지지 않는다';
    const where = [...Stories.all(), ...Lores.all()].filter((d) => d.lines.some((l) => l.ko.includes(PHRASE))).map((d) => d.id);
    expect(where).toContain('st.412.alhalmeom');
    expect(where.length).toBeLessThanOrEqual(2);
    if (Lores.has('l.54.ajik')) expect(where.sort()).toEqual(['l.54.ajik', 'st.412.alhalmeom']);
  });
});

describe('토막 T1 · T3: 때에 맞는 토막을 찾는다 (storyDue)', () => {
  it.each(STORY.map((s) => [s.id, s] as const))('%s', (_id, s) => {
    expect(storyDue(s.when, () => false)).toBe(s.id);
    // 본 토막은 다시 나오지 않는다
    expect(storyDue(s.when, (id) => id === s.id)).toBeNull();
  });
});

describe(`토막 T1: 판이 열릴 때 (${STAND_INS})`, () => {
  it('첫 판: 첫 밤 → 그 밤손님 → 초경, 종이 석 장 9줄이 지도 앞에 덧판(S.story)으로 뜬다', () => {
    const meta = metaWith();
    const s = open(meta, 't-story/first');
    const shown: Shown[] = [];
    drive(s, shown, stopAtMap);
    expect(shown.map((x) => [x.id, x.act, x.at])).toEqual([
      ['st.100.intro', 1, 'run'],
      ['st.201.jokjebi', 1, 'run'],
      ['st.301.act1', 1, 'run'],
    ]);
    expect(shown[0]!.lines).toEqual(INTRO.lines);
    expect(shown[1]!.lines).toEqual(spec('st.201.jokjebi').lines);
    expect(shown.reduce((n, x) => n + x.lines.length, 0)).toBe(9);
    // 읽은 토막은 굴에 남는다 (도감 「이야기」 탭이 meta.storySeen 으로 묻는다)
    for (const id of ['st.100.intro', 'st.201.jokjebi']) expect(meta.storySeen(id), id).toBe(true);
    expect(meta.storySeen('st.202.yeou')).toBe(false);
    closeRun(null);

    // 같은 밤손님의 두 번째 판: 아무것도 뜨지 않는다
    const again: Shown[] = [];
    drive(open(meta, 't-story/again'), again, stopAtMap);
    expect(again).toEqual([]);
    closeRun(null);

    // 처음 고른 다른 밤손님: 그 밤손님의 토막만
    const other: Shown[] = [];
    drive(open(meta, 't-story/other', 'yeou'), other, stopAtMap);
    expect(other.map((x) => [x.id, x.at, x.lines])).toEqual([['st.202.yeou', 'run', spec('st.202.yeou').lines]]);
    expect(meta.storySeen('st.202.yeou')).toBe(true);
  });

  it.each(GUESTS.map((id) => [id] as const))('char:%s — 처음 고른 판의 시작에 첫 밤 다음으로 뜬다', (charId) => {
    const mine = storyOf(`char:${charId}`);
    // 아무것도 본 적 없는 굴
    const run = Run.create(config(`t-story/char/${charId}`, charId), hooks(() => false));
    expect(run.phase).toBe('story');
    const shown: string[] = [];
    toMap(run, shown);
    expect(shown).toEqual(['st.100.intro', mine, 'st.301.act1']);
    // 첫 밤과 초경을 이미 들은 굴: 그 밤손님의 토막만
    const seen = new Set(['st.100.intro', 'st.301.act1']);
    const second = Run.create(config(`t-story/char2/${charId}`, charId), hooks((id) => seen.has(id)));
    const shown2: string[] = [];
    toMap(second, shown2);
    expect(shown2).toEqual([mine]);
    // 다른 밤손님의 토막은 뜨지 않는다
    for (const s of GUEST_STORIES) if (s.id !== mine) expect(shown).not.toContain(s.id);
  });

  it('함께하기에서는 토막이 나오지 않는다', () => {
    const players = [
      { slot: 0, name: '하나', charId: 'jokjebi', local: true },
      { slot: 1, name: '둘', charId: 'yeou', local: true },
    ];
    const run = Run.create(config('t-story/coop', 'jokjebi', { players }), hooks(() => false));
    expect(run.phase).not.toBe('story');
    expect(run.storyId).toBeNull();
  });
});

describe(`토막 T3: 우두머리가 쓰러진 뒤 (${STAND_INS})`, () => {
  it.each(ACT_BOSSES.map((id) => [id] as const))('boss:%s — 쓰러뜨리면 보상 뒤 · 지도 앞에 뜨고, 다시는 뜨지 않는다', (bossId) => {
    const mine = storyOf(`boss:${bossId}`);
    // 이 묶음의 토막만 아직 안 들은 굴 (경 · 새벽 토막이 섞이지 않게)
    const read = new Set<string>(STORY_IDS.filter((id) => id !== mine));
    const seen = (id: string): boolean => !STORY_IDS.includes(id) || read.has(id);
    const run = Run.create(config(`t-story/boss/${bossId}`), hooks(seen));
    const shown: string[] = [];
    toMap(run, shown);
    expect(shown).toEqual([]);

    // 초경의 우두머리 길목에 이 우두머리를 세우고 그리로 간다
    const node = lastNode(run);
    expect(node.kind).toBe('boss');
    node.bossId = bossId;
    travel(run, node);
    expect(run.phase).toBe('combat');
    expect(run.world.spec!.bossId).toBe(bossId);
    // 첫닭은 울음을 한 번 다 운 셈으로 친다 (어미 길목이 붙지 않게: 어미는 아래에서 따로 본다)
    winFight(run, bossId === FINAL_BOSS ? () => void (run.world.bossCrowsDone = 1) : undefined);
    expect(run.counter(`boss:${bossId}`)).toBe(1);
    // 우두머리의 보상을 먼저 고르고, 지도로 돌아가기 앞에 토막이 뜬다
    expect(run.phase).toBe('offer');
    expect(run.offer?.kind).toBe('reward');
    expect(shown).toEqual([]);
    for (let guard = 0; guard < 40 && run.phase !== 'story' && run.phase !== 'map'; guard++) expect(pilotStep(run)).toBe(true);
    expect(run.phase).toBe('story');
    readStories(run, shown);
    expect(shown).toEqual([mine]);
    expect(run.phase).toBe('map');
    read.add(mine);

    // 이미 들은 굴에서는 같은 우두머리를 또 쓰러뜨려도 뜨지 않는다
    const again = Run.create(config(`t-story/boss2/${bossId}`), hooks(seen));
    toMap(again, shown);
    const node2 = lastNode(again);
    node2.bossId = bossId;
    travel(again, node2);
    winFight(again, bossId === FINAL_BOSS ? () => void (again.world.bossCrowsDone = 1) : undefined);
    expect(again.counter(`boss:${bossId}`)).toBe(1);
    toMap(again, shown);
    expect(shown).toEqual([mine]);
  });

  it('우두머리에게 지면 그 우두머리의 토막은 뜨지 않는다: 결과 앞에는 「첫 새벽」 만', () => {
    // 첫 밤 · 밤손님 · 초경 토막은 들은 굴 (지도 앞에 아무것도 뜨지 않게)
    const meta = metaWith((d) => {
      for (const id of ['st.100.intro', 'st.201.jokjebi', 'st.301.act1']) d.story[id] = true;
    });
    const s = open(meta, 't-story/lose');
    const shown: Shown[] = [];
    drive(s, shown, stopAtMap);
    expect(shown).toEqual([]);
    const node = lastNode(s.run);
    node.bossId = 'alhalmeom';
    travel(s.run, node, (id) => session.pickNode(id));
    expect(s.run.world.spec!.bossId).toBe('alhalmeom');
    // 우두머리와 2초 맞선 뒤 밤손님이 쓰러진다 (거짓 새벽의 벌과 같은 길: 무적을 넘는 피해)
    const w = s.run.world;
    const p = w.players[0] as SimPlayer;
    for (let i = 0; i < 600 && s.run.phase === 'combat'; i++) {
      if (i === 120) expect(hurtPlayer(w, p, p.maxHp * 10, 0, null, p.x, p.y, null, true)).toBe(true);
      s.run.step([IDLE]);
    }
    drive(s, shown, () => {
      throw new Error('진 판이 지도로 돌아갔다');
    });
    const r = S.results.value!;
    expect(r.won).toBe(false);
    expect(r.result.bossKills).toEqual([]);
    expect(shown.map((x) => [x.id, x.at])).toEqual([['st.501.dawn1', 'end']]);
    expect(meta.storySeen('st.412.alhalmeom')).toBe(false);
  });

  it('첫닭은 오경 끝에서: 첫닭의 토막이 판 안에서, 「처음 지킨 밤」 이 결과 앞에서 잇달아 뜬다', () => {
    const meta = metaWith();
    const s = open(meta, 't-story/final');
    const shown: Shown[] = [];
    // 첫닭은 울음을 한 번 다 운 셈 (어미 길목 없이 판이 끝난다)
    drive(s, shown, toFinal(s), () => void (s.run.world.bossCrowsDone = 1));
    const r = S.results.value!;
    expect(r.won).toBe(true);
    expect(r.result.bossKills.at(-1)).toBe(FINAL_BOSS);
    // 첫 판이라 앞에는 첫 밤 · 밤손님 · 경 다섯의 토막이 있다
    expect(shown.map((x) => x.id)).toEqual([
      'st.100.intro',
      'st.201.jokjebi',
      'st.301.act1',
      'st.302.act2',
      'st.303.act3',
      'st.304.act4',
      'st.305.act5',
      'st.460.cheotdak',
      'st.601.win1',
    ]);
    const tail = shown.slice(-2);
    expect(tail.map((x) => [x.id, x.act, x.at])).toEqual([
      ['st.460.cheotdak', 5, 'run'],
      ['st.601.win1', 5, 'end'],
    ]);
    expect(tail[0]!.lines).toEqual(spec('st.460.cheotdak').lines);
    expect(r.storyId).toBe('st.601.win1');
    expect(meta.storySeen('st.460.cheotdak')).toBe(true);
    expect(meta.storySeen('st.470.eomi')).toBe(false);
  });

  it('어미: 첫닭이 끝내 울지 않으면 이야기꾼의 두 줄 → 어미 싸움 → 어미 토막 → 「처음 지킨 밤」', () => {
    // 어미가 잠겨 있으면 풀어 둔 굴 (어미의 unlock 업적을 이룬 것으로)
    const unlock = Bosses.get(HIDDEN_BOSS).unlock;
    const meta = metaWith((d) => {
      if (unlock !== undefined) d.achievements[unlock] = 1;
    });
    const s = open(meta, 't-story/eomi');
    const shown: Shown[] = [];
    const bosses: string[] = [];
    // 싸움마다 우두머리를 적고, 울음은 한 번도 다 울지 못한 채로 둔다
    drive(s, shown, toFinal(s), () => {
      const id = s.run.world.spec?.bossId;
      if (id !== undefined && bosses.at(-1) !== id) bosses.push(id);
      s.run.world.bossCrowsDone = 0;
    });
    expect(bosses).toEqual([FINAL_BOSS, HIDDEN_BOSS]);
    const r = S.results.value!;
    expect(r.won).toBe(true);
    expect(r.result.bossKills.slice(-2)).toEqual([FINAL_BOSS, HIDDEN_BOSS]);
    expect(shown.slice(-4).map((x) => [x.id, x.at])).toEqual([
      ['st.460.cheotdak', 'run'],
      [OMEN_STORY, 'run'],
      ['st.470.eomi', 'run'],
      ['st.601.win1', 'end'],
    ]);
    expect(shown.at(-3)!.lines).toEqual(ko(OMEN_LINES[OMEN_STORY]!));
    expect(shown.at(-2)!.lines).toEqual(spec('st.470.eomi').lines);
    expect(meta.storySeen('st.470.eomi')).toBe(true);
    closeRun(null);

    // 두 번째로 어미를 앉힌 판: 이야기꾼의 두 줄은 늘 나오고, 들은 토막은 다시 나오지 않는다
    const s2 = open(meta, 't-story/eomi2');
    const shown2: Shown[] = [];
    drive(s2, shown2, toFinal(s2), () => void (s2.run.world.bossCrowsDone = 0));
    expect(S.results.value!.result.bossKills.slice(-2)).toEqual([FINAL_BOSS, HIDDEN_BOSS]);
    expect(shown2.map((x) => x.id)).toEqual([OMEN_STORY, 'st.602.win2']);
  });
});
