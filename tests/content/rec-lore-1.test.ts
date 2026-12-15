/**
 * 도감 묶음 L1–L3 (story.md §4): l.01–l.36.
 *
 * 이 묶음의 파일만 싣는다. 다른 묶음이 같은 폴더에 쓰는 중이어도 이 시험은 제 것만 본다.
 * 조각은 굴이 판 결과를 들일 때 열린다(applyResult → settle). 게임이 부르는 길(createMeta().applyRunResult)과
 * 도감 화면이 묻는 길(meta.loreUnlocked)로 본다. 사건으로 여는 조각은 판(Run)에서 사건을 골라 판 결과에 실어 본다.
 * 판을 세우려고 안내서의 시험 전용 예시(밤손님 · 경 · 닭 · 연장)를 싣는다. 예시의 사건 · 도감 · 업적은 빼서
 * 등록된 사건은 이 파일의 시험 사건 하나, 등록된 조각은 이 묶음의 36개뿐이다.
 */
import { describe, expect, it } from 'vitest';
import { createMeta, freshSave } from '@/meta';
import type { RunInfo, SaveData } from '@/meta';
import { accountLevelAt, accountXpAt } from '@/meta/account';
import { settle } from '@/meta/progress';
import { applyResult } from '@/meta/runs';
import { defineEvent, Events, Lores } from '@/sim/registry';
import { Run } from '@/sim/run';
import { openEventNode } from '@/sim/testkit';
import type { EventOutcome, LoreDef, RunConfig, RunResult } from '@/sim/types';

const files = import.meta.glob<{ default: LoreDef }>(
  [
    '/src/content/lore/l-01-ureum.ts',
    '/src/content/lore/l-02-bamsonnim.ts',
    '/src/content/lore/l-03-nun.ts',
    '/src/content/lore/l-04-gul.ts',
    '/src/content/lore/l-05-seoyeol.ts',
    '/src/content/lore/l-06-geojitsaebyeok.ts',
    '/src/content/lore/l-07-byeongari.ts',
    '/src/content/lore/l-08-saram.ts',
    '/src/content/lore/l-09-jangseung.ts',
    '/src/content/lore/l-10-pumneundak.ts',
    '/src/content/lore/l-11-minwon.ts',
    '/src/content/lore/l-12-juin.ts',
    '/src/content/lore/l-13-gyeong.ts',
    '/src/content/lore/l-14-golmok.ts',
    '/src/content/lore/l-15-tongdak.ts',
    '/src/content/lore/l-16-beoreut.ts',
    '/src/content/lore/l-17-bamnun.ts',
    '/src/content/lore/l-18-gitteol.ts',
    '/src/content/lore/l-19-byeot.ts',
    '/src/content/lore/l-20-geop.ts',
    '/src/content/lore/l-21-bottari.ts',
    '/src/content/lore/l-22-daejang.ts',
    '/src/content/lore/l-23-ureumjeokgi.ts',
    '/src/content/lore/l-24-gon.ts',
    '/src/content/lore/l-25-yeopjeon.ts',
    '/src/content/lore/l-26-ttatteuthanal.ts',
    '/src/content/lore/l-27-jultak.ts',
    '/src/content/lore/l-28-gulbyeongari.ts',
    '/src/content/lore/l-29-ogolgye.ts',
    '/src/content/lore/l-30-oribal.ts',
    '/src/content/lore/l-31-geumgwe.ts',
    '/src/content/lore/l-32-jokbo.ts',
    '/src/content/lore/l-33-dal.ts',
    '/src/content/lore/l-34-megigo.ts',
    '/src/content/lore/l-35-dwicheogim.ts',
    '/src/content/lore/l-36-haekkeopdegi.ts',
  ],
  { eager: true },
);

// 판을 세울 밤손님 · 경 · 닭 · 연장. 사건 · 도감 · 업적 · 토막은 싣지 않는다
import.meta.glob(['./_guide/**/*.ts', '!./_guide/events/**', '!./_guide/lore/**', '!./_guide/achievements/**', '!./_guide/story/**'], {
  eager: true,
});

// ── 설계서의 표 (story.md §4) ───────────────────────────────────────────────

interface Spec {
  id: string;
  title: string;
  counter: string;
  gte: number;
  lines: string[];
}

const row = (id: string, title: string, counter: string, gte: number, lines: string[]): Spec => ({ id, title, counter, gte, lines });

