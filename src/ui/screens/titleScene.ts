/**
 * 제목 화면의 그림 한 장: 밤, 기와지붕 용마루 위의 장닭, 그 뒤에 아직 뜨지 않은 크고 붉은 해(알).
 * 싸움 화면과 같은 말씨로 그린다 — 평평한 면, 손으로 오린 가장자리, 그라데이션 없음.
 * 움직임은 느리다: 해가 숨 쉬고, 구름이 흐르고, 꼬리깃이 흔들리고, 깃털 하나가 떨어진다.
 */
import { hash01 } from '@/core/math';
import { P, alpha, mix } from '@/render/palette';
import { UI } from '../theme';

type G = CanvasRenderingContext2D;

interface Frame {
  w: number;
  h: number;
  /** 세로로 긴 화면인가 */
  tall: boolean;
  /** 용마루 한가운데의 높이 */
  ridgeY: number;
  /** 용마루의 중심 x 와 반 길이 */
  rcx: number;
  rhalf: number;
  /** 용마루 양 끝이 들리는 높이 */
  rise: number;
  /** 해의 중심과 반지름 */
  sx: number;
  sy: number;
  R: number;
  /** 닭이 서는 x, 닭의 키 */
  cx: number;
  S: number;
}

function frame(w: number, h: number): Frame {
  const tall = h > w * 1.05;
  const R = Math.min(h * 0.37, w * 0.44);
  const ridgeY = h * (tall ? 0.765 : 0.715);
  const rcx = w * (tall ? 0.5 : 0.31);
  const rhalf = w * (tall ? 0.78 : 0.42);
  const sx = w * (tall ? 0.4 : 0.335);
  return { w, h, tall, ridgeY, rcx, rhalf, rise: h * (tall ? 0.03 : 0.05), sx, sy: ridgeY + R * 0.4, R, cx: sx + R * 0.1, S: R * 0.56 };
}

/** 용마루의 높이. 가운데가 처지고 양 끝이 들린다 */
function ridge(f: Frame, x: number): number {
  const u = (x - f.rcx) / f.rhalf;
  return f.ridgeY - f.rise * u * u;
}

/** 손으로 오린 듯한 물결 가장자리를 가진 띠 (y0 아래를 채운다) */
function band(g: G, f: Frame, y0: number, amp: number, seed: number, drift: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, f.h);
  const step = Math.max(24, f.w / 48);
  for (let x = 0; x <= f.w + step; x += step) {
    const k = (x + drift) / f.w;
    const y = y0 + Math.sin(k * 5.1 + seed) * amp + Math.sin(k * 13.7 + seed * 2.3) * amp * 0.45 + (hash01(Math.floor((x + drift) / step) + seed * 91) - 0.5) * amp * 0.5;
    g.lineTo(x, y);
  }
  g.lineTo(f.w, f.h);
  g.closePath();
  g.fill();
}

/** 알꼴: 위가 조금 뾰족하다 */
function eggPath(g: G, x: number, y: number, r: number): void {
  g.beginPath();
  g.ellipse(x, y, r, r * 1.2, 0, Math.PI, Math.PI * 2);
  g.ellipse(x, y, r, r * 0.96, 0, 0, Math.PI);
  g.closePath();
}

