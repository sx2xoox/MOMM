/**
 * 도감 묶음 L4–L5 (story.md §4: l.37–l.60) · 토막 묶음 T2 (§2.3 · §2.6: st.301–st.305 · st.601–st.604) · T4 (§2.5: st.501–st.508).
 *
 * 이 묶음의 파일만 싣는다. 다른 묶음이 같은 폴더에 쓰는 중이어도 이 시험은 제 것만 본다.
 * 판을 세우려고 안내서의 시험 전용 예시(밤손님 · 경 · 닭 · 연장 · 우두머리)를 싣는다. 예시의 사건 · 도감 · 업적 · 토막은 빼서
 * 등록된 토막은 이 묶음의 17개, 조각은 이 묶음의 24개뿐이다.
 *
 * 무엇이 어느 길로 열리나
 *  - 조각: 굴이 판 결과를 들일 때(applyResult → settle). 도감 화면은 meta.loreUnlocked 로 묻는다.
 *  - act:N 토막: 판(Run)이 경에 들어설 때 스스로 찾는다. 게임은 판 세션이 S.story 로 띄운다.
 *  - dawn:N · win:N 토막: 판이 끝나면 판 세션이 굴의 dawns · wins 를 보고 storyDue 로 찾아 결과 화면 앞에 띄운다.
 *  판 세션(src/game/session.ts)을 브라우저 없이 열어 이 길을 그대로 지난다. 경은 개발 도구의 건너뛰기처럼
 *  경의 끝 길목을 쉼터로 바꿔 넘는다(싸우지 않는다). 오경의 끝을 넘으면 밤을 지킨 판이 된다.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { closeRun, configureSessions, openRun, session, type RunSession } from '@/game/session';
import * as S from '@/game/state';
import { createMeta, freshSave, SAVE_KEY } from '@/meta';
import type { Meta, RunInfo, SaveData, StorageLike } from '@/meta';
import { settle } from '@/meta/progress';
import { applyResult } from '@/meta/runs';
import { Lores, Stories } from '@/sim/registry';
import { storyDue } from '@/sim/run';
import type { LoreDef, RunMode, RunResult, StoryDef } from '@/sim/types';

const loreFiles = import.meta.glob<{ default: LoreDef }>(
  [
    '/src/content/lore/l-37-nalji.ts',
    '/src/content/lore/l-38-jesigan.ts',
    '/src/content/lore/l-39-eomisomun.ts',
    '/src/content/lore/l-40-jokjebi.ts',
    '/src/content/lore/l-41-yeou.ts',
    '/src/content/lore/l-42-bueongi.ts',
    '/src/content/lore/l-43-sak.ts',
    '/src/content/lore/l-44-dokkaebi.ts',
    '/src/content/lore/l-45-neoguri.ts',
    '/src/content/lore/l-46-dukkeobi.ts',
    '/src/content/lore/l-47-horangi.ts',
    '/src/content/lore/l-48-sodak.ts',
    '/src/content/lore/l-49-gipi.ts',
    '/src/content/lore/l-50-oneulbam.ts',
    '/src/content/lore/l-51-kkeuteomneun.ts',
    '/src/content/lore/l-52-nat.ts',
    '/src/content/lore/l-53-nalgaemit.ts',
    '/src/content/lore/l-54-ajik.ts',
    '/src/content/lore/l-55-sum.ts',
    '/src/content/lore/l-56-badak.ts',
    '/src/content/lore/l-57-gori.ts',
    '/src/content/lore/l-58-baengman.ts',
    '/src/content/lore/l-59-iyagikkun.ts',
    '/src/content/lore/l-60-cheonsigan.ts',
  ],
  { eager: true },
);

const storyFiles = import.meta.glob<{ default: StoryDef }>(
  [
    '/src/content/story/st-301-act1.ts',
    '/src/content/story/st-302-act2.ts',
    '/src/content/story/st-303-act3.ts',
    '/src/content/story/st-304-act4.ts',
    '/src/content/story/st-305-act5.ts',
    '/src/content/story/st-501-dawn1.ts',
    '/src/content/story/st-502-dawn2.ts',
    '/src/content/story/st-503-dawn3.ts',
    '/src/content/story/st-504-dawn5.ts',
    '/src/content/story/st-505-dawn10.ts',
    '/src/content/story/st-506-dawn25.ts',
    '/src/content/story/st-507-dawn50.ts',
    '/src/content/story/st-508-dawn100.ts',
    '/src/content/story/st-601-win1.ts',
    '/src/content/story/st-602-win2.ts',
    '/src/content/story/st-603-win3.ts',
    '/src/content/story/st-604-win10.ts',
  ],
  { eager: true },
);

// 판을 세울 밤손님 · 경 · 닭 · 연장 · 우두머리. 사건 · 도감 · 업적 · 토막은 싣지 않는다
import.meta.glob(['./_guide/**/*.ts', '!./_guide/events/**', '!./_guide/lore/**', '!./_guide/achievements/**', '!./_guide/story/**'], {
  eager: true,
});
const CHAR = 'guide-gosumdochi';

// ── 설계서의 글 (story.md §2.3 · §2.5 · §2.6 · §4) ──────────────────────────

interface LoreSpec {
  id: string;
  title: string;
  counter: string;
  gte: number;
  lines: string[];
}
interface StorySpec {
  id: string;
  when: string;
  lines: string[];
}

const lore = (id: string, title: string, counter: string, gte: number, lines: string[]): LoreSpec => ({ id, title, counter, gte, lines });
const story = (id: string, when: string, lines: string[]): StorySpec => ({ id, when, lines });

const LORE: LoreSpec[] = [
  lore('l.37.nalji', '닭이 날지 않는 까닭', 'max:act', 5, ['닭은 날 수 있다. 지붕까지는.', '그 위로는 볼일이 없다고 한다.', '볼일이 있는 닭이 어떻게 되는지는 오경에서 본다.']),
  lore('l.38.jesigan', '제시간', 'wins', 1, ['첫닭이 울지 않은 아침에도 해는 떴다. 제시간에.', '깨우지 않아도 일어날 때가 되면 일어난다는 뜻이다.', '누가 일어나는지는 아직 본 밤손님이 없다.']),
  lore('l.39.eomisomun', '어미라는 것', 'boss:cheotdak', 3, ['부상 뿌리 밑에 큰 것이 앉아 있다고 한다.', '닭들은 어미라고 부른다. 누구의 어미인지는 말이 갈린다.', '닭 전부의 어미라는 닭도 있고 해의 어미라는 닭도 있다.', '본 닭은 없다. 첫닭도 날개 끝만 보았다.']),
  lore('l.40.jokjebi', '족제비의 장부', 'char:jokjebi', 10, ['족제비는 닭장마다 알 수를 적어 둔다.', '장부는 정확하다.', '주인 것보다 정확하다.']),
  lore('l.41.yeou', '여우의 꼬리', 'char:yeou', 8, ['여우는 둔갑을 해도 꼬리가 남는다.', '치마로 가리면 된다고 여우는 말한다.', '가려진 적은 없다.']),
  lore('l.42.bueongi', '부엉이의 목', 'char:bueongi', 8, ['부엉이는 고개가 등 뒤까지 돌아간다.', '뒤에서 하는 말을 다 듣고 다 본다.', '그래서 굴에서 부엉이 흉은 아무도 안 본다.']),
  lore('l.43.sak', '삵의 코', 'char:sak', 8, ['삵은 장닭에게 쪼인 코를 아직도 만진다.', '흉터는 없다.', '없다고 말해 주면 싸움이 난다.']),
  lore('l.44.dokkaebi', '도깨비의 전적', 'char:dokkaebi', 8, ['도깨비는 씨름 전적을 바위에 새긴다.', '이긴 판만 새긴다.', '바위는 아직 깨끗하다.']),
  lore('l.45.neoguri', '너구리의 덫', 'char:neoguri', 8, ['너구리는 덫을 놓고 놓은 자리를 잊는다.', '그래서 제 덫에 제가 걸린다.', '덫은 잘 만든다는 뜻이기도 하다.']),
  lore('l.46.dukkeobi', '두꺼비의 목청', 'char:dukkeobi', 8, ['두꺼비는 비가 오기 전에 운다.', '닭은 날이 밝기 전에 운다.', '서로 제가 먼저 알았다고 우긴다.']),
  lore('l.47.horangi', '호랑이의 담배', 'char:horangi', 8, ['호랑이 담배 피우던 시절이 있었다.', '호랑이는 지금도 피운다.', '시절만 갔다.']),
  lore('l.48.sodak', '소 닭 보듯', 'kills', 50000, ['소는 닭을 보아도 본 것 같지 않게 본다.', '밤손님들은 그 눈을 배우고 싶어 한다.', '닭이 그렇게 보이지가 않아서 못 배운다.']),
  lore('l.49.gipi', '깊이', 'max:depthWon', 1, ['깊이 내려갈수록 닭이 사납다.', '내려가라고 시킨 이는 없다.', '내려간 밤손님은 까닭을 대지 않는다. 깃털은 더 가져온다.']),
  lore('l.50.oneulbam', '오늘 밤', 'daily', 3, ['오늘 밤은 누구에게나 같은 밤이다.', '같은 닭이 같은 자리에서 운다.', '내일은 내일의 같은 밤이 온다.']),
  lore('l.51.kkeuteomneun', '끝없는 밤', 'max:endless', 20, ['끝없는 밤이라고 부르지만 끝은 있다.', '밤손님이 쓰러지면 끝난다.', '밤 쪽에서 먼저 끝낸 적은 없다.']),
  lore('l.52.nat', '낮', 'boss:eomi', 1, ['어미는 하루에 한 번 일어난다.', '모이를 먹고, 알을 굴리고, 날개를 턴다.', '그동안 알이 드러난다. 그것을 낮이라고 한다.', '도로 앉으면 밤이다.']),
  lore('l.53.nalgaemit', '날개 밑', 'boss:eomi', 3, ['밤은 어미가 알을 품는 시간이다.', '밤에 사는 것들은 그 날개 밑에서 사는 셈이다.', '밤손님은 닭을 잡으러 다니면서 닭의 품에서 잔다.', '굴에서 이 얘기를 하면 다들 딴 데를 본다.']),
  lore('l.54.ajik', '아직', 'boss:eomi', 7, ['해가 언제 깨느냐고 어미에게 물은 닭이 있었다.', '어미는 곧이라고 했다.', '그 닭의 할미의 할미도 같은 대답을 들었다.', '어미는 그래도 품는다. 품는 쪽은 그런 것을 따지지 않는다.']),
  lore('l.55.sum', '숨', 'crowCuts', 1500, ['우는 닭은 숨을 들이쉴 때 눈을 감는다.', '그 틈이 밤손님의 몫이다.', '닭도 안다. 그래도 감는다. 그래야 소리가 난다.']),
  lore('l.56.badak', '바닥', 'max:depthWon', 20, ['깊이 스물을 다녀온 밤손님이 있다.', '그 밑은 없느냐고 굴에서 물었다.', '있는 것 같다고 했다. 닭도 거기는 안 내려간다고 했다.']),
  lore('l.57.gori', '고리', 'playSeconds', 360000, ['손님이 드니 닭이 운다. 닭이 우니 밤이 짧다.', '밤이 짧으니 손님이 서둘러 든다.', '누가 먼저 시작했는지는 가릴 수가 없다.', '닭과 알 얘기와 같다. 그래서 이 얘기에도 끝이 없다.']),
  lore('l.58.baengman', '백만 마리', 'kills', 1000000, ['백만 마리째다.', '닭 쪽에서는 세지 않는다고 한다.', '세는 쪽이 지는 싸움이라는 것을 닭은 안다.']),
  lore('l.59.iyagikkun', '이야기꾼', 'playSeconds', 1800000, ['이야기꾼은 장터 한구석에서 이 얘기를 판다.', '밤 하나에 엽전 한 닢이다.', '닭에게도 팔고 밤손님에게도 판다.', '양쪽 다 제 편 얘기인 줄 알고 듣는다.']),
  lore('l.60.cheonsigan', '천 시간', 'playSeconds', 3600000, ['천 시간을 들었다. 이야기꾼은 할 얘기를 다 했다.', '닭은 내일도 울고 밤손님은 내일도 간다.', '어미는 그 사이에 잠깐 잔다.', '그 잠깐을 밤이라고 한다.']),
];

const STORY: StorySpec[] = [
  story('st.301.act1', 'act:1', ['초경. 닭은 어디서나 줄을 선다. 맨 앞이 대장이다.', '그 줄이 동쪽 끝까지 이어진다는 말이 있다.']),
  story('st.302.act2', 'act:2', ['이경. 골목에 기름 냄새가 배어 있다.', '여기 닭들은 한 번 튀겨졌던 닭들이다.', '닭은 닭이 울면 일어난다. 튀겨진 뒤에도 그 버릇은 남았다.']),
  story('st.303.act3', 'act:3', ['삼경. 골목 밑의 굴에 깨지 못한 알이 모여 있다.', '자정의 울음은 여기까지 들렸다.', '알들은 깨지는 못하고 일어나기만 했다.']),
  story('st.304.act4', 'act:4', ['사경. 굴을 나오니 흰 숲이다.', '안개가 깃털 같다. 깃털일 수도 있다.', '이 숲의 닭들은 족보가 있다. 족보가 길수록 말이 길다.']),
  story('st.305.act5', 'act:5', ['오경. 숲 끝에 나무 한 그루가 서 있다. 뿌리가 붉다.', '해가 여기서 뜬다고들 한다.', '닭의 줄은 이 나무 밑에서 끝난다.', '줄 맨 앞에 앉은 닭을 첫닭이라고 부른다.']),
  story('st.501.dawn1', 'dawn:1', ['날이 밝았다. 밤손님은 굴로 돌아왔다.', '깃털 몇 닢은 챙겼다. 굴 살림에 보탠다.', '밤은 또 온다. 그것이 밤의 좋은 점이다.']),
  story('st.502.dawn2', 'dawn:2', ['또 밝았다.', '닭은 어제 울던 자리에서 오늘도 울었다.', '닭은 버릇을 안 바꾼다. 그 점은 써먹을 만하다.']),
  story('st.503.dawn3', 'dawn:3', ['세 번째 새벽이다.', '이쯤 되면 닭 쪽에서도 얼굴을 안다.', '인사는 하지 않는다.']),
  story('st.504.dawn5', 'dawn:5', ['다섯 번 밝았다.', '진 것치고는 굴에 깃털이 제법 쌓였다.', '밤눈도 조금 밝아졌다. 어둠은 볼수록 보인다.']),
  story('st.505.dawn10', 'dawn:10', ['열 번째 새벽이다.', '장터에서는 이 얘기를 또 그 얘기라고 부른다.', '이야기꾼은 개의치 않는다. 값은 똑같이 받는다.']),
  story('st.506.dawn25', 'dawn:25', ['스물다섯 번 밝았다.', '닭이 운 횟수와 밤손님이 나선 횟수가 같다.', '어느 쪽이 더 질긴지는 아직 안 가려졌다.']),
  story('st.507.dawn50', 'dawn:50', ['쉰 번째 새벽.', '해는 쉰 번 떴고 밤은 쉰 번 왔다.', '둘 다 지친 기색이 없다. 지친 쪽은 이야기꾼뿐이다.']),
  story('st.508.dawn100', 'dawn:100', ['백 번 밝았다.', '백 번 밝았다는 것은 백 번 어두워졌다는 말이다.', '닭이 이긴 날에도 밤은 왔다.', '이야기꾼은 이제 세는 일을 그만둔다.']),
  story('st.601.win1', 'win:1', ['밤을 지켰다. 새벽에 울 첫닭이 없다.', '그런데 동쪽이 붉어진다. 제시간에.', '닭이 울지 않아도 새벽은 온다.', '그러면 자정의 거짓 새벽은 누가 밝혔는가.', '나무뿌리 밑에서 무언가 돌아눕는 소리가 났다.']),
  story('st.602.win2', 'win:2', ['두 번째로 밤을 지켰다.', '굴에 오니 소문이 먼저 와 있다.', '둘째 가지의 닭이 첫닭 자리로 옮겨 앉았다고 한다.', '첫닭은 쓰러져도 첫닭 자리는 안 쓰러진다.']),
  story('st.603.win3', 'win:3', ['세 번째다. 새 첫닭도 자정에 운다.', '왜 우느냐고 물으니 앞의 닭이 그랬다고 한다.', '앞의 닭도 같은 대답을 했었다.', '맨 처음 닭에게 물어볼 길은 없다.']),
  story('st.604.win10', 'win:10', ['열 번을 지켰다.', '닭은 열한 번째 밤에도 운다. 밤손님도 열한 번째 밤에 나선다.', '서로 없으면 할 일이 없는 사이가 되었다.', '그런 사이를 뭐라고 부르는지는 이야기꾼도 모른다.']),
];

const LORE_IDS = LORE.map((l) => l.id);
const STORY_IDS = STORY.map((s) => s.id);
const storyOf = (when: string): string => STORY.find((s) => s.when === when)!.id;
const ko = (list: readonly { ko: string }[]): string[] => list.map((l) => l.ko);

/** 줄기 12 가운데 이 묶음에 든 넷과 맺음 셋 (story.md §4 의 읽는 순서) */
const STRAND = ['l.38.jesigan', 'l.39.eomisomun', 'l.52.nat', 'l.53.nalgaemit'];
const ENDINGS = ['l.54.ajik', 'l.57.gori', 'l.60.cheonsigan'];

