/**
 * 판을 돌리는 쪽(src/game)의 글: 문제가 생겼을 때의 쪽지, 첫 판의 안내, 짧은 알림, 싸움 화면 HUD 의 붙박이 글.
 * 꼴과 쓰는 법은 src/i18n/ko.ts 맨 위 설명을 따른다. 글 이름은 'core.…'.
 */
const core = {
  crash: {
    title: '문제가 생겼다.',
    body: '마지막 길목까지 한 것은 남아 있다.',
    unknown: '까닭을 알 수 없다.',
    home: '굴로 돌아간다',
  },
  toast: {
    resumeBroken: '이어할 판이 깨져 있어 치웠다.',
    resumeNone: '이어할 판이 없다.',
    startFailed: '밤길을 나서지 못했다.',
    fullscreenNo: '온 화면으로 바꿀 수 없다.',
  },
  hud: {
    purge: '무리 잡기',
    survive: '버티기',
    silence: '울음 끊기',
    hunt: '사냥',
    boss: '우두머리',
    dawn: '거짓 새벽',
    downed: '부축',
    /** 낟알 줄 위 단계 숫자표. {n} 은 단계 숫자 */
    level: '{n}단',
  },
  guide: {
    /**
     * 첫 판의 길잡이 여섯 줄(docs/plan/story.md 5.5). 이름은 src/game/state.ts 의 GuideId 다.
     * 글에는 글쇠 이름을 넣지 않는다: 누를 글쇠의 그림은 안내 띠가 기기에 맞춰 옆에 붙인다.
     */
    line: {
      move: '걸어 다닌다. 서 있는 것부터 쪼인다.',
      shoot: '겨눈 쪽으로 쏜다. 누르고 있으면 계속 나간다.',
      dash: '회피하는 동안은 맞지 않는다. 아껴 쓴다.',
      leader: '표식 단 닭이 대장닭이다. 잡으면 무리가 멎는다.',
      crow: '목을 빼는 닭은 운다. 다 울기 전에 끊는다.',
      pick: '석 장 가운데 하나를 고른다. 패를 모으면 족보가 선다.',
    },
    ok: '알았다',
    never: '안내를 그만 본다',
  },
} as const;

export default core;

declare module '../ko' {
  interface RunSections {
    core: typeof core;
  }
}
