/**
 * 판 안 화면 가운데 밤길 묶음의 글: 길목 지도 · 이야기 · 우두머리 쪽지 · 멈춤 · 결과 · 첫 판 안내의 단추.
 * 꼴과 쓰는 법은 src/i18n/ko.ts 맨 위 설명을 따른다. 글 이름은 'night.…'.
 * 결과 화면의 한 줄과 경 이름표의 한 줄은 docs/plan/story.md 5장의 글이다.
 */
const night = {
  map: {
    label: '길목 지도',
    pick: '갈 길목을 고른다.',
    steps: '지나온 길목 {n}',
    level: '낟알 {n}단',
    depth: '깊이 {n}',
    lap: '오경 너머 {n}',
    start: '굴 어귀',
    startLine: '여기서 밤길에 나선다.',
    here: '지금 선 곳',
    kind: {
      fight: '싸움',
      hunt: '사냥',
      event: '사건',
      shop: '장터',
      rest: '쉼터',
      chest: '보따리',
      boss: '우두머리',
    },
    objective: {
      purge: '무리 잡기',
      survive: '버티기',
      silence: '울음 끊기',
    },
    line: {
      purge: '무리를 정해진 수만큼 잡는다.',
      survive: '정해진 시간을 버틴다.',
      silence: '울음닭이 다 울기 전에 잡는다.',
      hunt: '이름난 닭이 무리를 끌고 온다.',
      event: '길에서 무슨 일이 기다린다.',
      shop: '엽전을 내고 패를 산다.',
      rest: '체력을 채우거나 연장을 손본다.',
      chest: '임자 없는 보따리가 놓여 있다.',
      boss: '이 경의 끝에서 기다린다.',
      /** 우두머리의 이름 줄 ({title} 끝 글자에 받침이 없을 때 / 있을 때) */
      bossTitle: '{title}다.',
      bossTitleC: '{title}이다.',
      /** 우두머리 둘(변덕): 한 길목에 둘이 잇달아 선다 */
      bossPair: '우두머리 둘이 쉬지 않고 잇달아 선다.',
    },
    act: {
      a1: '개도 자는 시간이다. 닭만 안 잔다.',
      a2: '간판은 꺼졌고 기름은 아직 끓는다.',
      a3: '식은 알이 쌓여 있다. 가끔 움직인다.',
      a4: '나무도 희고 닭도 희다. 검은 닭은 더 안 보인다.',
      a5: '동쪽 끝이다. 더 갈 데가 없다.',
      lap: '밤이 한 바퀴 돌았다. 닭은 그새 더 사나워졌다.',
    },
  },
  build: {
    empty: '아직 쥔 패가 없다.',
    notes: '사건이 남긴 것',
    awake: '각성',
    level: '{n}단',
  },
  story: {
    next: '다음',
    close: '덮는다',
    skip: '건너뛴다',
  },
  boss: {
    skip: '누르면 넘긴다',
  },
  guide: {
    label: '첫 밤 안내',
  },
  pause: {
    title: '멈춤',
    where: '지금 선 곳',
    build: '지금 쥔 것',
    sub: '닭도 숨을 고른다.',
    resume: '계속',
    settings: '설정',
    giveUp: '밤을 접는다',
    giveUpBody: '여기서 날이 밝는다. 모은 것은 굴로 간다.',
    /** 끝 우두머리를 넘겨 어미 길목에 섰을 때: 밤은 이미 지켰다 (여기서 접어도 이긴 판이다) */
    giveUpWon: '밤은 이미 지켰다. 어미는 두고 굴로 간다.',
    giveUpYes: '접는다',
    stay: '계속 간다',
    back: '돌아간다',
    time: '흐른 시간',
    kills: '잡은 닭',
    coins: '엽전',
    hp: '체력',
    hpTip: '다 닳으면 날이 밝는다.',
  },
  results: {
    lost: '날이 밝았다.',
    won: '밤을 지켰다.',
    night: '이번 밤',
    den: '굴에 든 것',
    reached: '닿은 곳',
    time: '걸린 시간',
    kills: '잡은 닭',
    bosses: '쓰러뜨린 우두머리',
    /** 진 판에서만: 밤손님을 마지막으로 친 닭 (우두머리도 닭이다) */
    downBy: '마지막에 친 닭',
    none: '없다',
    level: '낟알',
    build: '들고 간 것',
    feathers: '깃털',
    eggs: '황금알',
    account: '밤눈 {n}',
    accountUp: '밤눈이 올랐다.',
    mastery: '{name} 숙련 {n}',
    depth: '이제 깊이 {n}까지 내려간다.',
    firstKill: '처음 쓰러뜨렸다.',
    fresh: '새로 풀렸다.',
    loreOpen: '이야기 조각이 열렸다.',
    nothing: '이번에는 굴에 든 것이 깃털뿐이다.',
    seal: {
      first: '첫',
      feat: '업적',
      fresh: '새',
      lore: '조각',
      depth: '깊이',
      mastery: '숙련',
      eye: '밤눈',
    },
    again: '다시',
    home: '굴로',
    mode: {
      endless: '끝없는 밤',
      daily: '오늘 밤',
    },
    dawn: {
      d1: '밤은 또 온다.',
      d2: '닭은 오늘도 제 할 일을 했다.',
      d3: '굴은 그대로 있다. 다행이다.',
      d4: '깃털은 챙겼다. 그건 안 뺏긴다.',
      d5: '해는 누구 편도 아니다. 그냥 뜬다.',
      d6: '닭이 이겼다. 닭은 그걸 모른다.',
      d7: '오늘 본 것은 내일 덜 무섭다.',
      d8: '밤손님은 낮에 잔다. 잘 시간이다.',
      d9: '일찍 밝았다. 닭도 준비가 덜 됐을 것이다.',
      d10: '우두머리는 우두머리 값을 했다.',
      d11: '해 뜨는 데까지 갔다. 가까워서 빨리 밝았다.',
      d12: '닭을 천 마리 넘게 눕혔다. 한 마리가 모자랐다.',
    },
    win: {
      w1: '오늘 밤은 제 길이를 다 채웠다.',
      w2: '닭은 내일 또 운다. 그건 내일 일이다.',
      w3: '굴에 가서 잔다. 밤손님도 잠은 잔다.',
      w4: '조용하다. 밤은 원래 이랬다.',
      w5: '동쪽이 붉다. 이번에는 제시간이다.',
      w6: '깊은 밤이었다. 깊은 만큼 길었다.',
    },
  },
} as const;

export default night;

declare module '../ko' {
  interface RunSections {
    night: typeof night;
  }
}
