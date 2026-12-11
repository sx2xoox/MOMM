/**
 * 부적의 자리 셈. HUD 가 비워 준 칸(rect, 높이 60u — 좁은 화면 48u) 안에 위에서부터
 * 호칭 줄 · 이름 · 종이띠(획과 인장) · 단계 인장이 들어간다. 한 줄 대사는 칸 아래로 내려쓴다.
 * 치수는 전부 s(칸 높이 / 60) 의 배수다.
 */
import type { Rect } from '../layout';

export interface Geo {
  /** 설계 단위 하나의 CSS 픽셀 수 */
  s: number;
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
    s: 1, x: 0, y: 0, w: 0, h: 0, px: 0, py: 0, pw: 0, ph: 0, sx0: 0, sx1: 0, L: 1, sy: 0, sh: 1,
    nameX: 0, nameY: 0, nameSize: 12, nameOut: 2, titleY: 0, titleSize: 10, titleOut: 1, titleInline: false, sealX: 0, sealY: 0, sealSize: 20,
    tickY: 0, tickSize: 8, barkY: 0, barkSize: 12,
  };
}

/**
 * 글자가 눈높이 가운데(글줄 위 크기의 0.36)에서 위아래로 차지하는 몫 (크기에 곱한다).
 * 시연장에서 measureText 로 잰 값에 기기 픽셀 반올림만큼 얹었다:
 * 표제 글꼴(이름, 900) 위 0.47~0.49 · 아래 0.47~0.48, 읽는 글꼴(호칭, 700) 위 0.53~0.57 · 아래 0.50~0.53
 */
export const GLYPH = { displayUp: 0.49, displayDown: 0.48, readUp: 0.57, readDown: 0.53 } as const;

/** 칸이 바뀌었을 때만 다시 셈한다. 바뀌었으면 true */
export function layoutGeo(G: Geo, r: Rect): boolean {
  if (G.x === r.x && G.y === r.y && G.w === r.w && G.h === r.h) return false;
  const s = r.h / 60;
  G.s = s;
  G.x = r.x;
  G.y = r.y;
  G.w = r.w;
  G.h = r.h;
  G.px = r.x;
  G.pw = r.w;
  G.py = r.y + 27 * s;
  G.ph = 22.5 * s;
  G.sealSize = 28 * s;
  G.sealX = r.x + r.w - 19 * s;
  G.sealY = G.py + G.ph * 0.5 - 0.5 * s;
  G.sx0 = r.x + 11 * s;
  G.sx1 = G.sealX - G.sealSize * 0.5 - 7 * s;
  G.L = Math.max(40, G.sx1 - G.sx0);
  // 획은 괘선 바로 안쪽까지 차게 (머리의 불룩한 배는 아래 괘선을 넘는다)
  G.sh = 16 * s;
  G.sy = G.py + (G.ph - G.sh) * 0.5;
  G.nameX = r.x + 6 * s;
  // nameY·titleY 는 글줄의 눈높이 가운데 (TextPainter 의 oy). 글자가 그 위아래로 차지하는 몫은 GLYPH 에 재어 두었다
  G.nameSize = Math.max(13, 17.5 * s);
  // 호칭은 12px 아래로 내리지 않는다 (그보다 작으면 받침이 테두리에 묻힌다)
  G.titleSize = Math.max(12, 9.5 * s);
  // drawNames 의 테두리 굵기와 같은 셈 (기기 배율 1 일 때가 CSS 로 가장 굵다)
  G.nameOut = Math.max(2, Math.round(0.14 * Math.round(G.nameSize)));
  G.titleOut = Math.max(1, Math.round(0.1 * Math.round(G.titleSize)));
  // 호칭의 받침(과 그 테두리)이 이름의 글자 위에 닿지 않게 띄운다. 이름 테두리의 바깥 8할까지는 걸쳐도 된다
  // (호칭을 이름 뒤에 그리므로 받침이 이름 테두리 위에 그대로 보인다)
  const gapT = GLYPH.displayUp * G.nameSize + 0.2 * G.nameOut + G.titleOut + GLYPH.readDown * G.titleSize;
  let nameY = G.py - 0.5 * G.nameSize;
  let titleY = nameY - gapT;
  // 호칭 윗선은 칸 위로 4.5u 까지 나가도 된다. 그래도 모자라면 이름을 내려 종이 윗자락에 걸쳐 쓴다
  const top = titleY - GLYPH.readUp * G.titleSize - G.titleOut;
  const drop = Math.max(0, r.y - 4.5 * s - top);
  // 이름을 3.2u 넘게 내리면 획 머리를 덮는다: 그때는 호칭을 이름 오른쪽에 붙여 쓴다 (낮은 칸)
  G.titleInline = drop > 3.2 * s;
  if (G.titleInline) {
    titleY = nameY + 0.12 * G.nameSize;
  } else {
    nameY += drop;
    titleY += drop;
  }
  G.nameY = nameY;
  G.titleY = titleY;
  // 단계 인장은 획의 발치와 종이 아랫자락에 걸쳐 찍는다 (두 장에 걸쳐 찍는 騎縫印처럼).
  // 칠해 본 숫자 획(一 二 三, bake.numeralShape)의 너비가 1280 화면(s = 1)에서 12px 넘게 → 인장 17px.
  // 칸이 아주 작아도 11px 아래로는 내리지 않는다 (그보다 작으면 숫자가 읽히지 않는다)
  G.tickSize = Math.max(11, Math.min(17, 18 * s), 13 * s);
  G.tickY = Math.min(G.py + G.ph - 0.5 * s, r.y + r.h - 0.6 * G.tickSize);
  G.barkSize = Math.max(11, 12 * s);
  G.barkY = r.y + r.h + 7.5 * s;
  return true;
}
