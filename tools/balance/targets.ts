/**
 * 설계서의 목표값. 저울이 잰 값을 여기 적힌 값과 견준다.
 *
 * 새 콘텐츠에 목표를 더하는 법: 그 종류의 표에 id 로 한 줄을 더한다(설계서의 어느 표에서 왔는지 주석으로 남긴다).
 * 표에 없는 콘텐츠도 재기는 한다. 견줄 값이 없으니 표시가 '—' 로 나온다.
 */
import type { Target } from './table';

/**
 * docs/plan/arsenal.md §8: 혼자 있는 닭에게 1초에 주는 피해(치명타 없이, 다 맞았을 때). [1단계, 5단계]
 * cond: 설계서가 저울과 다른 자리를 두고 셈한 값(장판에 반쯤 걸친 닭 따위). 저울의 과녁은 장판을 떠나지 않으니 값이 늘 더 크다.
 * 이런 줄은 값과 차이만 적고 표시(HIGH/LOW)는 달지 않는다.
 */
export const WEAPON_PLAN: Record<string, { lv1: Target; lv5: Target; ratio?: Target; note?: string; cond?: string; bonus5?: number }> = {
  saechong: { lv1: { value: 22.4 }, lv5: { value: 49.9 } },
  hwal: { lv1: { value: 25.0 }, lv5: { value: 54.2 } },
  // 딱총 · 방울의 5단계는 설계 값에 붙을 때 · 서서 울릴 때 덤(+25%)을 얹어 견준다. 저울의 과녁은 그 자리에 있다
  // bonus5: 5÷1 을 견줄 때는 5단계에서 그 덤을 덜어 낸다(1.8–2.6 은 단계가 오르며 느는 몫이지, 5단계에만 붙는 덤의 몫이 아니다)
  ttakchong: { lv1: { value: 28.8 }, lv5: { value: 78.0 }, note: '5단계는 설계 62.4 에 붙을 때 덤 +25%', bonus5: 1.25 },
  hwaseung: { lv1: { value: 26.9 }, lv5: { value: 50.0 } },
  buchae: { lv1: { value: 19.2 }, lv5: { value: 43.5 } },
  bangul: { lv1: { value: 19.8 }, lv5: { value: 53.9 }, note: '5단계는 설계 43.1 에 서서 울리기 덤 +25%', bonus5: 1.25 },
  yeopjeon: { lv1: { value: 25.2 }, lv5: { value: 57.3 } },
  solip: { lv1: { value: 26 }, lv5: { value: 53 } },
  dokkaebibul: { lv1: { value: 22.8 }, lv5: { value: 43.0 } },
  buk: { lv1: { value: 30.0 }, lv5: { value: 67.0 } },
  meokmul: { lv1: { value: 20 }, lv5: { value: 49 }, cond: '설계는 웅덩이 절반에 걸친 닭' },
  godeureum: { lv1: { value: 21 }, lv5: { value: 50 } },
  banditbul: { lv1: { value: 24 }, lv5: { value: 52 } },
  horibyeong: { lv1: { value: 19.5 }, lv5: { value: 44 }, note: '설계도 안에 머물 때' },
  dambaetdae: { lv1: { value: 20 }, lv5: { value: 45 }, cond: '설계는 구름 하나 반에 걸친 닭, 10초 평균' },
  busitdol: { lv1: { value: 23 }, lv5: { value: 56 } },
  tteokme: { lv1: { value: 22.5 }, lv5: { range: [41, 53] }, ratio: { range: [1.8, 2.4] } },
  nat: { lv1: { value: 22.0 }, lv5: { value: 49.2 } },
  geomungo: { lv1: { value: 22.0 }, lv5: { value: 53.5 } },
  // arsenal §8: 5단계 36.4, 5÷1 1.7(기절로 묶는 값은 따로라 범위 아래에 둔다)
  dadeumi: { lv1: { value: 21.6 }, lv5: { value: 36.4 }, ratio: { value: 1.7 } },
  // 말뚝은 벽에 박을 때 값이 난다. 저울의 싸움터에는 벽이 멀어 아래쪽 끝(16 · 22)에 가깝게 나온다
  malttuk: { lv1: { range: [16, 35] }, lv5: { range: [22, 51] }, ratio: { range: [1.4, 1.5] }, note: '벽 없는 값' },
  kkwaenggwari: { lv1: { value: 20.8 }, lv5: { value: 46.1 } },
  yeouguseul: { lv1: { value: 21.7 }, lv5: { value: 47 } },
  deungjan: { lv1: { value: 20 }, lv5: { value: 41 }, cond: '설계는 불 하나 반에 걸친 닭' },
};