const SPECS: Spec[] = [
  row('l.01.ureum', '닭이 우는 까닭', 'runs', 1, ['닭이 울어서 새벽이 오는가.', '새벽이 와서 닭이 우는가.', '물어본 이는 많고 대답한 닭은 없다.']),
  row('l.02.bamsonnim', '밤손님이라는 말', 'runs', 2, ['밤에 오는 손님이라 밤손님이다.', '그렇게 불러 준 쪽은 닭장 주인이다.', '비꼬는 말이었는데 다들 마음에 들어 했다.']),
  row('l.03.nun', '닭의 눈', 'kills', 50, ['닭은 눈이 옆에 달렸다.', '앞을 보려면 고개를 돌려야 한다.', '그래서 늘 한쪽 눈으로 노려본다. 기분은 두 배로 나쁘다.']),
  row('l.04.gul', '굴', 'runs', 4, ['굴은 좁다. 그래서 따뜻하다.', '깃털이 쌓이면 조금 넓어진다.', '넓어져도 다들 한쪽 구석에 모여 잔다.']),
  row('l.05.seoyeol', '서열', 'usurps', 10, ['닭은 줄을 선다. 누가 가르친 것도 아니다.', '맨 앞이 쓰러지면 둘째가 맨 앞이 된다.', '둘째는 슬퍼하지 않는다. 볏부터 세운다.']),
  row('l.06.geojitsaebyeok', '거짓 새벽', 'crowCuts', 5, ['닭이 다 울면 누런 빛이 퍼진다.', '해는 아니다. 해는 아직 멀다.', '그런데 밤손님은 해에 덴 것처럼 덴다.']),
  row('l.07.byeongari', '병아리 셈', 'kill:byeongari', 200, ['병아리는 세기 전에 흩어진다.', '그래서 병아리를 다 세어 본 밤손님이 없다.', '이야기꾼도 많다까지만 센다.']),
  row('l.08.saram', '사람', 'events', 3, ['사람은 밤에 잔다.', '그래서 이 이야기에는 사람이 별로 안 나온다.', '밤에 깨어 있는 사람은 취했거나 팔 것이 있다.']),
  row('l.09.jangseung', '장승의 물음', 'lore:l.09.jangseung', 1, ['장승은 시험하려고 묻지 않는다. 몰라서 묻는다.', '길가에 서 있으면 오가는 것을 다 본다.', '닭이 알을 낳는 것도, 알에서 닭이 나오는 것도 보았다.', '맨 처음 것은 못 보았다. 그때는 아직 나무였다.']),
  row('l.10.pumneundak', '품는 닭', 'lore:l.10.pumneundak', 1, ['알을 품는 닭은 싸우지 않는다. 일어나면 알이 식는다.', '하루에 한 번만 일어난다.', '먹고, 알을 굴리고, 도로 앉는다.', '그 잠깐 동안은 둥지가 훤하다.']),
  row('l.11.minwon', '민원', 'lore:l.11.minwon', 1, ['마을 닭들이 이름을 줄줄이 적어 올린 글이다.', '밤이 길어 손님이 든다. 새벽을 당겨 주십사.', '글은 서열을 따라 위로, 동쪽으로 올라갔다.', '답이 내려왔다. 자정부터 울라.']),
  row('l.12.juin', '닭장 주인', 'runs', 10, ['닭장 주인은 아침마다 알을 센다.', '모자라면 족제비 탓을 하고 남으면 제 덕으로 안다.', '남은 적은 없다.']),
  row('l.13.gyeong', '다섯 경', 'max:act', 2, ['밤은 다섯으로 나눈다. 초경부터 오경까지다.', '오경 끝에 북을 서른세 번 친다.', '그 북이 울리면 밤손님은 할 일이 없다.']),
  row('l.14.golmok', '통닭 골목', 'kill:tongdak', 30, ['골목은 밤에만 장사를 한다. 손님도 밤에만 온다.', '닭 쪽에서 보면 그 손님들도 밤손님이다.', '닭이 밤을 싫어하는 데에는 까닭이 여럿이다.']),
  row('l.15.tongdak', '통닭의 걸음', 'kill:tongdak', 100, ['닭은 걸을 때 머리를 먼저 보낸다. 몸은 뒤따라온다.', '머리 없는 통닭이 어떻게 걷는지는 통닭도 모른다.', '모르는 채로 잘 걷는다.']),
  row('l.16.beoreut', '일어나는 버릇', 'kill:dakbal', 150, ['닭은 첫닭이 울면 일어난다. 평생 그랬다.', '튀겨진 닭도, 뼈만 남은 닭도 그 버릇은 남았다.', '자정에 우는 바람에 일어날 일 없던 것들까지 일어났다.', '닭들도 이건 생각 못 했다고 한다.']),
  row('l.17.bamnun', '밤눈', 'max:account', 5, ['어둠은 오래 볼수록 보인다.', '밤눈이 밝아지는 데 재주는 필요 없다.', '밤이 여러 번 필요하다.']),
  row('l.18.gitteol', '깃털 셈', 'earned:feathers', 500, ['굴에서는 깃털로 셈을 한다.', '닭에게서 난 것으로 닭 잡을 살림을 불린다.', '닭이 들으면 기가 찰 일이다.']),
  row('l.19.byeot', '볏', 'crowCuts', 50, ['볏이 클수록 목청이 크다.', '목청이 클수록 먼저 맞는다.', '닭들은 아직 이 셈을 못 했다.']),
  row('l.20.geop', '겁', 'lore:l.20.geop', 1, ['닭은 겁이 나서 운다고 점쟁이가 말했다.', '밤이 무섭고, 밤에 드는 것이 무섭다.', '울면 날이 밝고, 날이 밝으면 손님이 간다.', '그러니 닭을 울린 것은 손님이다. 이 말에는 복채를 안 받았다.']),
  row('l.21.bottari', '보따리', 'chests', 15, ['길에 떨어진 보따리에는 임자가 있었다.', '풀어 보면 누구 것이었는지 안다.', '대개 지난밤의 밤손님 것이다.']),
  row('l.22.daejang', '대장 노릇', 'max:usurpChain', 4, ['대장을 네 번 갈아 치운 무리가 있었다.', '다섯째는 대장 노릇을 사양했다.', '사양은 받아들여지지 않았다.']),
  row('l.23.ureumjeokgi', '닭 울음 적는 법', 'crowCuts', 300, ['닭 울음은 꼬끼오라고 적는다.', '닭은 그렇게 울지 않았다고 한다.', '어떻게 울었느냐고 물으면 다시 운다. 그래서 안 묻는다.']),
  row('l.24.gon', '곧', 'max:act', 3, ['알무덤의 알에는 저마다 곧이라고 적혀 있다.', '품던 닭이 자리를 뜨며 적어 둔 것이다.', '곧 돌아온다는 뜻인지 곧 깬다는 뜻인지는 적지 않았다.', '어느 쪽도 아직이다.']),
  row('l.25.yeopjeon', '엽전', 'coins', 3000, ['엽전은 판이 끝나면 사라진다.', '굴까지 들고 온 밤손님이 없다.', '어디서 새는지는 짐작만 한다. 다들 까치를 의심한다.']),
  row('l.26.ttatteuthanal', '따뜻한 알', 'lore:l.26.ttatteuthanal', 1, ['식은 알 틈에 따뜻한 알을 도로 둔 밤손님이 있다.', '왜 그랬느냐고 굴에서 물었다.', '손이 따뜻해서 그랬다고 했다.', '대답이 안 된다는 것은 본인도 안다.']),
  row('l.27.jultak', '줄탁', 'lore:l.27.jultak', 1, ['병아리가 안에서 쪼고 어미가 밖에서 쪼아야 알이 깬다.', '한쪽만 쪼아서는 안 깬다.', '그날은 밤손님이 밖에서 쪼았다.', '병아리는 누가 쪼았는지 가리지 않았다.']),
  row('l.28.gulbyeongari', '굴의 병아리', 'lore:l.27.jultak', 3, ['굴에 병아리가 셋 산다.', '누가 데려왔는지는 서로 묻지 않는다.', '닭장에 다녀온 밤손님 뒤를 줄지어 따라 걷는다.', '크면 어쩔 것이냐는 말은 아직 아무도 안 꺼냈다.']),
  row('l.29.ogolgye', '오골계의 값', 'kill:ogolgye', 40, ['오골계는 약에 쓴다고 값이 세 곱이다.', '본인도 그것을 안다.', '그래서 칼을 찼다.']),
  row('l.30.oribal', '오리발', 'events', 60, ['닭장을 털고 오리발을 내미는 수법이 있었다.', '요즘은 안 통한다.', '거위들이 오리발 값을 올렸다.']),
  row('l.31.geumgwe', '금궤 속', 'lore:l.31.geumgwe', 1, ['계림의 금궤를 두드리면 안에서도 두드린다.', '아직이라고 한다.', '흰 닭이 운 지가 언제인데 아직이냐고 물으면 말이 없다.', '안 나오는 데에도 까닭이 있다. 밖이 시끄럽다.']),
  row('l.32.jokbo', '첫닭 자리', 'lore:l.32.jokbo', 1, ['첫닭은 자리 이름이다.', '나무에 가장 가까운 가지에 앉은 닭을 그렇게 부른다.', '그 닭이 쓰러지면 다음 가지의 닭이 옮겨 앉는다.', '족보에서 그 줄만 종이가 닳아 있다.']),
  row('l.33.dal', '달의 대답', 'lore:l.33.dal', 1, ['닭을 조용히 시켜 달라고 달에게 빈 밤손님이 있었다.', '달은 못 한다고 했다. 닭은 해 쪽 식구다.', '달도 해가 나오면 자리를 비켜야 하는 처지다.']),
  row('l.34.megigo', '메기고 받기', 'lore:l.34.megigo', 1, ['울음은 동쪽 끝에서 시작한다.', '첫닭이 메기면 옆 닭이 받고 그 옆 닭이 또 받는다.', '그렇게 마을 마당까지 온다.', '마당의 닭은 제가 새벽을 불렀다고 믿는다.']),
  row('l.35.dwicheogim', '뒤척임', 'lore:l.35.dwicheogim', 1, ['닭은 빛을 낼 줄 모른다.', '닭이 울면 뿌리 밑의 무언가가 잠결에 뒤척인다.', '그때 날개 밑에서 빛이 샌다. 그것이 거짓 새벽이다.', '많이 울면 아주 깬다. 그러면 날이 밝는다.']),
  row('l.36.haekkeopdegi', '해 껍데기', 'lore:l.36.haekkeopdegi', 1, ['부상 뿌리에는 가끔 빛나는 부스러기가 떨어져 있다.', '뜨겁고 얇다. 알껍데기와 결이 같다.', '해에서 떨어졌다고들 한다.', '그 얘기를 꺼내면 닭들이 조용해진다.']),
];

