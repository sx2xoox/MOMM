/**
 * 부적의 자리 셈. HUD 가 비워 준 칸(rect, 높이 72u — 좁은 화면 58u) 안에 위에서부터
 * 호칭 줄 · 이름 · 종이띠(획과 인장) · 단계 인장이 들어간다. 한 줄 대사는 칸 아래로 내려쓴다.
 *
 * 단위가 둘이다.
 *  - u (칸 높이 / 72): 자리와 글자. 1280×720 에서 1px.
 *  - s (획 굵기 / 16): 그림. 획 · 종이 결 · 불씨 · 재 · 노끈 같은 것의 굵기와 크기는 전부 s 의 배수다
 *    (획이 굵어지면 타는 끝과 날리는 것도 함께 커진다). 1280×720 에서 획이 27px, s ≈ 1.69.
 */
import type { Rect } from '../layout';

/** 칸의 설계 높이 (u). layout.ts 의 BOSS_BAR_H 와 같다 */
export const GEO_H = 72;
/** 획의 굵기 (u). 1280×720 에서 27px — 화면 한가운데를 보며 싸우면서도 곁눈으로 읽힌다 */
export const STROKE_U = 27;

export interface Geo {
  /** 그림 단위 하나의 CSS 픽셀 수 (획 굵기 / 16) */
  s: number;
  /** 자리 단위 하나의 CSS 픽셀 수 (칸 높이 / 72) */
  u: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 종이띠 */
  px: number;
  py: number;
  pw: number;
  ph: number;
  /** 획 (체력 1 일 때의 왼쪽·오른쪽 끝) */
  sx0: number;
  sx1: number;
  L: number;
  /** 획이 지나가는 띠 (위·높이) */
  sy: number;
  sh: number;
  nameX: number;
  nameY: number;
  nameSize: number;
  /** 이름·호칭 글자의 먹 테두리 굵기 (CSS px, 기기 배율 1 에서: 가장 굵다) */
  nameOut: number;
  titleY: number;
  titleSize: number;
  titleOut: number;
  /** 칸이 낮아 호칭을 이름 위에 둘 수 없으면 이름 오른쪽에 붙여 쓴다 */
  titleInline: boolean;
  /** 이름 쪽지의 위 끝 (쪽지는 여기서 종이띠 윗변 py 까지 보이고, 그 아래는 종이띠 밑으로 든다) */
  tabY0: number;
  sealX: number;
  sealY: number;
  sealSize: number;
  tickY: number;
  tickSize: number;
  barkY: number;
  barkSize: number;
}

export function emptyGeo(): Geo {
  return {
    s: 1, u: 1, x: 0, y: 0, w: 0, h: 0, px: 0, py: 0, pw: 0, ph: 0, sx0: 0, sx1: 0, L: 1, sy: 0, sh: 1,
    nameX: 0, nameY: 0, nameSize: 12, nameOut: 2, titleY: 0, titleSize: 10, titleOut: 1, titleInline: false, tabY0: 0, sealX: 0, sealY: 0, sealSize: 20,
    tickY: 0, tickSize: 8, barkY: 0, barkSize: 12,
  };
}

/**
 * 글자가 눈높이 가운데(글줄 위 크기의 0.36)에서 위아래로 차지하는 몫 (크기에 곱한다).
 * 시연장에서 measureText 로 잰 값에 기기 픽셀 반올림만큼 얹었다:
 * 표제 글꼴(이름, 900) 위 0.47~0.49 · 아래 0.47~0.48, 읽는 글꼴(호칭, 700) 위 0.53~0.57 · 아래 0.50~0.53
 */
export const GLYPH = { displayUp: 0.49, displayDown: 0.48, readUp: 0.57, readDown: 0.53 } as const;

/**
 * 이름 글자의 아래 끝과 종이띠 윗변 사이 (u). 이름은 부적의 먹(획과 같은 붉은 먹이 많다)으로 쓰므로, 받침이 종이띠의
 * 테두리나 획의 머리에 닿으면 받침이 잘려 보인다(새벽잡이 · 가마솥 · 반반 · 흰닭). 이름 쪽지 안에서 이만큼 띄운다
 */