/** 5단계 ÷ 1단계의 허용 범위 (brief: 1.8–2.6) */
export const WEAPON_RATIO: Target = { range: [1.8, 2.6] };
/** 각성은 5단계에 +70% 어치 (arsenal §0) */
export const WEAPON_AWAKEN_MUL = 1.7;

/**
 * docs/plan/skills.md §16: 1단계 [닭 셋, 한 마리]. 5단계는 그 세 배, 비기는 거기에 일곱 할 더.
 * 피해 말고 주는 것은 note.
 */
export const SKILL_PLAN: Record<string, { three: number; one: number; note: string }> = {
  jwibulnori: { three: 10, one: 4, note: '화상' },
  bulkkonnori: { three: 10, one: 5, note: '화상, 멀리 닿음' },
  gossaum: { three: 9, one: 2.5, note: '닭을 한데 모음' },
  paengichigi: { three: 9, one: 8, note: '서리' },
  sseolmae: { three: 7, one: 3, note: '둔화 30%, 빨라짐 20%' },
  gonu: { three: 9, one: 3.5, note: '붙들기, 서리' },
  ttakjichigi: { three: 4, one: 1.2, note: '기절 1.1초, 받는 피해 +25%' },
  neolttwigi: { three: 6, one: 3, note: '무적 0.4초, 기절 0.9초' },
  gulleongsoe: { three: 8, one: 8, note: '감전, 길 열기' },
  gonggi: { three: 8, one: 3, note: '독 구름' },
  // 투호 한 마리는 독이 쌓이며 5 → 19 로 오른다(독 세기 0.8). 저울의 30초 평균은 그 가운데쯤이다
  tuho: { three: 5, one: 12, note: '한 마리에 독 스무 겹, 5 → 19' },
  malttukbakgi: { three: 9, one: 5, note: '둔화 45%, 기절 1.2초' },
  // 숨바꼭질 한 마리: 표의 0 은 "거의 없음"이다. 못 찾겠다 터짐(1단계 5, 둘레 80)이 14초에 한 번 한 마리에도 닿아 0.36 이 난다(skills.md 숨바꼭질 (저울))
  sumbakkokjil: { three: 1, one: 0.3, note: '닭이 딴 데 본다, 치명타 +20%' },
  talchum: { three: 4, one: 1.5, note: '저주 25%, 보호막 8' },
  biseokchigi: { three: 4, one: 4, note: '체력 20% 건너뛰기' },
  ganggangsullae: { three: 10, one: 4, note: '탄 다섯에 하나를 막음' },
  juldarigi: { three: 3, one: 1, note: '무리를 끌어와 2초 눕힘' },
  chajeon: { three: 6, one: 4, note: '대장닭 기절 1초' },
  yeonnalligi: { three: 8, one: 5, note: '달리면 나는 피해' },
  geune: { three: 8, one: 4, note: '회피 뒤 빨라짐' },
  jachigi: { three: 5, one: 2.5, note: '붙은 닭 떼어 내기' },
  yutnori: { three: 8.5, one: 3.5, note: '가끔 크게' },
  jegichagi: { three: 8, one: 8, note: '엽전' },
  ssireum: { three: 6, one: 2, note: '닭 체력을 따라 크는 피해' },
};
export const SKILL_LV5_MUL = 3;
export const SKILL_AWAKEN_MUL = 1.7;

/** docs/plan/bosses.md §0: 한 싸움의 길이(초) */
export const BOSS_TIME: Record<string, [number, number]> = {
  cheotdak: [110, 150],
  eomi: [150, 180],
};
export const BOSS_TIME_DEFAULT: [number, number] = [60, 110];
/**
 * 공정한 구성을 쥔 사람 손이 그 경의 우두머리를 이기는 몫의 바닥. 이보다 낮으면 "벽"이다.
 * (잃은 체력 · 싸움 길이 표시는 이긴 싸움으로만 세니, 하나도 못 이긴 우두머리는 이 줄이 없으면 표에서 사라진다)
 */
export const BOSS_WIN_FAIR = 0.6;
/** 사람 손이 이긴 우두머리 싸움에서 잃는 체력의 몫 (길기만 하고 이빨이 없는 싸움을 가린다) */
export const BOSS_HP_LOST: [number, number] = [0.3, 0.7];
/**
 * 초심(처음 쥔 사람, 빈 굴)이 초경 · 이경 싸움(우두머리 · 정예 · 사건 · 울음 끊기)에서 이기는 몫의 바닥.
 * 다섯에 하나 이하면 "거의 반드시 지는 싸움"이다. 초심이 늘 이길 필요는 없다(배우는 싸움이다).
 */
