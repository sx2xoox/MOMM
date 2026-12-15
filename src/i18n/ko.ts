/**
 * 화면 틀의 글(굴·제목·설정 등). 콘텐츠의 글은 각 정의 안에 있고 tx() 로 읽는다.
 * 말투와 낱말은 docs/DESIGN.md 3·4장을 따른다. 한 줄은 한 가지만 말한다.
 *
 * 판 안 화면의 글은 묶음마다 파일 하나로 따로 둔다: src/i18n/run/<묶음>.ts (이 파일은 고치지 않는다).
 * 파일 이름이 묶음 이름이고, 글 이름의 첫 마디가 된다 — run/table.ts 의 reroll 은 t('table.reroll').
 *
 *   // src/i18n/run/table.ts
 *   const table = { reroll: '다시 뽑기', banish: { name: '치우기' } } as const;
 *   export default table;
 *   // 영어가 생기면 같은 파일에: export const en: Loose<typeof table> = { reroll: 'Reroll' };
 *   declare module '../ko' {
 *     interface RunSections { table: typeof table }
 *   }
 *
 * declare module 줄이 t() 에 그 묶음의 글 이름을 알려 준다(틀린 이름은 타입 검사에서 걸린다).
 * 이름이 _ 로 시작하는 파일은 묶음이 아니다(여러 묶음이 함께 쓰는 도우미).
 */
import { en } from './en';
import { fmt, getLang } from './index';

