/**
 * 함께하기의 글: 굴의 함께하기 장(방 만들기 · 들어가기 · 방 안)과 판 안의 함께하기 몫(기다림 · 부축 · 지도의 바람 · 결과).
 * 글 이름은 'coop.…'. 꼴과 쓰는 법은 src/i18n/ko.ts 맨 위 설명을 따른다. 한 줄은 34자 아래, 해라체.
 * 낱말은 DESIGN 3장: 함께하기 (방장 / 손님), 부축, 밤손님.
 */
const coop = {
  choose: {
    createHead: '방 만들기',
    createLine: '방을 열고 번호를 동무에게 알린다.',
    createLine2: '방장이 판의 규칙을 정한다. 넷까지 든다.',
    createSeal: '열기',
    joinHead: '방 들어가기',
    joinLine: '받은 방 번호 다섯 자를 적는다.',
    code: '방 번호',
    join: '들어간다',
    relay: '중계 주소',
    relayHint: '비워 두면 이 페이지의 주소를 쓴다.',
    relayNone: '이 페이지에는 중계가 없다. 주소를 적는다.',
    relayReset: '기본으로',
    /** 고르기 장에서 접어 둔 중계 주소 칸을 펴는 단추 */
    relayOpen: '중계 주소 바꾸기',
    relayTip: '함께하기 편지를 나르는 곳이다.',
    relayDetail: 'npm run serve 로 띄우면 같은 주소에 있다.',
  },
  wait: {
    create: '방을 연다.',
    join: '방을 찾는다.',
    cancel: '그만둔다',
    starting: '판을 짓는다.',
  },
  problem: {
    unreachable: '중계 서버에 닿지 않는다.',
    unreachableDo: '중계 주소가 맞는지, 인터넷이 이어졌는지 본다.',
    unreachableDetail: '중계는 npm run serve 로 띄운 서버다.',
    noRoom: '그런 번호의 방이 없다.',
    noRoomDo: '방장에게 번호를 다시 묻는다.',
    full: '방이 다 찼거나 이미 떠났다.',
    fullDo: '넷까지 들고, 떠난 방에는 들지 못한다.',
    rate: '편지가 너무 잦아 중계가 끊었다.',
    rateDo: '다시 들어간다.',
    bad: '중계가 말을 알아듣지 못했다.',
    badDo: '중계 주소를 확인한다.',
    hostLeft: '방장이 방을 닫았다.',
    hostLeftDo: '새 방을 열거나 다른 방에 든다.',
    lost: '중계와 끊겼다.',
    lostDo: '다시 들어간다.',
    startFailed: '판을 짓지 못했다.',
    startFailedDo: '모두 같은 판의 게임인지 확인한다.',
    back: '돌아간다',
    retry: '다시 한다',
  },
  room: {
    code: '방 번호',
    copy: '베낀다',
    copied: '방 번호를 베꼈다.',
    copyFail: '베끼지 못했다. 번호를 불러 준다.',
    share: '이 번호를 동무에게 알린다.',
    seats: '자리',
    empty: '빈 자리',
    host: '방장',
    me: '나',
    ready: '채비',
    readyDone: '채비를 마쳤다.',
    choosing: '고르는 중',
    pick: '나의 밤손님',
    rules: '판의 규칙',
    rulesGuest: '방장이 정한다.',
    noWhims: '건 변덕이 없다.',
    go: '출발',
    goAlone: '동무가 하나는 들어야 떠난다.',
    goWait: '손님이 모두 채비를 마쳐야 떠난다.',
    goReady: '모두 채비를 마쳤다.',
    readyLine: '고른 뒤 인장을 누른다.',
    readyUndo: '다시 누르면 채비를 푼다.',
    readyChanged: '규칙이 바뀌어 채비가 풀렸다.',
    leave: '방을 나간다',
    leaveTip: '방장이 나가면 방이 닫힌다.',
  },
  run: {
    waiting: '다른 밤손님을 기다린다.',
    choosing: '{name}, 고르는 중',
    mapGuest: '방장이 길을 정한다. 누르면 바란다고 알린다.',
    mapHost: '길을 정한다. 20초가 지나면 동무의 바람대로 간다.',
    wish: '이 길목을 바란다.',
    downMe: '쓰러졌다. 동무가 곁에 서면 일어선다.',
    downOther: '{name}, 쓰러졌다.',
    downOtherDo: '곁에 서 있으면 부축한다.',
    team: '함께한 밤손님',
    kills: '닭 {n}',
    gone: '먼저 떠났다',
    toLobby: '함께',
  },
  /** 판 안의 쪽지 (src/net/session.ts · src/game/game.ts) */
  toast: {
    hostLeft: '방장이 나갔다. 이 길목부터 혼자 이어 간다.',
    relayLost: '중계와 끊겼다. 이 길목부터 혼자 이어 간다.',
    peerLeft: '손님 하나가 방을 나갔다.',
    lost: '중계와 끊겼다. 혼자 마저 간다.',
    hostAway: '방장의 소식이 끊겼다. 닭이 멈춰 선다.',
    hostBack: '방장의 소식이 다시 온다.',
    hiddenTitle: '창이 가려져 동무의 판이 느려진다',
    hiddenBack: '창을 가린 동안 동무의 판이 느려졌다.',
  },
} as const;

export default coop;

declare module '../ko' {
  interface RunSections {
    coop: typeof coop;
  }
}
