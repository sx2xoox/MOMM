/**
 * 판 안의 고르기 판(단계 올림·보상·장터·쉼터·사건)의 글. 글 이름은 'table.…'.
 * 꼴과 쓰는 법은 src/i18n/ko.ts 맨 위 설명을 따른다. 한 줄은 34자 아래, 해라체.
 */
const table = {
  reroll: '다시 뽑기',
  rerollTip: '고를 것을 새로 깐다.',
  banish: '치우기',
  banishTip: '하나를 골라 이번 판에서 뺀다.',
  banishing: '치울 것을 고른다.',
  banishStop: '그만 치운다',
  banishNo: '패와 새 재주만 치울 수 있다.',
  skip: '넘긴다',
  skipTip: '아무것도 고르지 않는다.',
  waiting: '다른 밤손님이 아직 고르고 있다.',
  more: '누르고 있으면 더 보인다.',
  levelup: {
    title: '낟알이 찼다',
    sub: '하나를 고른다.',
    pending: '{n}장 더 고른다.',
  },
  reward: {
    title: '챙길 것',
    fight: '닭이 흩어졌다.',
    hunt: '이름난 닭이 쓰러졌다.',
    boss: '우두머리가 쓰러졌다.',
    chest: '보따리를 풀었다.',
    other: '길목을 넘었다.',
    coins: '엽전 +{n}',
    heal: '체력 +{n}',
    eggs: '황금알 +{n}',
    skipTip: '아무것도 고르지 않고 엽전 {n}닢을 받는다.',
    opening: '반닫이를 열었다.',
  },
  blind: {
    name: '엎어 둔 패',
    line: '기운과 급만 보인다. 고르면 뒤집힌다.',
  },
  mark: {
    stacks: '{n}장',
    swap: '바꿈',
  },
  /** 고를 것이 무엇인지: 패 머리 왼쪽에 다는 작은 꼬리표 */
  sort: {
    card: '패',
    skill: '재주',
    weapon: '연장',
  },
  boon: {
    heal: { name: '홍시', line: '체력을 {n}% 채운다.' },
    coins: { name: '엽전 한 줌', line: '엽전 {n}닢을 받는다.' },
    maxHp: { name: '복숭아', line: '최대 체력이 {n} 는다.' },
  },
  swapLine: '지금 단계 그대로 바꿔 든다.',
  /** 재주 바꿔 들기: 내려놓는 재주 */
  gives: '{name} 대신',
  /** 올리기 패의 더 보기: 뒤에 이어지는 단계 한 줄 */
  upNext: '{n}단 · {line}',
  unknown: '알 수 없는 것',
  shop: {
    title: '장터',
    sub: '값은 깎아 주지 않는다.',
    purse: '엽전',
    hp: '체력',
    remove: { name: '패 버리기', line: '쥔 패 한 장을 버린다.' },
    reroll: { name: '다시 깔기', line: '팔 패를 새로 깐다.' },
    leave: '떠난다',
    sold: '샀다',
    /** 팔 패도 올릴 것도 하나 없는 장 (다 쥐었거나 다 올렸다) */
    bare: '오늘은 팔 물건이 다 떨어졌다.',
    poor: '엽전이 모자라다.',
    interest: '이자 +{n}',
    full: '체력이 가득하다.',
    noCards: '버릴 패가 없다.',
    pick: '버릴 패를 고른다.',
    drop: '버린다',
    keep: '그만둔다',
  },
  rest: {
    title: '쉼터',
    sub: '불씨 곁에서 한숨 돌린다.',
    heal: '쉰다',
    healLine: '체력을 채운다.',
    healBy: '체력이 {n} 찬다.',
    full: '체력이 가득하다.',
    barred: '오늘 밤은 눈을 붙일 수 없다.',
    train: '단련한다',
    trainLine: '{name}, {n}단이 된다.',
    none: '더 올릴 것이 없다.',
    pass: '그냥 간다',
    passTip: '쉬지도 단련하지도 않는다.',
  },
  event: {
    poor: '엽전이 모자라다.',
    noCards: '쥔 패가 없다.',
    go: '간다',
    fight: '맞선다',
    pass: '지나간다',
    passTip: '고를 수 있는 것이 없다.',
    gain: {
      heal: '체력 +{n}',
      hurt: '체력 -{n}',
      maxHp: '최대 체력 +{n}',
      coins: '엽전 {n}',
      feathers: '깃털 +{n}',
      card: '{name}, 패를 얻었다.',
      loseCard: '{name}, 패를 잃었다.',
      up: '{name}, 한 단 올랐다.',
      lore: '이야기 조각 하나를 주웠다.',
      fight: '닭 떼가 길을 막는다.',
      /** 사냥: 정예는 「이름난 닭」이다 (대장닭은 무리의 서열 맨 위라 다른 말이다) */
      elite: '이름난 닭이 길을 막는다.',
    },
    /** 고를 말의 더 보기 (story.md §0): 화면이 outcome 에서 만든다. 한 줄 34자 아래 */
    more: {
      heal: '체력 +{n}%',
      hurt: '체력 -{n}%',
      maxHp: '최대 체력 {n}',
      coins: '엽전 {n}',
      feathers: '깃털 {n}',
      card: '패 {n}장',
      cardRank: '{rank} 패 {n}장',
      cardSuit: '{suit} 기운 패 {n}장',
      cardSuitRank: '{suit} 기운 {rank} 패 {n}장',
      cardNamed: '패 「{name}」 {n}장',
      loseCard: '가진 패 1장을 잃는다',
      /** 재주 · 연장이 오르는 단계 수 (한 사건에서 거듭 오르면 모아서 적는다) */
      skillUp: '재주 {n}단계',
      weaponUp: '연장 {n}단계',
      lore: '도감에 이야기가 적힌다',
      fight: '닭 무리와 싸운다',
      fightElite: '이름난 닭과 싸운다',
      /** 이름 끝 글자에 받침이 있을 때 / 없을 때 */
      fightNamedC: '{name}과 싸운다',
      fightNamed: '{name}와 싸운다',
      chance: '{p}%: {what}',
      otherwise: '아니면: {what}',
      nothing: '아무 일도 없다',
      /** 한 줄에 여럿을 늘어놓을 때 사이에 (앞뒤에 빈칸 하나씩을 붙여 쓴다) */
      sep: '·',
    },
  },
} as const;

export default table;

declare module '../ko' {
  interface RunSections {
    table: typeof table;
  }
}