const IDS = SPECS.map((s) => s.id);
const spec = (id: string): Spec => SPECS.find((s) => s.id === id)!;
/** 줄기 12 가운데 이 묶음에 든 여덟 (story.md §4 의 읽는 순서) */
const STRAND = ['l.10.pumneundak', 'l.11.minwon', 'l.20.geop', 'l.24.gon', 'l.32.jokbo', 'l.34.megigo', 'l.35.dwicheogim', 'l.36.haekkeopdegi'];

/**
 * 사건으로 여는 조각과 그 말의 결과. outcome 은 story.md §3 의 그 말에 적힌 것 그대로다.
 * 사건 정의는 물결 2(EV1–EV3)가 쓴다. 여기서는 같은 결과를 가진 시험 사건 하나에 말로 늘어놓는다.
 */
const EVENT_LORE: ReadonlyArray<{ lore: string; event: string; label: string; outcome: EventOutcome[] }> = [
  { lore: 'l.09.jangseung', event: 'jangseung', label: '모른다고 한다', outcome: [{ type: 'heal', pct: 0.15 }, { type: 'lore', id: 'l.09.jangseung' }] },
  { lore: 'l.10.pumneundak', event: 'pumneundak', label: '곁에 앉았다 간다', outcome: [{ type: 'heal', pct: 0.2 }, { type: 'lore', id: 'l.10.pumneundak' }] },
  { lore: 'l.11.minwon', event: 'hwakseonggi', label: '원고를 읽는다', outcome: [{ type: 'lore', id: 'l.11.minwon' }, { type: 'feathers', add: 4 }] },
  { lore: 'l.20.geop', event: 'jeomjaengi', label: '닭이 왜 우는지 묻는다', outcome: [{ type: 'lore', id: 'l.20.geop' }, { type: 'feathers', add: 4 }] },
  { lore: 'l.26.ttatteuthanal', event: 'ttatteuthanal', label: '식은 알 틈에 도로 둔다', outcome: [{ type: 'lore', id: 'l.26.ttatteuthanal' }, { type: 'feathers', add: 6 }] },
  { lore: 'l.27.jultak', event: 'jultak', label: '밖에서 쪼아 준다', outcome: [{ type: 'feathers', add: 10 }, { type: 'lore', id: 'l.27.jultak' }] },
  { lore: 'l.31.geumgwe', event: 'geumgwe', label: '두드려 본다', outcome: [{ type: 'lore', id: 'l.31.geumgwe' }, { type: 'heal', pct: 0.15 }] },
  { lore: 'l.32.jokbo', event: 'jokbo', label: '족보를 읽어 본다', outcome: [{ type: 'lore', id: 'l.32.jokbo' }, { type: 'feathers', add: 4 }] },
  { lore: 'l.33.dal', event: 'sowon', label: '닭을 조용히 시켜 달라', outcome: [{ type: 'lore', id: 'l.33.dal' }, { type: 'feathers', add: 5 }] },
  { lore: 'l.34.megigo', event: 'uljul', label: '줄을 따라 세어 본다', outcome: [{ type: 'lore', id: 'l.34.megigo' }, { type: 'feathers', add: 5 }] },
  {
    lore: 'l.35.dwicheogim',
    event: 'ppuriteum',
    label: '들여다본다',
    outcome: [{ type: 'hurt', pct: 0.1 }, { type: 'lore', id: 'l.35.dwicheogim' }, { type: 'feathers', add: 6 }],
  },
  { lore: 'l.36.haekkeopdegi', event: 'haejogak', label: '제자리를 찾아 본다', outcome: [{ type: 'lore', id: 'l.36.haekkeopdegi' }, { type: 'feathers', add: 6 }] },
];