// ── 판 결과 만들기 ──────────────────────────────────────────────────────────

interface Finish {
  won?: boolean;
  act?: number;
  kills?: number;
  bossKills?: string[];
  mode?: RunMode;
  depth?: number;
  /** 끝없는 밤에서 지나온 길목 수 */
  endless?: number;
  charId?: string;
  time?: number;
  /** 판이 싸움 중에 모은 카운터 (crowCuts …) */
  counters?: Record<string, number>;
}

/** Run.finish 가 내는 결과와 같은 꼴. 깃털 · 황금알은 0 */
function finished(f: Finish = {}): { result: RunResult; info: RunInfo } {
  const won = f.won ?? false;
  const mode = f.mode ?? 'story';
  const depth = f.depth ?? 0;
  const act = f.act ?? (won ? 5 : 1);
  const kills = f.kills ?? 0;
  const bossKills = f.bossKills ?? [];
  const charId = f.charId ?? CHAR;
  const time = f.time ?? 600;
  const c: Record<string, number> = { ...f.counters };
  c.runs = 1;
  c[won ? 'wins' : 'dawns'] = 1;
  c.kills = kills;
  c.playSeconds = time;
  c[`char:${charId}`] = 1;
  c['max:act'] = act;
  c['max:level'] = 8;
  if (bossKills.length > 0) {
    c.bossKills = bossKills.length;
    for (const id of bossKills) c[`boss:${id}`] = (c[`boss:${id}`] ?? 0) + 1;
  }
  if (mode === 'endless') c['max:endless'] = f.endless ?? 0;
  if (won) {
    c[`win:${charId}`] = 1;
    c['weapon:guide-dolpalmae'] = 1;
    c['max:depthWon'] = depth;
    if (mode === 'daily') c.daily = 1;
  }
  const result: RunResult = {
    won,
    act,
    depth,
    time,
    kills,
    bossKills,
    killedBy: won ? null : 'guide-bangadak',
    level: 8,
    feathers: 0,
    eggs: 0,
    accountXp: 0,
    counters: c,
    build: {
      charId,
      weapon: { defId: 'guide-dolpalmae', level: 3, awakened: false, cd: 0, charge: 0, shots: 0 },
      skills: [],
      cards: [],
      sets: [],
    },
  };
  const info: RunInfo = mode === 'daily' ? { mode, depth, seed: 'daily-2026-12-11' } : { mode, depth };
  return { result, info };
}

