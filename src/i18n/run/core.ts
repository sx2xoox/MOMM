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
  },
  guide: {
    move: {
      keyboard: '{keys} 키로 움직인다.',
      gamepad: '왼쪽 막대로 움직인다.',
      touch: '화면 왼쪽을 밀어 움직인다.',
    },
    shoot: {
      keyboard: '마우스로 겨누고, 누르고 있으면 쏜다.',
      gamepad: '오른쪽 막대로 겨누고 {fire}로 쏜다.',
      touch: '화면 오른쪽을 밀면 그쪽으로 쏜다.',
      auto: '가까운 닭을 알아서 겨누고 쏜다.',
    },
    dash: {
      keyboard: '{key} 키로 회피한다. 그동안은 맞지 않는다.',
      gamepad: '{key}로 회피한다. 그동안은 맞지 않는다.',
      touch: '회피 단추를 누르면 그동안 맞지 않는다.',
    },
    leader: '머리에 표식을 단 닭이 대장닭이다.',
    crow: '게이지가 다 차면 운다. 우는 닭부터 잡는다.',
    pick: {
      keyboard: '패를 하나 고른다. 1·2·3 키로도 고른다.',
      gamepad: '패를 하나 고른다. 방향으로 옮기고 {ok}로 고른다.',
      touch: '패를 하나 눌러 고른다. 길게 누르면 더 보인다.',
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
