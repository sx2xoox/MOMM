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
  titleY: number;
  titleSize: number;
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
    nameX: 0, nameY: 0, nameSize: 12, titleY: 0, titleSize: 10, titleInline: false, sealX: 0, sealY: 0, sealSize: 20,
    tickY: 0, tickSize: 8, barkY: 0, barkSize: 12,
  };
}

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
  // 글자 크기에는 아랫한이 있어서, 자리는 글자 크기로 잰다 (nameY·titleY 는 글줄의 가운데)
  G.nameSize = Math.max(13, 17.5 * s);
  G.nameY = G.py - 0.5 * G.nameSize;
  // 호칭은 12px 아래로 내리지 않는다 (그보다 작으면 받침이 테두리에 묻힌다)
  G.titleSize = Math.max(12, 9.5 * s);
  G.titleY = G.nameY - 0.5 * G.nameSize - 0.45 * G.titleSize;
  // 글자 윗선이 칸 위로 2px 넘게 나가면 (작은 화면에서 글씨 아랫한 때문에) 이름 옆으로 옮긴다
  G.titleInline = G.titleY - 0.44 * G.titleSize < r.y - 2;
  if (G.titleInline) G.titleY = G.nameY + 0.12 * G.nameSize;
  // 단계 인장은 획의 발치와 종이 아랫자락에 걸쳐 찍는다 (두 장에 걸쳐 찍는 騎縫印처럼).
  // 숫자 획(一 二 三)의 너비가 1280 화면(s = 1)에서 12px 넘게 (인장 너비의 0.72 → 인장 17px).
  // 칸이 아주 작아도 11px 아래로는 내리지 않는다 (그보다 작으면 숫자가 읽히지 않는다)
  G.tickSize = Math.max(11, Math.min(17, 18 * s), 13 * s);
  G.tickY = Math.min(G.py + G.ph - 0.5 * s, r.y + r.h - 0.6 * G.tickSize);
  G.barkSize = Math.max(11, 12 * s);
  G.barkY = r.y + r.h + 7.5 * s;
  return true;
}