/** 그 조각의 카운터를 마지막 한 칸 채우는 판 */
function closing(l: LoreSpec): Finish {
  if (l.counter.startsWith('char:')) return { charId: l.counter.slice(5) };
  switch (l.counter) {
    case 'max:act':
      return { act: l.gte };
    case 'wins':
      return { won: true };
    case 'boss:cheotdak':
      return { won: true, bossKills: ['guide-kkokkodaegam', 'cheotdak'] };
    case 'boss:eomi':
      // 어미 길목은 첫닭 뒤에 이어 붙는다. 어미를 도로 앉히면 둘 다 잡은 판이 된다
      return { won: true, bossKills: ['cheotdak', 'eomi'] };
    case 'kills':
      return { kills: 1 };
    case 'max:depthWon':
      return { won: true, depth: l.gte };
    case 'daily':
      return { won: true, mode: 'daily' };
    case 'max:endless':
      return { mode: 'endless', act: 6, endless: l.gte };
    case 'crowCuts':
      return { counters: { crowCuts: 1 } };
    case 'playSeconds':
      return { time: 1 };
    default:
      throw new Error(`이 시험이 모르는 카운터: ${l.counter}`);
  }
}

/** 문턱 바로 아래까지 채운 저장. 이 묶음의 다른 조각은 이미 연 것으로 두어 열리는 것이 섞이지 않게 한다 */
function primed(l: LoreSpec): SaveData {
  const d = freshSave(0);
  for (const id of LORE_IDS) if (id !== l.id) d.codex.lore[id] = true;
  d.counters[l.counter] = l.gte - 1;
  return d;
}