const EVENT_ID = 'rec-lore-1-gil';
defineEvent({
  id: EVENT_ID,
  title: { ko: '길에서 들은 말' },
  body: [{ ko: '도감 조각을 여는 말을 모아 둔 시험 사건이다.' }],
  icon: { motif: 'mountain' },
  choices: [
    ...EVENT_LORE.map((e) => ({ label: { ko: e.label }, outcome: e.outcome })),
    // 조각을 주지 않는 말: 사건을 겪기만 해서는 열리지 않는다
    { label: { ko: '그냥 지나간다' }, outcome: [] },
  ],
});
const PASS_BY = EVENT_LORE.length;

// ── 판 결과 만들기 ──────────────────────────────────────────────────────────

interface Finish {
  won?: boolean;
  act?: number;
  kills?: number;
  feathers?: number;
  accountXp?: number;
  /** 판이 싸움 중에 모은 카운터 (usurps · crowCuts · events · kill:<id> …) */
  counters?: Record<string, number>;
}

const STORY: RunInfo = { mode: 'story', depth: 0 };

/** Run.finish 가 내는 결과와 같은 꼴. 판이 알려 준 카운터를 counters 에 싣는다 */
function finished(f: Finish = {}): RunResult {
  const won = f.won ?? false;
  const act = f.act ?? 1;
  const kills = f.kills ?? 0;
  const c: Record<string, number> = { ...f.counters };
  c.runs = 1;
  c[won ? 'wins' : 'dawns'] = 1;
  c.kills = kills;
  c.playSeconds = 600;
  c['char:guide-gosumdochi'] = 1;
  c['max:act'] = act;
  c['max:level'] = 8;
  return {
    won,
    act,
    depth: 0,
    time: 600,
    kills,
    bossKills: [],
    killedBy: won ? null : 'guide-bangadak',
    level: 8,
    feathers: f.feathers ?? 0,
    eggs: 0,
    accountXp: f.accountXp ?? 0,
    counters: c,
    build: {
      charId: 'guide-gosumdochi',
      weapon: { defId: 'guide-dolpalmae', level: 3, awakened: false, cd: 0, charge: 0, shots: 0 },
      skills: [],
      cards: [],
      sets: [],
    },
  };
}