export const NAME_CLEAR = 1.6;
/** 이름 쪽지의 위 끝이 이름 글자 위로 남기는 여백 (u) */
export const TAB_HEAD = 2.6;
/** 호칭 윗선이 칸 위로 나가도 되는 만큼 (u). 칸 위의 여백(r.y)을 넘지는 않는다(화면 밖으로 나가지 않는다) */
export const TITLE_ROOM = 8.5;

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * 이름 쪽지의 보이는 네모(종이띠 윗변까지)와 그 안에 쓰는 이름 글자의 네모. textW = 이름 글의 너비(CSS px),
 * extraW = 낮은 칸에서 이름 오른쪽에 붙여 쓰는 호칭까지의 너비(없으면 0). drawTab 과 시험이 같은 셈을 쓴다
 */
export function nameTab(G: Readonly<Geo>, textW: number, extraW: number, tab: Box, glyph: Box): void {
  const u = G.u;
  glyph.x0 = G.nameX;
  glyph.x1 = G.nameX + textW;
  glyph.y0 = G.nameY - GLYPH.displayUp * G.nameSize;
  glyph.y1 = G.nameY + GLYPH.displayDown * G.nameSize;
  tab.x0 = G.nameX - 5 * u;
  tab.x1 = glyph.x1 + extraW + 5.5 * u;
  tab.y0 = G.tabY0;
  tab.y1 = G.py;
}

/** 칸이 바뀌었을 때만 다시 셈한다. 바뀌었으면 true */
export function layoutGeo(G: Geo, r: Rect): boolean {
  if (G.x === r.x && G.y === r.y && G.w === r.w && G.h === r.h) return false;
  const u = r.h / GEO_H;
  G.u = u;
  G.x = r.x;
  G.y = r.y;
  G.w = r.w;
  G.h = r.h;
  G.px = r.x;
  G.pw = r.w;
  G.py = r.y + 28 * u;
  G.ph = 35 * u;
  // 획은 괘선 바로 안쪽까지 차게 (머리의 불룩한 배는 아래 괘선을 넘는다)
  G.sh = STROKE_U * u;
  G.s = G.sh / 16;
  G.sy = G.py + (G.ph - G.sh) * 0.5;
  // 인장은 종이보다 조금 커서 위아래로 2u 씩 넘는다
  G.sealSize = 39 * u;
  G.sealX = r.x + r.w - G.sealSize * 0.5 - 3 * u;
  G.sealY = G.py + G.ph * 0.5 - 0.5 * u;
  G.sx0 = r.x + 12 * u;
  G.sx1 = G.sealX - G.sealSize * 0.5 - 7 * u;
  G.L = Math.max(40, G.sx1 - G.sx0);
  G.nameX = r.x + 6 * u;
  // nameY·titleY 는 글줄의 눈높이 가운데 (TextPainter 의 oy). 글자가 그 위아래로 차지하는 몫은 GLYPH 에 재어 두었다
  G.nameSize = Math.max(13, 19 * u);
  // 호칭은 12px 아래로 내리지 않는다 (그보다 작으면 받침이 테두리에 묻힌다)
  G.titleSize = Math.max(12, 10 * u);
  // drawNames 의 테두리 굵기와 같은 셈 (기기 배율 1 일 때가 CSS 로 가장 굵다)
  G.nameOut = Math.max(2, Math.round(0.14 * Math.round(G.nameSize)));
  G.titleOut = Math.max(1, Math.round(0.1 * Math.round(G.titleSize)));
  // 호칭의 받침(과 그 테두리)이 이름의 글자 위에 닿지 않게 띄운다. 이름 테두리의 바깥 8할까지는 걸쳐도 된다
  // (호칭을 이름 뒤에 그리므로 받침이 이름 테두리 위에 그대로 보인다)
  const gapT = GLYPH.displayUp * G.nameSize + 0.2 * G.nameOut + G.titleOut + GLYPH.readDown * G.titleSize;
  // 이름은 쪽지 안에, 받침까지 종이띠 윗변 위로 (NAME_CLEAR 만큼 띄운다)
  const nameY = G.py - NAME_CLEAR * u - GLYPH.displayDown * G.nameSize;
  let titleY = nameY - gapT;
  // 호칭 윗선은 칸 위로 TITLE_ROOM 까지 나가도 된다(화면 위 끝은 넘지 않는다). 모자라면 이름을 내리지 않고
  // (내리면 받침이 종이띠에 묻힌다) 호칭을 이름 오른쪽에 붙여 쓴다 (낮은 칸)
  const top = titleY - GLYPH.readUp * G.titleSize - G.titleOut;
  const room = Math.max(0, Math.min(TITLE_ROOM * u, r.y));
  G.titleInline = top < r.y - room - 1e-6;
  if (G.titleInline) titleY = nameY + 0.12 * G.nameSize;
  G.nameY = nameY;
  G.titleY = titleY;
  G.tabY0 = nameY - GLYPH.displayUp * G.nameSize - TAB_HEAD * u;
  // 단계 인장은 종이 아랫자락에 걸쳐 찍는다 (두 장에 걸쳐 찍는 騎縫印처럼: 4할은 종이 위, 6할은 종이 밖).
  // 1280 화면(u = 1)에서 24px: 숫자 획(一 二 三, bake.numeralShape)이 16px 남짓 — 싸우면서 곁눈으로 읽힌다.
  // 칸이 아주 작아도 13px 아래로는 내리지 않는다 (그보다 작으면 숫자가 읽히지 않는다)
  G.tickSize = Math.max(13, 24 * u);
  G.tickY = G.py + G.ph + 0.1 * G.tickSize;
  G.barkSize = Math.max(11, 12.5 * u);
  // 한 줄 대사는 인장 아래로 (칸 아래 18u 안: 글자가 11px 아래로 줄지 않는 작은 배율에서는 인장 쪽으로 당긴다)
  G.barkY = r.y + r.h + Math.min(10.5 * u, 18 * u - 0.6 * G.barkSize);
  return true;
}