// ── 굴 ──────────────────────────────────────────────────────────────────────

/** 이 저장을 담은 저장소로 굴을 연다 (게임이 여는 길: createMeta → load) */
function metaWith(counters: Record<string, number> = {}): Meta {
  const d = freshSave(0);
  Object.assign(d.counters, counters);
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

// ── 판 세션 ─────────────────────────────────────────────────────────────────

interface Shown {
  id: string;
  /** 그 토막이 뜬 때의 경 */
  act: number;
  at: 'run' | 'end';
  lines: string[];
}

function open(meta: Meta, seed: string): RunSession {
  configureSessions({ meta });
  const s = openRun({ charId: CHAR, weaponId: null, depth: 0, whims: [], mode: 'story', seed });
  expect(s).not.toBeNull();
  return s!;
}

/** 경의 끝 길목을 쉼터로 바꿔 그리로 간다 (개발 도구의 ?act= 건너뛰기와 같은 수) */
function skipAct(s: RunSession): void {
  const map = s.run.map;
  const last = map.nodes.find((n) => n.kind === 'boss' && n.next.length === 0) ?? map.nodes[map.nodes.length - 1]!;
  last.kind = 'rest';
  const parent = map.nodes.find((n) => n.next.includes(last.id));
  if (parent) map.at = parent.id;
  expect(session.pickNode(last.id)).toBe(true);
}

/**
 * 덧판이 하듯 토막을 읽고(ackStory) 쉼터를 떠나며 판을 몬다. 뜬 토막을 차례로 모은다.
 * 지도에서 stop 이 참이면 멈춘다. 아니면 다음 경으로 건너뛴다. 판이 끝나면 결과 앞의 토막까지 읽고 멈춘다.
 */
function drive(s: RunSession, shown: Shown[], stop: () => boolean = () => false): void {
  for (let guard = 0; guard < 400; guard++) {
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
      if (stop()) return;
      skipAct(s);
      continue;
    }
    if (!(session.leaveOffer() || session.restChoose('heal') || session.skipOffer())) throw new Error(`${phase} 에서 멈췄다`);
  }
  throw new Error('판이 끝나지 않았다');
}