/** 그 조각의 카운터를 마지막 한 칸 채우는 판. 앞서 둔 값은 primed 가 넣는다 */
function closing(s: Spec): RunResult {
  switch (s.counter) {
    case 'runs':
      return finished();
    case 'kills':
      return finished({ kills: 1 });
    case 'max:act':
      return finished({ act: s.gte });
    case 'max:usurpChain':
      return finished({ counters: { 'max:usurpChain': s.gte } });
    case 'max:account':
      return finished({ accountXp: 1 });
    case 'earned:feathers':
      return finished({ feathers: 1 });
    case 'usurps':
    case 'crowCuts':
    case 'events':
    case 'chests':
    case 'coins':
      return finished({ counters: { [s.counter]: 1 } });
    default:
      if (/^(kill|lore):/.test(s.counter)) return finished({ counters: { [s.counter]: 1 } });
      throw new Error(`이 시험이 모르는 카운터: ${s.counter}`);
  }
}

/** 문턱 바로 아래까지 채운 저장. 이 묶음의 다른 조각은 이미 열린 것으로 두어 섞이지 않게 한다 */
function primed(s: Spec): SaveData {
  const d = freshSave(0);
  for (const id of IDS) if (id !== s.id) d.codex.lore[id] = true;
  d.counters[s.counter] = s.gte - 1;
  if (s.counter === 'max:account') {
    // 밤눈은 굴이 제 단계에서 카운터로 옮겨 적는다. 다음 단계 한 칸 앞에 세운다
    d.account.xp = accountXpAt(s.gte) - 1;
    d.account.level = accountLevelAt(d.account.xp);
    expect(d.account.level).toBe(s.gte - 1);
  }
  return d;
}

const testMeta = () => {
  const m = createMeta({ storage: null, page: null, host: () => null, now: () => 1_000 });
  m.load();
  return m;
};

const opened = (m: ReturnType<typeof testMeta>): string[] => IDS.filter((id) => m.loreUnlocked(id));

// ── 시험 ────────────────────────────────────────────────────────────────────