/** 단계 인장의 꼴 */
export const SEAL_PIP = 0;
export const SEAL_FULL = 1;
export const SEAL_GONE = 2;

const slotOrder = new Int8Array(8);

/**
 * 단계 인장마다 지금 무엇을 찍어 둘지. 인장은 늘 제 경계 자리(xs)에 선다 — 비켜 세우면 획 끝이 인장에 닿았는데도
 * 단계가 넘어가지 않아 거짓말이 된다. 대신 먼저 넘을 경계(오른쪽)부터 차례로 보며:
 *  - gone[i] 이 참이면 SEAL_GONE (갈라져 떨어져 나갔다: 자국만 남고 아무것도 가리지 않는다)
 *  - 오른쪽에 아직 남은 인장과 gap 보다 가까우면 SEAL_PIP (작은 표만. 앞선 인장이 갈라지고 나면 그 자리에 찍힌다)
 *  - 아니면 SEAL_FULL
 * 가짜 봉황의 0.08 · 0.06 · 0.05 는 一 만 찍혀 있다가 갈라지면 二 가, 그다음 三 이 제자리에 찍힌다. 할당 없음
 */
export function sealSlots(xs: ArrayLike<number>, n: number, gap: number, gone: ArrayLike<boolean>, out: Int8Array | number[]): void {
  const m = Math.min(n, 8);
  for (let i = 0; i < m; i++) {
    // 오른쪽(큰 x)부터
    let j = i;
    while (j > 0 && xs[slotOrder[j - 1]!]! < xs[i]!) {
      slotOrder[j] = slotOrder[j - 1]!;
      j--;
    }
    slotOrder[j] = i;
  }
  let last = Infinity;
  for (let k = 0; k < m; k++) {
    const i = slotOrder[k]!;
    if (gone[i]) {
      out[i] = SEAL_GONE;
    } else if (last - xs[i]! < gap) {
      out[i] = SEAL_PIP;
    } else {
      out[i] = SEAL_FULL;
      last = xs[i]!;
    }
  }
}