/** 첫 지도에서 길목 하나(쉼터로 바꾼 것)를 지난다. 아무 길목도 끝내지 않고 접은 판은 새벽으로 세지 않는다 (RunResult.idle) */
function passOne(s: RunSession): void {
  const id = s.run.choices()[0]!.id;
  s.run.map.nodes.find((n) => n.id === id)!.kind = 'rest';
  expect(session.pickNode(id)).toBe(true);
  expect(session.leaveOffer() || session.restChoose('heal') || session.skipOffer()).toBe(true);
  expect(s.run.phase).toBe('map');
  expect(s.run.depth).toBe(1);
}

/** 판을 열어 첫 지도에서 길목 하나를 지나고 그만둔다: 날이 밝은 판 하나 */
function loseOne(meta: Meta, seed: string): { shown: Shown[]; storyId: string | null } {
  const s = open(meta, seed);
  const shown: Shown[] = [];
  drive(s, shown, () => true);
  passOne(s);
  drive(s, shown, () => true);
  session.giveUp();
  expect(s.run.phase).toBe('ended');
  const storyId = S.results.value!.storyId;
  drive(s, shown);
  closeRun(null);
  return { shown, storyId };
}

/** 판을 열어 오경 끝까지 건너뛴다: 밤을 지킨 판 하나 */
function winOne(meta: Meta, seed: string): { shown: Shown[]; storyId: string | null; lore: string[] } {
  const s = open(meta, seed);
  const shown: Shown[] = [];
  drive(s, shown);
  const r = S.results.value!;
  expect(r.won).toBe(true);
  expect(r.result.act).toBe(5);
  const out = { shown, storyId: r.storyId, lore: r.rewards.lore };
  closeRun(null);
  return out;
}

afterEach(() => {
  closeRun(null);
});

// ── 시험 ────────────────────────────────────────────────────────────────────