describe('도감 L1–L3: 등록', () => {
  it('36개가 파일마다 하나씩, 설계서의 값 그대로 등록된다', () => {
    expect(Object.keys(files)).toHaveLength(36);
    const exported = Object.entries(files).map(([path, mod]) => {
      // 파일 이름은 id 의 점을 줄표로 바꾼 것이다
      expect(path).toBe(`/src/content/lore/${mod.default.id.replace(/\./g, '-')}.ts`);
      return mod.default.id;
    });
    expect(exported.sort()).toEqual([...IDS].sort());
    expect(Lores.all().map((d) => d.id).sort()).toEqual([...IDS].sort());
    for (const s of SPECS) {
      const def = Lores.get(s.id);
      expect(def).toBe(Object.values(files).find((m) => m.default.id === s.id)!.default);
      expect(def.title).toEqual({ ko: s.title });
      expect(def.lines).toEqual(s.lines.map((ko) => ({ ko })));
      expect(def.when).toEqual({ counter: s.counter, gte: s.gte });
    }
  });

  it('도감은 등록 순서로 늘어놓는다: 파일 경로를 정렬하면 번호 순서가 된다', () => {
    // src/content/index.ts 는 경로를 정렬해 싣는다. id 의 두 자리 번호가 그 순서를 정한다
    const ids = Object.keys(files)
      .sort()
      .map((path) => files[path]!.default.id);
    expect(ids).toEqual(IDS);
    expect(ids.map((id) => Number(id.slice(2, 4)))).toEqual(Array.from({ length: 36 }, (_, i) => i + 1));
  });

  it('사건으로 여는 조각은 제 카운터 lore:<id> 를 본다. 「굴의 병아리」만 「줄탁」의 것을 세 번 본다', () => {
    const byLore = SPECS.filter((s) => s.counter.startsWith('lore:'));
    expect(byLore).toHaveLength(13);
    for (const s of byLore) {
      if (s.id === 'l.28.gulbyeongari') expect(Lores.get(s.id).when).toEqual({ counter: 'lore:l.27.jultak', gte: 3 });
      else expect(Lores.get(s.id).when).toEqual({ counter: `lore:${s.id}`, gte: 1 });
    }
    expect(EVENT_LORE.map((e) => e.lore).sort()).toEqual(byLore.map((s) => s.id).filter((id) => id !== 'l.28.gulbyeongari').sort());
  });

  it('화면 글: 제목 16자 · 줄 40자 · 5줄 안, 줄마다 마침표로 끝나고 쓰지 않는 꼴이 없다', () => {
    const len = (t: string): number => [...t].length;
    for (const id of IDS) {
      const def = Lores.get(id);
      const title = def.title.ko;
      expect(len(title), `${id} title "${title}"`).toBeLessThanOrEqual(16);
      expect(title.trim()).toBe(title);
      expect(title.endsWith('.'), `${id} title "${title}"`).toBe(false);
      expect(def.lines.length, id).toBeGreaterThanOrEqual(3);
      expect(def.lines.length, id).toBeLessThanOrEqual(5);
      for (const { ko } of def.lines) {
        expect(len(ko), `${id} "${ko}"`).toBeLessThanOrEqual(40);
        expect(ko.trim()).toBe(ko);
        expect(ko.endsWith('.'), `${id} "${ko}"`).toBe(true);
      }
      for (const t of [title, ...def.lines.map((l) => l.ko)]) {
        expect(/[—…!]|\.\.\.|\p{Extended_Pictographic}/u.test(t), `${id} "${t}"`).toBe(false);
        expect(/스테이지|레벨|엘리트|게임 오버|당신|캐릭터|아이템|스킬|골드|코인|HP/.test(t), `${id} "${t}"`).toBe(false);
      }
    }
  });

  it('줄기 여덟이 이 묶음에 있다', () => {
    for (const id of STRAND) expect(Lores.has(id), id).toBe(true);
  });
});

describe('도감 L1–L3: 판 결과가 카운터를 채우면 열린다', () => {
  it.each(SPECS.map((s) => [s.id, s] as const))('%s', (_id, s) => {
    const d = primed(s);
    // 문턱 바로 아래에서는 열리지 않는다
    expect(settle(d, 1).lore).toEqual([]);
    expect(d.codex.lore[s.id]).toBeUndefined();
    const rewards = applyResult(d, closing(s), STORY, 2);
    expect(d.counters[s.counter]).toBe(s.gte);
    expect(rewards.lore).toEqual([s.id]);
    expect(d.codex.lore[s.id]).toBe(true);
    // 한 번 열린 것은 다시 알리지 않는다
    expect(applyResult(d, closing(s), STORY, 3).lore).toEqual([]);
  });
});