const base = {
  boot: {
    /**
     * 여는 화면(글꼴과 콘텐츠를 읽는 동안)의 한 줄. 켤 때마다 하나를 고른다(src/ui/screens/bootLine.ts).
     * docs/plan/story.md 5.3 의 글이다.
     */
    lines: {
      b1: '먹을 간다.',
      b2: '붓을 고른다.',
      b3: '패를 섞는다.',
      b4: '등잔에 기름을 붓는다.',
      b5: '짚신 끈을 맨다.',
      b6: '굴 문을 연다.',
      b7: '달이 뜨기를 기다린다.',
      b8: '닭 수를 센다. 세다 만다.',
      b9: '이야기꾼이 목을 가다듬는다.',
      b10: '닭장 쪽이 벌써 시끄럽다.',
    },
  },
  title: {
    name: '첫닭',
    tagline: '닭이 울기 전에.',
    start: '시작',
    resume: '이어하기',
    together: '함께하기',
    settings: '설정',
  },
  hub: {
    name: '굴',
    back: '처음으로',
    /** 저장소가 막힌 곳(샌드박스 iframe 등)에서 장부 머리에 남는 한 줄 */
    volatile: '이번 방문만 기억한다',
    /** 출발 장의 판심 제목 */
    question: '누가 닭장에 가는가',
    tab: {
      depart: '출발',
      home: '살림',
      codex: '도감',
      feats: '업적',
      settings: '설정',
      lobby: '함께하기',
    },
    sub: {
      depart: '누가 닭장에 가는가.',
      home: '깃털로 굴을 불린다.',
      codex: '본 것만 적는다.',
      feats: '해낸 일은 도장으로 남는다.',
      settings: '손에 맞게 고친다.',
      lobby: '밤길은 여럿이 낫다.',
    },
  },
  res: {
    feathers: '깃털',
    eggs: '황금알',
    account: '밤눈',
    feathersTip: '굴에 남는다. 살림을 들이는 데 쓴다.',
    eggsTip: '우두머리가 품고 있다. 귀한 살림에 든다.',
    accountTip: '놀수록 밝아진다. 조금씩 세진다.',
    /** 굴의 밤눈 풍선: 다음 단계까지 모을 것과 그 단계가 주는 것 */
    accountNext: '{a}/{b} 모으면 {gain}',
  },
  seal: {
    fresh: '새',
    done: '해냄',
    gone: '다녀옴',
  },
  common: {
    locked: '잠김',
    ok: '좋다',
    cancel: '그만둔다',
    more: '더 보기',
    close: '닫는다',
  },
  depart: {
    empty: '아직 아무도 오지 않았다.',
    guestsLabel: '밤손님',
    lockedName: '아직 오지 않은 손님',
    unlockAfter: '{name} 뒤에 온다.',
    unlockUnknown: '때가 되면 온다.',
    passive: '타고난 것',
    active: '고유 재주',
    tool: '연장',
    toolLockedName: '아직 못 드는 연장',
    toolLocked: '숙련 {n}에 풀린다.',
    mastery: '숙련 {n}',
    masteryTip: '이 밤손님으로 다닌 만큼 는다.',
    modeLabel: '어떤 밤',
    depthLabel: '깊이',
    depthBase: '처음 그대로의 밤.',
    depthLess: '얕게',
    depthMore: '깊게',
    depthNeed: '깊이 {n}에서 이기면 더 내려간다.',
    /** 깊이 풍선의 이름: 「깊이 3 · 떼거리」 */
    depthName: '깊이 {n} · {name}',
    /** 깊이 숫자 옆의 깃털 배율 (meta.md §0: 깊이 하나에 +12%) */
    depthFeathers: '깃털 ×{x}',
    depthFeathersTip: '깊이 하나마다 깃털이 {pct}% 더 붙는다.',
    whimsLabel: '변덕',
    whimsNone: '변덕 없이 간다.',
    /** 변덕 목록의 갈래 머리: 깃털이 붙는 것 · 깃털이 그대로인 것 · 깃털이 줄어드는 것 */
    whimHard: '더 어렵게',
    whimSide: '다르게',
    whimEasy: '더 쉽게',
    bounty: '깃털 {pct}',
    bountyTip: '깊이와 변덕이 깃털을 불린다.',
    gate: '밤을 한 번 지키면 깊이와 변덕이 열린다.',
    modeGate: '밤을 한 번 지키면 열린다.',
    /** 잠긴 변덕의 한 줄: 여는 업적이 시키는 일(그 업적의 desc) 뒤에 */
    whimLockedAfter: '{desc} 그러면 열린다.',
    whimLockedUnknown: '때가 되면 열린다.',
    whimDaily: '오늘 밤의 변덕이다. 끌 수 없다.',
    go: '출발',
    dailyDone: '오늘은 다녀왔다.',
  },
  mode: {
    story: '이야기',
    endless: '끝없는 밤',
    daily: '오늘 밤',
    storyLine: '초경에서 오경까지 간다.',
    endlessLine: '쓰러질 때까지 이어진다.',
    dailyLine: '오늘은 모두 같은 밤을 지난다.',
  },
  home: {
    empty: '아직 들일 살림이 없다.',
    accountLevel: '밤눈 {n}',
    accountNext: '다음 밤눈',
    rank: '{a}/{b}',
    maxed: '다 들였다.',
    needFirst: '{name} {n}단이 먼저다.',
    poorFeathers: '깃털이 모자라다.',
    poorEggs: '황금알이 모자라다.',
    bought: '{name}, 들였다.',
    refund: '살림 물리기',
    refundTitle: '살림을 물린다',
    refundBody: '들인 살림을 전부 깃털과 황금알로 돌려받는다.',
    refundYes: '물린다',
    refunded: '살림을 물렸다.',
    buy: '들인다',
    rankOf: '{a} / {b}단',
    boardLabel: '살림판',
  },
  codex: {
    tab: {
      guests: '밤손님',
      tools: '연장',
      skills: '재주',
      cards: '패',
      sets: '족보',
      hens: '닭',
      bosses: '우두머리',
      tales: '이야기',
      words: '말풀이',
    },
    empty: '아직 적힌 것이 없다.',
    unseen: '아직 만나지 못했다.',
    unseenName: '모르는 것',
    seenCount: '{a} / {b}',
    kills: '잡은 수',
    bossKills: '쓰러뜨린 횟수',
    nights: '함께한 밤',
    wins: '지킨 밤',
    toolWins: '들고 지킨 밤',
    setMade: '세운 횟수',
    cooldown: '재사용 {n}초',
    stacks: '{n}장까지 겹친다.',
    level: '{n}단',
    levels: '단마다 달라지는 것',
    lore: '뒷이야기',
    mastery: '숙련',
    groupTales: '밤 이야기',
    groupLores: '이야기 조각',
    awaken: '각성',
    secret: '비기',
    loreNeedKills: '{n}마리 더 잡으면 읽힌다.',
    loreNeedBoss: '{n}번 더 쓰러뜨리면 읽힌다.',
    taleLocked: '아직 읽을 수 없다.',
    taleLockedName: '닫힌 이야기',
    needSuit: '{suit} 패 {n}장',
    needCards: '정해진 패 {n}장',
    act: '{name}의 우두머리',
    actHidden: '어느 경에도 없는 것',
    tier: {
      fodder: '졸개',
      grunt: '보통내기',
      heavy: '덩치',
      elite: '이름난 닭',
    },
  },
  tale: {
    intro: '첫 밤',
    act: '{name}에 들어서며',
    boss: '{name}, 쓰러진 뒤',
    /** 어미(boss:eomi)만 이것을 쓴다 */
    bossEomi: '어미, 도로 앉은 뒤',
    dawn: '{n}번째 새벽',
    dawnFirst: '첫 새벽',
    win: '{n}번째 지킨 밤',
    winFirst: '처음 지킨 밤',
    char: '{name}의 첫 밤',
    other: '밤 이야기',
  },
  act: {
    a1: '초경',
    a2: '이경',
    a3: '삼경',
    a4: '사경',
    a5: '오경',
  },
  suit: {
    fire: '불',
    frost: '서리',
    shock: '벼락',
    poison: '독',
    shadow: '그림자',
    moon: '달',
    wind: '바람',
    luck: '복',
  },
  /** 풍선의 이름 옆 꼬리표: 기운 표 뒤에 붙는다 */
  markTag: {
    tool: '{suit} 기운',
    card: '{suit} 기운 · {rank}',
  },
  rank: {
    pi: '피',
    tti: '띠',
    kkut: '열끗',
    gwang: '광',
  },
  feats: {
    empty: '아직 적힌 일이 없다.',
    all: '전부',
    done: '해낸 것',
    todo: '남은 것',
    hiddenName: '감춰진 일',
    hiddenDesc: '해 보면 안다.',
    count: '{a} / {b}',
    /** 시간을 세는 일(playSeconds)의 진행: 시간 단위 */
    hours: '{a} / {b}시간',
    noneDone: '아직 해낸 일이 없다.',
    noneLeft: '남은 일이 없다.',
  },
  settings: {
    group: {
      sound: '소리',
      screen: '화면',
      keys: '조작',
      name: '이름과 말',
      save: '저장',
    },
    master: '전체 소리',
    music: '장단',
    sfx: '효과음',
    shake: '화면 흔들림',
    reduceFlash: '번쩍임 줄이기',
    damageNumbers: '피해 숫자',
    boldBullets: '닭의 탄 또렷하게',
    uiScale: '글씨 크기',
    showTimer: '시간 표시',
    autoAim: '알아서 겨누기',
    autoFire: '알아서 쏘기',
    lang: '말',
    langKo: '한국어',
    langEn: 'English',
    langSoon: '아직 옮기지 못했다.',
    nickname: '이름',
    nicknameHint: '함께하기에서 보인다.',
    keyWaiting: '누를 키를 기다린다.',
    keyAdd: '키 더하기',
    keyAddTip: '이 동작에 키를 하나 더 건다.',
    keyRemoveTip: '누르면 이 키를 뗀다.',
    keysReset: '처음 배정으로',
    keysResetDone: '키를 처음 배정으로 돌렸다.',
    keyLast: '키 하나는 남겨 둔다.',
    exportLabel: '내보내기',
    exportHint: '이 글을 적어 두면 다른 곳에서 이어 간다.',
    copy: '베끼기',
    copied: '베꼈다.',
    copyByHand: '글을 골라 두었다. 손으로 베낀다.',
    importLabel: '들여오기',
    importPlaceholder: '적어 둔 글을 여기 붙인다.',
    importGo: '들인다',
    imported: '들여왔다.',
    importBad: '읽을 수 없는 글이다.',
    reset: '처음부터',
    resetHint: '모은 것을 전부 지운다.',
    resetTitle: '전부 지운다',
    resetBody: '밤눈, 살림, 도감이 모두 사라진다.',
    resetYes: '지운다',
    resetDone: '처음으로 돌아갔다.',
    undo: '방금 것을 되돌린다',
    undone: '되돌렸다.',
    volatile: '이 방문 동안만 기억한다. 내보내기로 적어 둔다.',
    on: '켬',
    off: '끔',
  },
  action: {
    up: '위',
    down: '아래',
    left: '왼쪽',
    right: '오른쪽',
    fire: '쏘기',
    dash: '회피',
    skill: '고유 재주',
    interact: '부축 · 줍기',
    pause: '멈춤',
    detail: '더 보기',
  },
  key: {
    Space: '스페이스',
    Enter: '엔터',
    Escape: 'Esc',
    Tab: 'Tab',
    Backspace: '지움',
    ShiftLeft: '왼 시프트',
    ShiftRight: '오른 시프트',
    ControlLeft: '왼 Ctrl',
    ControlRight: '오른 Ctrl',
    AltLeft: '왼 Alt',
    AltRight: '오른 Alt',
    Mouse0: '왼쪽 누름',
    Mouse1: '가운데 누름',
    Mouse2: '오른쪽 누름',
    Mouse3: '옆 누름 1',
    Mouse4: '옆 누름 2',
    numpad: '숫자판 {k}',
  },
  lobby: {
    line1: '여기서는 함께하기 방을 열 수 없다.',
    line2: '혼자 가도 밤은 같다.',
  },
  gloss: {
    rank: { word: '서열', line: '무리 안의 차례. 맨 위가 대장닭이다.' },
    leader: { word: '대장닭', line: '잡으면 무리가 얼어붙고 흩어진다.' },
    crow: { word: '울음', line: '다 차면 거짓 새벽이 퍼진다.' },
    dawn: { word: '거짓 새벽', line: '밤손님을 태우고 닭을 북돋운다.' },
    suit: { word: '기운', line: '패와 피해의 갈래. 여덟 가지다.' },
    set: { word: '족보', line: '정해진 패를 모으면 저절로 선다.' },
    stack: { word: '겹침', line: '같은 패를 여러 장 가진 것.' },
    cooldown: { word: '재사용', line: '재주를 다시 쓰기까지 걸리는 시간.' },
    burn: { word: '화상', line: '불이 붙어 체력이 계속 깎인다.' },
    poison: { word: '중독', line: '겹칠수록 더 빨리 깎인다.' },
    chill: { word: '서리', line: '쌓이면 빙결로 바뀐다.' },
    freeze: { word: '빙결', line: '얼어서 움직이지 못한다.' },
    shock: { word: '감전', line: '맞을 때마다 옆 닭에게 번진다.' },
    curse: { word: '저주', line: '받는 피해가 늘어난다.' },
    stun: { word: '기절', line: '잠깐 아무것도 못 한다.' },
    slow: { word: '둔화', line: '걸음이 느려진다.' },
    boost: { word: '북돋움', line: '잠깐 세진다.' },
    weaken: { word: '약화', line: '잠깐 약해진다.' },
    dash: { word: '회피', line: '짧게 몸을 뺀다. 그동안은 맞지 않는다.' },
    carry: { word: '부축', line: '쓰러진 동료를 일으킨다.' },
    grain: { word: '낟알', line: '모으면 고를 것이 생긴다.' },
    coin: { word: '엽전', line: '판 안에서만 쓰는 돈.' },
    depth: { word: '깊이', line: '내려갈수록 닭이 사나워진다.' },
    whim: { word: '변덕', line: '골라서 거는 규칙. 깃털이 달라진다.' },
    nightEye: { word: '밤눈', line: '놀수록 밝아진다. 조금씩 세진다.' },
  },
} as const;