describe('도감 L4–L5 · 토막 T2 · T4: 등록', () => {
  it('조각 24개가 파일마다 하나씩, 설계서의 제목 · 줄 · 조건 그대로 등록된다', () => {
    expect(Object.keys(loreFiles)).toHaveLength(24);
    for (const [path, mod] of Object.entries(loreFiles)) {
      // 파일 이름은 id 의 점을 줄표로 바꾼 것이다
      expect(path.endsWith(`/${mod.default.id.replace(/\./g, '-')}.ts`), path).toBe(true);
    }
    expect(Object.values(loreFiles).map((m) => m.default.id).sort()).toEqual([...LORE_IDS].sort());
    // 이 파일이 실은 조각은 이 묶음의 것뿐이다
    expect(Lores.ids().sort()).toEqual([...LORE_IDS].sort());
    for (const l of LORE) {
      const def = Lores.get(l.id);
      expect(def).toBe(Object.values(loreFiles).find((m) => m.default.id === l.id)!.default);
      expect(def.title).toEqual({ ko: l.title });
      expect(ko(def.lines), l.id).toEqual(l.lines);
      expect(def.when).toEqual({ counter: l.counter, gte: l.gte });
    }
  });

  it('토막 17개가 파일마다 하나씩, 설계서의 때 · 줄 그대로 등록된다', () => {
    expect(Object.keys(storyFiles)).toHaveLength(17);
    for (const [path, mod] of Object.entries(storyFiles)) {
      expect(path.endsWith(`/${mod.default.id.replace(/\./g, '-')}.ts`), path).toBe(true);
    }
    expect(Object.values(storyFiles).map((m) => m.default.id).sort()).toEqual([...STORY_IDS].sort());
    expect(Stories.ids().sort()).toEqual([...STORY_IDS].sort());
    for (const s of STORY) {
      const def = Stories.get(s.id);
      expect(def).toBe(Object.values(storyFiles).find((m) => m.default.id === s.id)!.default);
      expect(def.when).toBe(s.when);
      expect(ko(def.lines), s.id).toEqual(s.lines);
    }
    // 때는 판과 판 세션이 찾는 꼴(act:N · dawn:N · win:N)이고, 한 때에 토막 하나다
    const whens = Stories.all().map((s) => s.when);
    expect(new Set(whens).size).toBe(17);
    for (const w of whens) expect(w).toMatch(/^(act|dawn|win):[1-9]\d*$/);
  });

  it('id 의 숫자가 도감에 놓이는 순서다: 파일 경로로 늘어놓으면 숫자 차례가 된다', () => {
    const num = (id: string): number => Number(id.split('.')[1]);
    const byPath = (files: Record<string, { default: { id: string } }>): string[] =>
      Object.keys(files)
        .sort()
        .map((p) => files[p]!.default.id);
    const lores = byPath(loreFiles);
    expect(lores.map(num)).toEqual(Array.from({ length: 24 }, (_, i) => 37 + i));
    const stories = byPath(storyFiles).map(num);
    expect(stories).toEqual([...stories].sort((a, b) => a - b));
  });

  it('화면 글: 제목 16자 · 줄 40자 · 다섯 줄 안, 마침표로 끝나고 쓰지 않는 꼴이 없다', () => {
    const len = (t: string): number => [...t].length;
    const texts: Array<[string, string]> = [];
    for (const l of LORE) {
      const def = Lores.get(l.id);
      expect(len(def.title.ko), `${l.id} title`).toBeLessThanOrEqual(16);
      expect(def.lines.length, l.id).toBeGreaterThanOrEqual(1);
      expect(def.lines.length, l.id).toBeLessThanOrEqual(5);
      texts.push([l.id, def.title.ko], ...def.lines.map((x): [string, string] => [l.id, x.ko]));
    }
    for (const s of STORY) {
      const def = Stories.get(s.id);
      expect(def.lines.length, s.id).toBeGreaterThanOrEqual(1);
      expect(def.lines.length, s.id).toBeLessThanOrEqual(5);
      texts.push(...def.lines.map((x): [string, string] => [s.id, x.ko]));
    }
    for (const [id, t] of texts) {
      expect(len(t), `${id} "${t}"`).toBeLessThanOrEqual(40);
      expect(t.trim(), `${id} "${t}"`).toBe(t);
      expect(/[—…!?]|\.\.\.|\p{Extended_Pictographic}/u.test(t), `${id} "${t}"`).toBe(false);
      expect(/스테이지|레벨|엘리트|게임 오버|당신|버프|스택|쿨타임|아이템|스킬|캐릭터|경험치|골드|코인|강력한|압도적|궁극|전설의|진정한/.test(t), `${id} "${t}"`).toBe(false);
    }
    // 줄은 마침표로 끝난다 (제목은 아니다)
    for (const l of LORE) for (const x of Lores.get(l.id).lines) expect(x.ko.endsWith('.'), `${l.id} "${x.ko}"`).toBe(true);
    for (const s of STORY) for (const x of Stories.get(s.id).lines) expect(x.ko.endsWith('.'), `${s.id} "${x.ko}"`).toBe(true);
  });

  it('줄기 넷과 맺음 셋이 설계서의 갈래대로 이 묶음에 있다', () => {
    for (const id of [...STRAND, ...ENDINGS]) expect(Lores.has(id), id).toBe(true);
    // 맺음은 어미를 일곱 번 앉히거나 오래 논 뒤에 열린다
    expect(ENDINGS.map((id) => Lores.get(id).when)).toEqual([
      { counter: 'boss:eomi', gte: 7 },
      { counter: 'playSeconds', gte: 360000 },
      { counter: 'playSeconds', gte: 3600000 },
    ]);
  });
});