export const NOVICE_EARLY_WIN = 0.3;
/** 초심이 이긴 초경 · 이경 우두머리 싸움의 길이 상한(초): 처음 하는 사람의 첫 우두머리가 150초를 넘기지 않게 */
export const NOVICE_EARLY_BOSS_SECONDS = 150;

/** docs/plan/meta.md §0: 꾸준히 하는 사람. 시간 → [깃털 누계(업적 더함), 황금알 누계] (사이는 곧게 잇는다) */
export const META_CURVE: Array<{ hours: number; feathers: number; eggs: number }> = [
  { hours: 0, feathers: 0, eggs: 0 },
  { hours: 10, feathers: 5000, eggs: 25 },
  { hours: 30, feathers: 17000, eggs: 140 },
  { hours: 70, feathers: 47000, eggs: 400 },
  { hours: 130, feathers: 106000, eggs: 750 },
  { hours: 200, feathers: 195000, eggs: 1150 },
];

/** docs/plan/meta.md §0 의 "한 시간에" 카운터 (업적 풀림을 어림하는 데 쓴다) */
export const COUNTERS_PER_HOUR: Record<string, number> = {
  kills: 2500,
  usurps: 300,
  crowCuts: 40,
  events: 8,
  eliteKills: 3,
  cards: 25,
  runs: 1.6,
};

/**
 * 진행 곡선의 줄: 놀이 시간과 그 사람이 주로 노는 깊이 (meta.md §0 의 표, brief 의 점).
 * expect 는 brief 가 바라는 모습이다: 그 깊이에서 이기는 몫의 범위와, 지는 자리.
 */
export interface CurvePoint {
  hours: number;
  depth: number;
  /** 주로 노는 깊이에서 이기는 몫 [최소, 최대] */
  win: [number, number];
  /** 깊이 +2 에서 이기는 몫 [최소, 최대] */
  winPlus2: [number, number];
  /** 진 판이 주로 멈추는 경 [최소, 최대] (없으면 보지 않는다) */
  stopAct?: [number, number];
  note: string;
}

export const CURVE: CurvePoint[] = [
  { hours: 0, depth: 0, win: [0, 0.05], winPlus2: [0, 0.05], stopAct: [2, 3], note: '이경이나 삼경에서 진다' },
  { hours: 2, depth: 0, win: [0, 0.2], winPlus2: [0, 0.1], note: '' },
  { hours: 10, depth: 0, win: [0.1, 0.6], winPlus2: [0, 0.25], note: '깊이 0 을 가끔 이긴다' },
  { hours: 30, depth: 5, win: [0.1, 0.6], winPlus2: [0, 0.25], note: '제 깊이를 가끔, +2 는 드물게' },
  { hours: 70, depth: 10, win: [0.1, 0.6], winPlus2: [0, 0.25], note: '제 깊이를 가끔, +2 는 드물게' },
  { hours: 130, depth: 15, win: [0.1, 0.6], winPlus2: [0, 0.25], note: '제 깊이를 가끔, +2 는 드물게' },
  { hours: 200, depth: 20, win: [0.03, 0.4], winPlus2: [0.03, 0.4], note: '깊이 20 은 어렵지만 된다' },
];

/** docs/plan/meta.md §0: 이긴 판, 깊이 0 이 55분쯤 (지도 · 고르기 · 장터를 다 넣은 판 전체) */
export const RUN_WIN_MINUTES = 55;
/**
 * 이긴 판의 싸움 시간(판의 시계 run.time 은 싸움 동안만 간다). 나머지는 지도 · 장 · 고르기 · 이야기.
 * 조율 4차에서 [35, 45] → [28, 42]: 싸움 30분 남짓에 지도 · 장 · 고르기 · 이야기를 더하면 이긴 판이 45–55분이다(설계서의 55분 안쪽).
 * 싸움을 체력으로 늘려 맞추지 않는다. 깊은 판이 깊이 몫(scaling.ts)으로 길어지는 것은 그 깊이의 값이다.
 */
export const RUN_COMBAT_MINUTES: [number, number] = [28, 42];
/** 여느 길목(섬멸) 하나를 그 경에 맞는 구성으로 걷는 데 드는 초 */
export const NODE_SECONDS: [number, number] = [60, 100];