/**
 * 판 안 화면의 글 묶음. src/i18n/run/<묶음>.ts 가 declare module 로 제 묶음을 하나씩 보탠다(위 설명).
 * 여기서는 비워 둔다.
 */
export interface RunSections {}

type SectionFile = { default?: unknown; en?: unknown };
const sectionFiles = import.meta.glob<SectionFile>(['./run/*.ts', '!./run/_*.ts'], { eager: true });

/** 묶음 파일들을 이름(파일 이름)으로 모은다. 굴의 글 이름과 겹치면 바로 알린다 */
function collect(pick: (f: SectionFile) => unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [file, mod] of Object.entries(sectionFiles)) {
    const name = /([^/]+)\.ts$/.exec(file)?.[1];
    const dict = pick(mod);
    if (!name || dict === undefined) continue;
    if (name in base) throw new Error(`[i18n] 글 묶음 ${file} 의 이름이 화면 틀의 글과 겹친다: ${name}`);
    if (typeof dict !== 'object' || dict === null) throw new Error(`[i18n] 글 묶음 ${file} 은 객체를 default 로 내보내야 한다`);
    out[name] = dict;
  }
  return out;
}

/** 화면의 한국어 글 전부: 화면 틀의 글 + 판 안 화면의 글 묶음 */
export const ko = { ...base, ...collect((f) => f.default) } as typeof base & RunSections;

/** 판 안 묶음 파일이 함께 내놓은 영어 (export const en) */
const enSections = collect((f) => f.en);

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

/** 'hub.tab.depart' 같은 글 이름 */
export type UiKey = Leaves<typeof ko>;

export type Loose<T> = { [K in keyof T]?: T[K] extends string ? string : Loose<T[K]> };
/** 다른 말 사전의 꼴. 빠진 줄은 한국어로 보인다. */
export type UiDict = Loose<typeof ko>;

function lookup(dict: unknown, key: string): string | undefined {
  let node: unknown = dict;
  for (const part of key.split('.')) {
    if (node == null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : undefined;
}

/** 화면 글을 지금 말로. t('depart.unlockAfter', { name }) */
export function t(key: UiKey, vars?: Record<string, string | number>): string {
  const raw = (getLang() === 'en' ? (lookup(en, key) ?? lookup(enSections, key)) : undefined) ?? lookup(ko, key) ?? key;
  return vars ? fmt(raw, vars) : raw;
}

/** 다른 말 사전이 채워져 있는가 (설정의 말 고르기가 본다) */
export const hasEnglish = (): boolean => Object.keys(en).length > 0;