describe('도감 L4–L5: 판 결과가 카운터를 채우면 조각이 열린다', () => {
  it.each(LORE.map((l) => [l.id, l] as const))('%s', (_id, l) => {
    const d = primed(l);
    // 문턱 바로 아래에서는 열리지 않는다
    expect(settle(d, 1).lore).toEqual([]);
    expect(d.codex.lore[l.id]).toBeUndefined();
    const { result, info } = finished(closing(l));
    const rewards = applyResult(d, result, info, 2);
    expect(d.counters[l.counter]).toBe(l.gte);
    expect(rewards.lore).toEqual([l.id]);
    expect(d.codex.lore[l.id]).toBe(true);
    // 한 번 연 조각은 다시 알리지 않는다
    expect(applyResult(d, finished(closing(l)).result, info, 3).lore).toEqual([]);
    expect(d.codex.lore[l.id]).toBe(true);
  });

  it('char:<id>: 그 밤손님으로 마친 판만 센다. 다른 밤손님의 판으로는 열리지 않는다', () => {
    const d = freshSave(0);
    for (let i = 0; i < 7; i++) expect(applyResult(d, finished({ charId: 'yeou' }).result, finished().info, i).lore).toEqual([]);
    for (let i = 0; i < 20; i++) expect(applyResult(d, finished({ charId: 'sak' }).result, finished().info, 10 + i).lore).not.toContain('l.41.yeou');
    expect(d.counters['char:yeou']).toBe(7);
    // 진 판이어도 마친 판이다
    expect(applyResult(d, finished({ charId: 'yeou' }).result, finished().info, 40).lore).toEqual(['l.41.yeou']);
    expect(d.codex.lore['l.43.sak']).toBe(true);
    // 족제비는 열 판이다
    for (let i = 0; i < 9; i++) applyResult(d, finished({ charId: 'jokjebi' }).result, finished().info, 50 + i);
    expect(d.codex.lore['l.40.jokjebi']).toBeUndefined();
    expect(applyResult(d, finished({ charId: 'jokjebi' }).result, finished().info, 60).lore).toEqual(['l.40.jokjebi']);
  });

  it('boss:eomi: 어미를 1 · 3 · 7번 도로 앉힐 때 낮 → 날개 밑 → 아직 이 차례로 열린다', () => {
    const d = freshSave(0);
    const EOMI = ['l.52.nat', 'l.53.nalgaemit', 'l.54.ajik'];
    const opened: string[][] = [];
    const run = finished({ won: true, bossKills: ['cheotdak', 'eomi'] });
    for (let i = 0; i < 8; i++) opened.push(applyResult(d, run.result, run.info, i).lore);
    expect(d.counters['boss:eomi']).toBe(8);
    expect(opened.map((ls) => ls.filter((id) => EOMI.includes(id)))).toEqual([['l.52.nat'], [], ['l.53.nalgaemit'], [], [], [], ['l.54.ajik'], []]);
    // 어미 길목은 첫닭 뒤에 이어 붙는다: 첫닭을 세 번째로 넘은 판에 「어미라는 것」
    expect(opened.findIndex((ls) => ls.includes('l.39.eomisomun'))).toBe(2);
  });

  it('max: 카운터는 가장 큰 값만 본다: 깊이 0 을 스무 번 이겨도 「깊이」 는 열리지 않는다', () => {
    const d = freshSave(0);
    for (let i = 0; i < 20; i++) expect(applyResult(d, finished({ won: true, depth: 0 }).result, finished({ depth: 0 }).info, i).lore).not.toContain('l.49.gipi');
    expect(d.counters['max:depthWon']).toBe(0);
    // 진 판의 깊이는 세지 않는다
    const lost = finished({ depth: 20 });
    expect(applyResult(d, lost.result, lost.info, 30).lore).toEqual([]);
    const won = finished({ won: true, depth: 20 });
    expect(applyResult(d, won.result, won.info, 31).lore.sort()).toEqual(['l.49.gipi', 'l.56.badak']);
  });

  it('daily: 오늘 밤은 이긴 판만 센다', () => {
    const d = freshSave(0);
    for (let i = 0; i < 5; i++) applyResult(d, finished({ mode: 'daily' }).result, finished({ mode: 'daily' }).info, i);
    expect(d.counters.daily).toBeUndefined();
    applyResult(d, finished({ won: true, mode: 'daily' }).result, finished({ won: true, mode: 'daily' }).info, 10);
    applyResult(d, finished({ won: true, mode: 'daily' }).result, finished({ won: true, mode: 'daily' }).info, 11);
    expect(d.codex.lore['l.50.oneulbam']).toBeUndefined();
    expect(applyResult(d, finished({ won: true, mode: 'daily' }).result, finished({ won: true, mode: 'daily' }).info, 12).lore).toEqual(['l.50.oneulbam']);
  });

  it('playSeconds: 굴이 모으는 놀이 시간으로도 열리고, 도감 화면이 묻는 meta.loreUnlocked 가 참이 된다', () => {
    const meta = metaWith({ playSeconds: 360000 - 2 });
    expect(meta.loreUnlocked('l.57.gori')).toBe(false);
    meta.addPlayTime(1);
    // 놀이 시간은 몇 초씩 모아서 넣는다
    expect(meta.save.value.codex.lore['l.57.gori']).toBeUndefined();
    meta.addPlayTime(5);
    expect(meta.save.value.counters.playSeconds).toBe(360004);
    expect(meta.save.value.codex.lore['l.57.gori']).toBe(true);
    expect(meta.loreUnlocked('l.57.gori')).toBe(true);
    expect(meta.loreUnlocked('l.59.iyagikkun')).toBe(false);
    expect(meta.loreUnlocked('l.60.cheonsigan')).toBe(false);
  });

  it('게임이 부르는 길(meta.applyRunResult)로 백만 마리째에 「소 닭 보듯」 · 「백만 마리」 가 함께 열린다', () => {
    const meta = metaWith({ kills: 49999 });
    expect(meta.loreUnlocked('l.48.sodak')).toBe(false);
    const { result, info } = finished({ kills: 1000000 });
    const rewards = meta.applyRunResult(result, info);
    expect(rewards.lore.sort()).toEqual(['l.48.sodak', 'l.58.baengman']);
    expect(meta.loreUnlocked('l.48.sodak')).toBe(true);
    expect(meta.loreUnlocked('l.58.baengman')).toBe(true);
  });
});

describe('토막 T2 · T4: 때에 맞는 토막을 찾는다 (storyDue)', () => {
  it.each(STORY.map((s) => [s.id, s] as const))('%s', (_id, s) => {
    expect(storyDue(s.when, () => false)).toBe(s.id);
    // 본 토막은 다시 나오지 않는다
    expect(storyDue(s.when, (id) => id === s.id)).toBeNull();
  });

  it('표에 없는 번에는 토막이 없다', () => {
    for (const when of ['act:6', 'dawn:4', 'dawn:6', 'dawn:11', 'dawn:101', 'win:4', 'win:9', 'win:11']) expect(storyDue(when, () => false), when).toBeNull();
  });
});