describe('도감 L1–L3: 게임이 부르는 굴(createMeta)에서 카운터마다', () => {
  it('runs: 판을 1 · 2 · 4 · 10번 마치면 하나씩, 진 판도 센다', () => {
    const m = testMeta();
    const at: Record<number, string[]> = { 1: ['l.01.ureum'], 2: ['l.02.bamsonnim'], 4: ['l.04.gul'], 10: ['l.12.juin'] };
    for (let n = 1; n <= 10; n++) {
      const rewards = m.applyRunResult(finished({ won: n === 7 }), STORY);
      expect(rewards.lore, `${n}번째 판`).toEqual(at[n] ?? []);
    }
    expect(opened(m)).toEqual(['l.01.ureum', 'l.02.bamsonnim', 'l.04.gul', 'l.12.juin']);
    expect(m.save.value.codex.lore['l.12.juin']).toBe(true);
  });

  it('kills: 모두 50마리째에 「닭의 눈」', () => {
    const m = testMeta();
    m.applyRunResult(finished({ kills: 49 }), STORY);
    expect(m.loreUnlocked('l.03.nun')).toBe(false);
    expect(m.applyRunResult(finished({ kills: 1 }), STORY).lore).toContain('l.03.nun');
    expect(m.loreUnlocked('l.03.nun')).toBe(true);
  });

  it('kill:<닭 id>: 그 닭만 센다. 통닭 30 · 100, 병아리 200, 닭발 150, 오골계 40', () => {
    const m = testMeta();
    // 판 수로 여는 조각도 함께 열리니 kill: 로 여는 것만 본다
    const kills = (r: Finish): string[] => m.applyRunResult(finished(r), STORY).lore.filter((id) => spec(id).counter.startsWith('kill:')).sort();
    // 다른 닭을 많이 잡아도 열리지 않는다
    expect(kills({ kills: 900, counters: { 'kill:jangdak': 900 } })).toEqual([]);
    expect(kills({ counters: { 'kill:tongdak': 29, 'kill:byeongari': 199, 'kill:dakbal': 149, 'kill:ogolgye': 39 } })).toEqual([]);
    expect(kills({ counters: { 'kill:tongdak': 1 } })).toEqual(['l.14.golmok']);
    expect(kills({ counters: { 'kill:byeongari': 1, 'kill:dakbal': 1, 'kill:ogolgye': 1 } })).toEqual(['l.07.byeongari', 'l.16.beoreut', 'l.29.ogolgye']);
    expect(kills({ counters: { 'kill:tongdak': 69 } })).toEqual([]);
    expect(kills({ counters: { 'kill:tongdak': 1 } })).toEqual(['l.15.tongdak']);
    expect(m.save.value.counters['kill:tongdak']).toBe(100);
  });

  it('usurps · max:usurpChain: 서열을 10번 갈면 「서열」, 한 무리를 네 번 잇달아 갈아야 「대장 노릇」', () => {
    const m = testMeta();
    for (let i = 0; i < 3; i++) m.applyRunResult(finished({ counters: { usurps: 3, 'max:usurpChain': 3 } }), STORY);
    expect(m.save.value.counters.usurps).toBe(9);
    // 잇단 횟수는 판마다 가장 긴 것만 남는다. 3을 여러 번 해도 4가 되지 않는다
    expect(m.save.value.counters['max:usurpChain']).toBe(3);
    expect(m.loreUnlocked('l.05.seoyeol')).toBe(false);
    expect(m.loreUnlocked('l.22.daejang')).toBe(false);
    expect(m.applyRunResult(finished({ counters: { usurps: 1, 'max:usurpChain': 1 } }), STORY).lore).toContain('l.05.seoyeol');
    expect(m.loreUnlocked('l.22.daejang')).toBe(false);
    expect(m.applyRunResult(finished({ counters: { usurps: 4, 'max:usurpChain': 4 } }), STORY).lore).toContain('l.22.daejang');
  });

  it('crowCuts: 울음을 5 · 50 · 300번 끊으면 하나씩, 한 판에 문턱 둘을 넘으면 함께', () => {
    const m = testMeta();
    expect(m.applyRunResult(finished({ counters: { crowCuts: 4 } }), STORY).lore).not.toContain('l.06.geojitsaebyeok');
    expect(m.applyRunResult(finished({ counters: { crowCuts: 1 } }), STORY).lore).toContain('l.06.geojitsaebyeok');
    const rewards = m.applyRunResult(finished({ counters: { crowCuts: 400 } }), STORY);
    expect(rewards.lore.filter((id) => spec(id).counter === 'crowCuts').sort()).toEqual(['l.19.byeot', 'l.23.ureumjeokgi']);
  });

  it('events: 사건을 3번 겪으면 「사람」, 60번이면 「오리발」', () => {
    const m = testMeta();
    m.applyRunResult(finished({ counters: { events: 2 } }), STORY);
    expect(m.loreUnlocked('l.08.saram')).toBe(false);
    expect(m.applyRunResult(finished({ counters: { events: 1 } }), STORY).lore).toContain('l.08.saram');
    m.applyRunResult(finished({ counters: { events: 56 } }), STORY);
    expect(m.loreUnlocked('l.30.oribal')).toBe(false);
    expect(m.applyRunResult(finished({ counters: { events: 1 } }), STORY).lore).toContain('l.30.oribal');
  });

  it('max:act: 이경에 들면 「다섯 경」, 삼경에 들어야 「곧」. 오경까지 간 첫 판이면 둘이 함께', () => {
    const m = testMeta();
    m.applyRunResult(finished({ act: 2 }), STORY);
    m.applyRunResult(finished({ act: 2 }), STORY);
    expect(m.loreUnlocked('l.13.gyeong')).toBe(true);
    expect(m.loreUnlocked('l.24.gon')).toBe(false);
    expect(m.applyRunResult(finished({ act: 3 }), STORY).lore).toEqual(['l.24.gon']);

    const far = testMeta();
    expect(far.applyRunResult(finished({ act: 5 }), STORY).lore.filter((id) => spec(id).counter === 'max:act').sort()).toEqual([
      'l.13.gyeong',
      'l.24.gon',
    ]);
  });

  it('max:account: 밤눈 경험치가 쌓여 밤눈 5에 닿은 판에 「밤눈」', () => {
    const m = testMeta();
    const need = accountXpAt(5);
    m.applyRunResult(finished({ accountXp: need - 1 }), STORY);
    expect(m.save.value.account.level).toBe(4);
    expect(m.loreUnlocked('l.17.bamnun')).toBe(false);
    const rewards = m.applyRunResult(finished({ accountXp: 1 }), STORY);
    expect(rewards.levelAfter).toBe(5);
    expect(rewards.lore).toContain('l.17.bamnun');
    expect(m.save.value.counters['max:account']).toBe(5);
  });

  it('earned:feathers: 판에서 번 깃털이 모두 500닢에 닿으면 「깃털 셈」', () => {
    const m = testMeta();
    m.applyRunResult(finished({ feathers: 300 }), STORY);
    m.applyRunResult(finished({ feathers: 199 }), STORY);
    expect(m.loreUnlocked('l.18.gitteol')).toBe(false);
    expect(m.applyRunResult(finished({ feathers: 1 }), STORY).lore).toContain('l.18.gitteol');
    expect(m.save.value.counters['earned:feathers']).toBe(500);
  });

  it('chests · coins: 보따리 15개, 엽전 3,000닢', () => {
    const m = testMeta();
    m.applyRunResult(finished({ counters: { chests: 14, coins: 2999 } }), STORY);
    expect(m.loreUnlocked('l.21.bottari')).toBe(false);
    expect(m.loreUnlocked('l.25.yeopjeon')).toBe(false);
    const rewards = m.applyRunResult(finished({ counters: { chests: 1, coins: 1 } }), STORY);
    expect(rewards.lore.filter((id) => ['chests', 'coins'].includes(spec(id).counter)).sort()).toEqual(['l.21.bottari', 'l.25.yeopjeon']);
  });
});

