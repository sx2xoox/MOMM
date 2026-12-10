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
    nameX: 0, nameY: 0, nameSize: 12, titleY: 0, titleSize: 10, sealX: 0, sealY: 0, sealSize: 20,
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
  G.sh = 14.8 * s;
  G.sy = G.py + (G.ph - G.sh) * 0.5;
  G.nameX = r.x + 6 * s;
  G.nameSize = Math.max(13, 17.5 * s);
  G.nameY = r.y + 17.5 * s;
  G.titleSize = Math.max(10, 9.5 * s);
  G.titleY = r.y + 4.5 * s;
  G.tickSize = Math.max(7, 8.6 * s);
  G.tickY = G.py + G.ph + 2.2 * s;
  G.barkSize = Math.max(11, 12 * s);
  G.barkY = r.y + r.h + 7.5 * s;
  return true;
}
