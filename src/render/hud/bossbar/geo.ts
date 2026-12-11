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
  let nameY = G.py - 0.5 * G.nameSize;
  let titleY = nameY - gapT;
  // 호칭 윗선은 칸 위로 4.5u 까지 나가도 된다. 그래도 모자라면 이름을 내려 종이 윗자락에 걸쳐 쓴다
  const top = titleY - GLYPH.readUp * G.titleSize - G.titleOut;
  const drop = Math.max(0, r.y - 4.5 * u - top);
  // 이름을 3.2u 넘게 내리면 획 머리를 덮는다: 그때는 호칭을 이름 오른쪽에 붙여 쓴다 (낮은 칸)
  G.titleInline = drop > 3.2 * u;
  if (G.titleInline) {
    titleY = nameY + 0.12 * G.nameSize;
  } else {
    nameY += drop;
    titleY += drop;
  }
  G.nameY = nameY;
  G.titleY = titleY;
  // 단계 인장은 획의 발치와 종이 아랫자락에 걸쳐 찍는다 (두 장에 걸쳐 찍는 騎縫印처럼).
  // 칠해 본 숫자 획(一 二 三, bake.numeralShape)의 너비가 1280 화면(u = 1)에서 12px 넘게 → 인장 18px.
  // 칸이 아주 작아도 11px 아래로는 내리지 않는다 (그보다 작으면 숫자가 읽히지 않는다)
  G.tickSize = Math.max(11, Math.min(18, 18 * u), 13 * u);
  G.tickY = Math.min(G.py + G.ph - 0.5 * u, r.y + r.h - 0.6 * G.tickSize);
  G.barkSize = Math.max(11, 12.5 * u);
  G.barkY = r.y + r.h + 7.5 * u;
  return true;
}

const spreadOrder = new Int8Array(8);
const spreadStart = new Int8Array(8);
const spreadCount = new Int8Array(8);
const spreadSum = new Float64Array(8);

/**
 * 단계 인장을 찍을 자리. 경계 자리 xs[0..n) 에 찍되, 둘이 gap 보다 가까우면 서로 비켜 나란히 선다
 * (몰린 무리는 그 경계들의 가운데에 gap 간격으로). 무리는 lo..hi 안으로 민다. 차례(왼쪽·오른쪽)는 바뀌지 않는다.
 * 경계가 한쪽 끝에 몰린 우두머리(가짜 봉황의 0.08 · 0.06 · 0.05)도 인장이 겹치지 않고 하나하나 갈라진다. 할당 없음
 */
export function spreadTicks(xs: ArrayLike<number>, n: number, gap: number, lo: number, hi: number, out: Float64Array | number[]): void {
  const m = Math.min(n, 8);
  // 왼쪽부터의 차례 (넣어 고르기: 넷 남짓)
  for (let i = 0; i < m; i++) {
    let j = i;
    while (j > 0 && xs[spreadOrder[j - 1]!]! > xs[i]!) {
      spreadOrder[j] = spreadOrder[j - 1]!;
      j--;
    }
    spreadOrder[j] = i;
  }
  let nc = 0;
  for (let k = 0; k < m; k++) {
    spreadStart[nc] = k;
    spreadCount[nc] = 1;
    spreadSum[nc] = xs[spreadOrder[k]!]!;
    nc++;
    // 바로 왼쪽 무리와 gap 보다 가까우면 합친다 (합친 무리가 또 왼쪽과 닿으면 거듭)
    while (nc > 1) {
      const a = nc - 2;
      const b = nc - 1;
      const ca = spreadSum[a]! / spreadCount[a]!;
      const cb = spreadSum[b]! / spreadCount[b]!;
      const ra = ca + ((spreadCount[a]! - 1) * gap) / 2;
      const lb = cb - ((spreadCount[b]! - 1) * gap) / 2;
      if (lb - ra >= gap) break;
      spreadCount[a] = spreadCount[a]! + spreadCount[b]!;
      spreadSum[a] = spreadSum[a]! + spreadSum[b]!;
      nc--;
    }
  }
  for (let c = 0; c < nc; c++) {
    const cnt = spreadCount[c]!;
    const span = (cnt - 1) * gap;
    let first = spreadSum[c]! / cnt - span / 2;
    if (first + span > hi) first = hi - span;
    if (first < lo) first = lo;
    for (let k = 0; k < cnt; k++) out[spreadOrder[spreadStart[c]! + k]!] = first + k * gap;
  }
  // 끝으로 밀린 무리가 이웃 무리에 닿았으면 오른쪽으로 한 번, 넘쳤으면 hi 에서 왼쪽으로 한 번 더 민다
  for (let k = 1; k < m; k++) {
    const a = out[spreadOrder[k - 1]!]!;
    if (out[spreadOrder[k]!]! < a + gap) out[spreadOrder[k]!] = a + gap;
  }
  if (m > 0 && out[spreadOrder[m - 1]!]! > hi) {
    out[spreadOrder[m - 1]!] = hi;
    for (let k = m - 2; k >= 0; k--) {
      const b = out[spreadOrder[k + 1]!]!;
      if (out[spreadOrder[k]!]! > b - gap) out[spreadOrder[k]!] = Math.max(lo, b - gap);
    }
  }
}