describe('도감 L1–L3: 사건의 말이 판을 지나 조각을 연다', () => {
  const config = (seed: string): RunConfig => ({
    seed,
    mode: 'story',
    depth: 0,
    whims: [],
    players: [{ slot: 0, name: '시험', charId: 'guide-gosumdochi', local: true }],
    metaMods: [[]],
    perks: [[]],
    unlocked: [],
  });

  /** 판을 세우고 첫 길목에서 시험 사건의 choice 번째 말을 고른 뒤 그만둔다 */
  function eventRun(seed: string, choice: number): RunResult {
    const run = Run.create(config(seed), { seenStory: () => true });
    expect(openEventNode(run)).toBe(EVENT_ID);
    expect(run.eventChoose(choice)).toBe(true);
    const lore = Events.get(EVENT_ID).choices[choice]!.outcome.flatMap((o) => (o.type === 'lore' ? [o.id] : []));
    const offer = run.offer;
    expect(offer?.kind === 'event' && (offer.gains ?? []).filter((g) => g.type === 'lore')).toEqual(lore.map((id) => ({ type: 'lore', id })));
    for (const id of lore) expect(run.counter(`lore:${id}`)).toBe(1);
    expect(run.eventDone()).toBe(true);
    run.abandon();
    expect(run.result).not.toBeNull();
    return run.result!;
  }

  it('그냥 지나가는 말로는 열리지 않는다', () => {
    const m = testMeta();
    const result = eventRun('rec-lore-1/pass', PASS_BY);
    expect(Object.keys(result.counters ?? {}).filter((k) => k.startsWith('lore:'))).toEqual([]);
    const rewards = m.applyRunResult(result, STORY);
    expect(rewards.lore.filter((id) => spec(id).counter.startsWith('lore:'))).toEqual([]);
  });

  it('열두 사건의 말을 한 판에 하나씩 고르면 그 조각이 열리고, 「줄탁」을 세 번 고르면 「굴의 병아리」가 열린다', () => {
    const m = testMeta();
    const jultak = EVENT_LORE.findIndex((e) => e.lore === 'l.27.jultak');
    const order = [...EVENT_LORE.keys(), jultak, jultak];
    order.forEach((choice, i) => {
      const n = i + 1;
      const target = EVENT_LORE[choice]!.lore;
      const firstTime = !m.loreUnlocked(target);
      const rewards = m.applyRunResult(eventRun(`rec-lore-1/${n}`, choice), STORY);
      // 판을 거듭하며 판 수 · 사건 수로 여는 조각도 함께 열린다
      const byCount = SPECS.filter((s) => (s.counter === 'runs' || s.counter === 'events') && s.gte === n).map((s) => s.id);
      const expected = [...(firstTime ? [target] : []), ...byCount];
      if (n === order.length) expected.push('l.28.gulbyeongari');
      expect(rewards.lore.sort(), `${n}번째 판 (${target})`).toEqual(expected.sort());
      expect(m.loreUnlocked(target)).toBe(true);
      expect(m.save.value.codex.lore[target]).toBe(true);
      if (n < order.length) expect(m.loreUnlocked('l.28.gulbyeongari')).toBe(false);
    });
    expect(m.save.value.counters['lore:l.27.jultak']).toBe(3);
    expect(m.loreUnlocked('l.28.gulbyeongari')).toBe(true);
    for (const e of EVENT_LORE) expect(m.save.value.counters[`lore:${e.lore}`], e.lore).toBeGreaterThanOrEqual(1);
  });
});