function stars(g: G, f: Frame, t: number): void {
  const n = f.tall ? 34 : 54;
  for (let i = 0; i < n; i++) {
    const x = hash01(i * 3 + 1) * f.w;
    const y = hash01(i * 3 + 2) ** 1.6 * f.ridgeY * 0.82;
    // 해 둘레에는 별이 보이지 않는다
    if (Math.hypot(x - f.sx, y - (f.sy - f.R * 0.5)) < f.R * 1.25) continue;
    const big = hash01(i * 3 + 3) > 0.82;
    const tw = 0.55 + 0.3 * Math.sin(t * (0.3 + hash01(i + 40) * 0.5) + i);
    g.fillStyle = alpha(P.paper, (big ? 0.75 : 0.45) * tw);
    const r = (big ? 1.5 : 0.9) * Math.max(1, f.h / 720);
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

/** 길게 누운 구름 한 줄. 민화의 구름처럼 양 끝이 말린다 */
function cloud(g: G, x: number, y: number, len: number, thick: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y);
  g.bezierCurveTo(x + len * 0.2, y - thick * 0.9, x + len * 0.42, y - thick * 0.2, x + len * 0.6, y - thick * 0.55);
  g.bezierCurveTo(x + len * 0.8, y - thick * 0.95, x + len * 0.96, y - thick * 0.3, x + len, y);
  g.bezierCurveTo(x + len * 0.9, y + thick * 0.5, x + len * 0.7, y + thick * 0.15, x + len * 0.52, y + thick * 0.45);
  g.bezierCurveTo(x + len * 0.3, y + thick * 0.8, x + len * 0.1, y + thick * 0.4, x, y);
  g.fill();
}

function sun(g: G, f: Frame, t: number): void {
  const breath = Math.sin(t * 0.62);
  const r = f.R * (1 + breath * 0.007);
  // 번지는 빛 대신 평평한 띠 두 겹
  g.fillStyle = UI.sunHalo;
  eggPath(g, f.sx, f.sy, r * (1.2 + breath * 0.012));
  g.fill();
  g.fillStyle = mix(UI.sunHalo, UI.sunEgg, 0.45);
  eggPath(g, f.sx, f.sy, r * 1.085);
  g.fill();
  g.fillStyle = UI.sunEgg;
  eggPath(g, f.sx, f.sy, r);
  g.fill();
  // 그림자 면 하나: 속이 조금 더 뜨겁다
  g.fillStyle = UI.sunEggCore;
  eggPath(g, f.sx - r * 0.04, f.sy + r * 0.2, r * (0.74 + breath * 0.012));
  g.fill();
}

function roof(g: G, f: Frame): void {
  const xl = f.rcx - f.rhalf;
  const xr = f.rcx + f.rhalf;
  const cap = f.h * 0.026;
  const step = Math.max(8, f.w / 80);

  // 지붕면: 용마루에서 화면 아래까지. 오른쪽은 내림마루를 따라 흘러내린다
  g.fillStyle = P.black;
  g.beginPath();
  g.moveTo(xl - f.w * 0.3, f.h);
  for (let x = xl; x <= xr; x += step) g.lineTo(x, ridge(f, x));
  g.lineTo(xr, ridge(f, xr));
  g.quadraticCurveTo(xr + f.w * 0.07, f.ridgeY + (f.h - f.ridgeY) * 0.62, xr + f.w * 0.3, f.h * 1.02);
  g.closePath();
  g.fill();

  // 기왓골: 달빛을 받은 가는 줄. 아래로 갈수록 벌어진다
  g.strokeStyle = mix(P.black, P.indigo, 0.55);
  g.lineWidth = Math.max(1, f.h / 520);
  const rows = f.tall ? 15 : 26;
  for (let i = 1; i < rows; i++) {
    const x0 = xl + ((xr - xl) * i) / rows;
    const y0 = ridge(f, x0) + cap * 1.5;
    const spread = (x0 - f.rcx) * 0.34;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(x0 + spread * 0.3, (y0 + f.h) / 2, x0 + spread, f.h);
    g.stroke();
  }

  // 용마루: 굵은 먹 한 줄, 그 아래 적새의 가는 줄
  g.strokeStyle = P.black;
  g.lineCap = 'butt';
  g.lineWidth = cap;
  g.beginPath();
  for (let x = xl; x <= xr + 1; x += step) {
    const y = ridge(f, x) - cap * 0.2;
    if (x === xl) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  g.strokeStyle = mix(P.black, P.indigo, 0.7);
  g.lineWidth = Math.max(1, f.h / 420);
  g.beginPath();
  for (let x = xl; x <= xr + 1; x += step) {
    const y = ridge(f, x) + cap * 0.75;
    if (x === xl) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();

  // 용마루 끝의 망새: 치켜든 부리 꼴
  for (const dir of [1, -1]) {
    const ex = dir > 0 ? xr : xl;
    const ey = ridge(f, ex);
    const u = f.h * 0.012;
    g.fillStyle = P.black;
    g.beginPath();
    g.moveTo(ex - dir * u * 3.2, ey + cap * 0.4);
    g.lineTo(ex - dir * u * 3.2, ey - cap * 0.75);
    g.quadraticCurveTo(ex + dir * u * 0.6, ey - cap * 0.9, ex + dir * u * 2.6, ey - u * 5.4);
    g.quadraticCurveTo(ex + dir * u * 3.4, ey - u * 1.6, ex + dir * u * 2.2, ey + cap * 0.9);
    g.closePath();
    g.fill();
  }
}

/** 낫 모양 꼬리깃 하나: 밑동에서 끝까지 휘어 나가는 초승달 */
function sickle(g: G, bx: number, by: number, tx: number, ty: number, bulge: number, width: number): void {
  const mx = (bx + tx) / 2;
  const my = (by + ty) / 2;
  const dx = tx - bx;
  const dy = ty - by;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  g.beginPath();
  g.moveTo(bx, by);
  g.quadraticCurveTo(mx + nx * (bulge + width), my + ny * (bulge + width), tx, ty);
  g.quadraticCurveTo(mx + nx * (bulge - width), my + ny * (bulge - width), bx, by);
  g.fill();
}

function rooster(g: G, f: Frame, t: number): void {
  const u = f.S / 100;
  const fx = f.cx;
  const fy = ridge(f, fx) - f.h * 0.024;
  const breathe = Math.sin(t * 0.9) * 0.6;
  g.save();
  g.translate(fx, fy);
  g.scale(u, u);
  g.fillStyle = P.black;
  g.strokeStyle = P.black;
  g.lineCap = 'round';
  g.lineJoin = 'round';

  // 다리와 발
  g.lineWidth = 3.4;
  for (const [hipX, footX] of [
    [-5, -6],
    [7, 9],
  ] as const) {
    g.beginPath();
    g.moveTo(hipX, -32);
    g.lineTo(footX, -1);
    g.moveTo(footX - 5, 0);
    g.lineTo(footX + 10, 0);
    g.stroke();
  }
  // 며느리발톱
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(-6, -12);
  g.lineTo(-11, -9);
  g.stroke();

  // 꼬리: 낫깃 다섯. 밑동을 축으로 아주 느리게 흔들린다
  g.save();
  g.translate(-17, -56);
  g.rotate(Math.sin(t * 0.55) * 0.035);
  sickle(g, 0, 0, -44, -52, 20, 5.5);
  sickle(g, 0, 2, -56, -34, 19, 5.5);
  sickle(g, 0, 4, -60, -10, 16, 5);
  sickle(g, 1, 6, -52, 14, 11, 4.4);
  sickle(g, 2, -2, -28, -58, 14, 4.6);
  g.restore();

  // 몸: 달걀꼴 하나. 가슴을 내민다
  g.beginPath();
  g.ellipse(0, -48 - breathe * 0.4, 25, 19.5 + breathe * 0.3, -0.42, 0, Math.PI * 2);
  g.fill();
  // 등에서 꼬리로 흘러내리는 안장깃
  g.beginPath();
  g.moveTo(-6, -64);
  g.quadraticCurveTo(-24, -66, -30, -44);
  g.quadraticCurveTo(-18, -50, -6, -46);
  g.fill();

  // 목: 갈기깃이 뒤로 들쭉날쭉하다
  g.beginPath();
  g.moveTo(8, -50);
  g.lineTo(26, -60);
  g.quadraticCurveTo(31, -76, 29, -90);
  g.lineTo(15, -92);
  g.lineTo(12, -82);
  g.lineTo(7, -84);
  g.lineTo(7, -74);
  g.lineTo(1, -75);
  g.lineTo(3, -66);
  g.lineTo(-3, -65);
  g.closePath();
  g.fill();

  // 머리: 원 하나
  g.beginPath();
  g.arc(23, -92, 8.6, 0, Math.PI * 2);
  g.fill();
  // 볏: 톱니 넷
  g.beginPath();
  g.moveTo(14.5, -94);
  g.lineTo(13, -105);
  g.lineTo(18, -101);
  g.lineTo(19.5, -110.5);
  g.lineTo(24, -103);
  g.lineTo(27.5, -109);
  g.lineTo(29, -101);
  g.lineTo(33.5, -102.5);
  g.lineTo(31, -94);
  g.closePath();
  g.fill();
  // 부리: 다물었다. 아직 울지 않았다
  g.beginPath();
  g.moveTo(29.5, -95.5);
  g.lineTo(43, -90.5);
  g.lineTo(30, -87.5);
  g.closePath();
  g.fill();
  // 멱
  g.beginPath();
  g.ellipse(29.5, -80.5, 3, 6.2, 0.12, 0, Math.PI * 2);
  g.fill();

  // 눈: 누런 점 하나. 이쪽을 보고 있다
  g.fillStyle = P.dawn;
  g.beginPath();
  g.arc(25.6, -93.4, 1.25, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** 떨어지는 깃털 하나 */
function feather(g: G, f: Frame, t: number, i: number): void {
  const period = 23 + i * 9;
  const p = ((t + i * 11.3 + 6) % period) / period;
  const baseX = f.w * (i === 0 ? (f.tall ? 0.22 : 0.56) : f.tall ? 0.7 : 0.16);
  const x = baseX + Math.sin(p * Math.PI * 5 + i) * f.w * 0.035 - p * f.w * 0.05;
  const y = -f.h * 0.05 + p * (f.ridgeY + f.h * 0.04);
  const rot = Math.sin(p * Math.PI * 5 + i + 1.2) * 0.75 + 0.5;
  const len = f.h * 0.036;
  // 지붕에 닿기 전에 흐려진다
  const fade = Math.min(1, p * 8) * Math.min(1, (1 - p) * 5);
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.globalAlpha = fade;
  g.fillStyle = P.henWhite;
  g.beginPath();
  g.moveTo(-len * 0.5, 0);
  g.quadraticCurveTo(-len * 0.1, -len * 0.3, len * 0.5, -len * 0.04);
  g.quadraticCurveTo(len * 0.1, len * 0.28, -len * 0.5, 0);
  g.fill();
  g.strokeStyle = P.ashDark;
  g.lineWidth = Math.max(1, len * 0.045);
  g.beginPath();
  g.moveTo(-len * 0.62, len * 0.02);
  g.lineTo(len * 0.44, -len * 0.03);
  g.stroke();
  g.restore();
}

/** 제목 그림을 그린다. t = 흐른 시간(초). 움직임을 줄인 기기에서는 t = 0 한 장만 그린다. */
export function drawTitleScene(g: G, w: number, h: number, t: number): void {
  const f = frame(w, h);
  g.fillStyle = P.night;
  g.fillRect(0, 0, w, h);

  stars(g, f, t);
  band(g, f, f.ridgeY - f.R * 1.06, h * 0.012, 1.7, t * 1.6, UI.skyBand);
  sun(g, f, t);
  // 해 앞을 가로지르는 구름 두 줄
  const drift = (t * 2.2) % (w * 1.6);
  cloud(g, f.sx - f.R * 1.5 + drift * 0.25, f.sy - f.R * 0.86, f.R * 1.5, f.R * 0.075, UI.skyBand);
  cloud(g, f.sx + f.R * 0.1 - drift * 0.18, f.sy - f.R * 0.56, f.R * 1.25, f.R * 0.06, mix(UI.skyBand, UI.sunHalo, 0.5));
  // 땅안개: 해의 밑동을 덮는다
  band(g, f, f.ridgeY - f.R * 0.2, h * 0.009, 4.2, -t * 2.4, UI.skyLow);

  roof(g, f);
  rooster(g, f, t);
  feather(g, f, t, 0);
  feather(g, f, t, 1);
}