describe('토막 T2 · T4: 판 세션이 띄운다', () => {
  let meta: Meta;
  beforeEach(() => {
    meta = metaWith();
  });

  it('경에 처음 들어설 때마다 그 경의 토막, 오경 끝을 넘으면 「처음 지킨 밤」 이 결과 앞에 뜬다', () => {
    const { shown, storyId, lore } = winOne(meta, 'rec-lore-2/a');
    const mine = shown.filter((x) => STORY_IDS.includes(x.id));
    expect(mine.map((x) => [x.id, x.act, x.at])).toEqual([
      ['st.301.act1', 1, 'run'],
      ['st.302.act2', 2, 'run'],
      ['st.303.act3', 3, 'run'],
      ['st.304.act4', 4, 'run'],
      ['st.305.act5', 5, 'run'],
      ['st.601.win1', 5, 'end'],
    ]);
    // 덧판에 실린 줄이 설계서의 줄이다
    for (const x of mine) expect(x.lines, x.id).toEqual(STORY.find((s) => s.id === x.id)!.lines);
    expect(storyId).toBe('st.601.win1');
    // 읽은 토막은 굴에 남는다 (도감 「이야기」 탭이 meta.storySeen 으로 묻는다)
    for (const x of mine) expect(meta.storySeen(x.id), x.id).toBe(true);
    expect(meta.storySeen('st.602.win2')).toBe(false);
    // 같은 판 결과로 조각도 열린다: 오경에 들어섰고(max:act 5) 밤을 지켰다(wins 1)
    expect(lore.sort()).toEqual(['l.37.nalji', 'l.38.jesigan']);
    expect(meta.loreUnlocked('l.37.nalji')).toBe(true);
    expect(meta.loreUnlocked('l.38.jesigan')).toBe(true);
    expect(meta.loreUnlocked('l.39.eomisomun')).toBe(false);
  });

  it('본 경의 토막은 다시 뜨지 않고, 두 번째 · 세 번째로 지킨 밤에는 그 번의 토막이 뜬다', () => {
    winOne(meta, 'rec-lore-2/b1');
    const two = winOne(meta, 'rec-lore-2/b2');
    expect(two.shown.map((x) => x.id)).toEqual(['st.602.win2']);
    expect(two.storyId).toBe('st.602.win2');
    expect(two.shown[0]!.lines).toEqual(STORY.find((s) => s.id === 'st.602.win2')!.lines);
    const three = winOne(meta, 'rec-lore-2/b3');
    expect(three.shown.map((x) => [x.id, x.at])).toEqual([['st.603.win3', 'end']]);
    // 네 번째에는 토막이 없다. 결과 화면의 한 줄만 남는다
    const four = winOne(meta, 'rec-lore-2/b4');
    expect(four.storyId).toBeNull();
    expect(four.shown).toEqual([]);
    expect(meta.save.value.counters.wins).toBe(4);
  });

  it('열 번째로 지킨 밤에 「10번째 지킨 밤」', () => {
    const m = metaWith({ wins: 9 });
    const { shown, storyId } = winOne(m, 'rec-lore-2/c');
    expect(storyId).toBe('st.604.win10');
    expect(shown.filter((x) => x.at === 'end').map((x) => x.id)).toEqual(['st.604.win10']);
    expect(m.save.value.counters.wins).toBe(10);
    // 지킨 밤만 센다: 진 판은 win 토막을 부르지 않는다
    expect(loseOne(metaWith({ wins: 9 }), 'rec-lore-2/c2').storyId).not.toBe('st.604.win10');
  });

  it('날이 밝으면(진 판) 첫 · 2 · 3번째 새벽의 토막, 4번째에는 없다', () => {
    const one = loseOne(meta, 'rec-lore-2/d1');
    // 첫 판은 첫 경의 토막을 지나 지도에 선다
    expect(one.shown.filter((x) => x.at === 'run').map((x) => x.id)).toEqual(['st.301.act1']);
    expect(one.storyId).toBe('st.501.dawn1');
    expect(one.shown.filter((x) => x.at === 'end')).toEqual([
      { id: 'st.501.dawn1', act: 1, at: 'end', lines: STORY.find((s) => s.id === 'st.501.dawn1')!.lines },
    ]);
    expect(loseOne(meta, 'rec-lore-2/d2').storyId).toBe('st.502.dawn2');
    const three = loseOne(meta, 'rec-lore-2/d3');
    expect(three.storyId).toBe('st.503.dawn3');
    expect(three.shown.map((x) => x.id)).toEqual(['st.503.dawn3']);
    expect(loseOne(meta, 'rec-lore-2/d4').storyId).toBeNull();
    expect(meta.save.value.counters.dawns).toBe(4);
    for (const id of ['st.501.dawn1', 'st.502.dawn2', 'st.503.dawn3']) expect(meta.storySeen(id), id).toBe(true);
  });

  it.each([
    [5, 'st.504.dawn5'],
    [10, 'st.505.dawn10'],
    [25, 'st.506.dawn25'],
    [50, 'st.507.dawn50'],
    [100, 'st.508.dawn100'],
  ] as const)('%i번째 새벽에 %s', (n, id) => {
    const m = metaWith({ dawns: n - 1 });
    const { shown, storyId } = loseOne(m, `rec-lore-2/e${n}`);
    expect(storyId).toBe(id);
    expect(storyId).toBe(storyOf(`dawn:${n}`));
    const end = shown.find((x) => x.at === 'end')!;
    expect(end.id).toBe(id);
    expect(end.lines).toEqual(STORY.find((s) => s.id === id)!.lines);
    expect(m.save.value.counters.dawns).toBe(n);
    expect(m.storySeen(id)).toBe(true);
  });

  it('백 번째 뒤로는 이야기꾼이 세기를 그만둔다', () => {
    const m = metaWith({ dawns: 100 });
    expect(loseOne(m, 'rec-lore-2/f').storyId).toBeNull();
  });
});
