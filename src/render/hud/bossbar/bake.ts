/**
 * 부적을 미리 굽는다. 칸 크기·기기 배율·생김새(skin)가 바뀔 때만 다시 굽는다 — 프레임마다는 찍기만 한다.
 *
 *  종이  : 결이 있는 누런 띠. 양 끝은 손으로 찢은 듯 보풀이 일고, 가장자리는 조금 바랬다. 테두리 괘선이 흐리게 있다.
 *  획    : 붓을 눌러 시작한 머리(먹이 고였다), 오른쪽으로 갈수록 갈라지는 마른 붓 자국, 고르지 않은 위아래 가장자리.
 *          같은 꼴로 짙은 먹(단계마다 덧칠), 탄 자리(재료마다 다른 빛깔), 얼룩, 젖은 먹(조금 더 번진 꼴)을 함께 굽는다.
 *  인장  : 붉은 네모에 글자를 파낸 도장. 단계 눈금은 작은 도장에 一 二 三 을 붓으로 긋는다.
 * 그라데이션은 빛(울음의 새벽빛, 불씨의 번짐)에만 쓴다. 면은 평평한 색과 결로만 만든다.
 */
import { alpha, mix, P } from '../../palette';
import { paintFeather } from '../../particles';
import type { Geo } from './geo';
import { MAX_TICKS } from './model';
import type { Material } from './material';
import { fbm, hash01, hash2, vnoise } from './noise';

type G2 = CanvasRenderingContext2D;

/** 구운 그림과 그것을 놓을 자리 (CSS 픽셀) */
export interface Tex {
  c: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Baked {
  dpr: number;
  paper: Tex;
  flash: Tex;
  /** 울음의 빛이 종이에 비친 꼴 (같은 꼴, 새벽빛) */
  lit: Tex;
  halo: Tex;
  stroke: Tex;
  deep: Tex;
  ghost: Tex;
  stain: Tex;
  wet: Tex;
  /** 붓머리의 젖은 먹 (가운데 기준, 지름 blotD) */
  blot: HTMLCanvasElement;
  blotD: number;
  seal: HTMLCanvasElement;
  sealBox: number;
  ticks: HTMLCanvasElement[];
  ticksBroken: HTMLCanvasElement[];
  tickBox: number;
  glow: HTMLCanvasElement;
  dawnGlow: HTMLCanvasElement;
  fireGlow: HTMLCanvasElement;
  feathers: HTMLCanvasElement[];
  featherLen: number;
  wisp: HTMLCanvasElement;
  /** 획 몸통의 위·아래 (CSS y). profX0 부터 1px 마다 */
  profX0: number;
  profTop: Float32Array;
  profBot: Float32Array;
}

function canvas(wCss: number, hCss: number, dpr: number): [HTMLCanvasElement, G2] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(wCss * dpr));
  c.height = Math.max(1, Math.ceil(hCss * dpr));
  const g = c.getContext('2d')!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return [c, g];
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number): number => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// ── 종이 ────────────────────────────────────────────────────────────────────

/** 종이띠의 테두리. 위아래는 칼로 잘랐고 양 끝은 찢었다. (0,0) = 종이 왼쪽 위 */
function paperPath(pw: number, ph: number, s: number, seed: number): Path2D {
  const p = new Path2D();
  const D = 3.4 * s;
  const endL = (y: number): number => D * (0.25 + 0.75 * fbm(y / (1.3 * s), seed + 1)) + (hash2(Math.floor(y / (0.45 * s)), seed + 2) < 0.18 ? -0.7 * s : 0);
  const endR = (y: number): number => D * (0.25 + 0.75 * fbm(y / (1.3 * s), seed + 3)) + (hash2(Math.floor(y / (0.45 * s)), seed + 4) < 0.18 ? -0.7 * s : 0);
  const edgeT = (x: number): number => 0.28 * s * (vnoise(x / (9 * s), seed + 5) * 2 - 1);
  const edgeB = (x: number): number => 0.28 * s * (vnoise(x / (9 * s), seed + 6) * 2 - 1);
  const stepE = 0.4 * s;
  const stepL = 5 * s;
  p.moveTo(endL(0), edgeT(0));
  for (let x = endL(0) + stepL; x < pw - endR(0); x += stepL) p.lineTo(x, edgeT(x));
  for (let y = 0; y <= ph; y += stepE) p.lineTo(pw - endR(y), y + (y === 0 ? edgeT(pw) : 0));
  for (let x = pw - endR(ph) - stepL; x > endL(ph); x -= stepL) p.lineTo(x, ph + edgeB(x));
  for (let y = ph; y >= 0; y -= stepE) p.lineTo(endL(y), y);
  p.closePath();
  return p;
}

function bakePaper(G: Geo, M: Material, dpr: number, seed: number): { paper: Tex; flash: Tex; lit: Tex; halo: Tex } {
  const s = G.s;
  const pad = 4 * s;
  const W = G.pw + pad * 2;
  const H = G.ph + pad * 2;
  const path = paperPath(G.pw, G.ph, s, seed);
  const [c, g] = canvas(W, H, dpr);
  g.translate(pad, pad);

  // 종이가 겹친 만큼의 그림자
  g.save();
  g.translate(1.1 * s, 1.6 * s);
  g.fillStyle = M.shadow;
  g.fill(path);
  g.restore();
  g.fillStyle = M.paper;
  g.fill(path);

  g.save();
  g.clip(path);
  // 얼룩덜룩 바랜 자리
  for (let i = 0; i < 46; i++) {
    const x = hash2(i, seed + 20) * G.pw;
    const y = hash2(i, seed + 21) * G.ph;
    const rx = (4 + 16 * hash2(i, seed + 22)) * s;
    const ry = (1.5 + 5 * hash2(i, seed + 23)) * s;
    const lightOne = hash2(i, seed + 24) < 0.4;
    g.fillStyle = lightOne ? alpha(M.fibreLight, 0.08 + 0.08 * hash2(i, seed + 25)) : alpha(M.fibreDark, 0.06 + 0.07 * hash2(i, seed + 25));
    g.beginPath();
    g.ellipse(x, y, rx, ry, (hash2(i, seed + 26) - 0.5) * 0.5, 0, Math.PI * 2);
    g.fill();
  }
  // 발 자국: 종이를 뜬 대발이 남긴 가는 세로 결
  g.strokeStyle = alpha(M.fibreDark, 0.07);
  g.lineWidth = 0.28 * s;
  g.beginPath();
  for (let x = 2 * s; x < G.pw; x += 1.55 * s) {
    const lean = (vnoise(x / (40 * s), seed + 27) - 0.5) * 0.6 * s;
    g.moveTo(x, 0);
    g.lineTo(x + lean, G.ph);
  }
  g.stroke();
  // 발을 엮은 실 자국: 굵고 성긴 가로 결 두 줄
  g.strokeStyle = alpha(M.fibreDark, 0.09);
  g.lineWidth = 0.5 * s;
  g.beginPath();
  for (let k = 1; k < 3; k++) {
    const y0 = (G.ph * k) / 3 + (hash2(k, seed + 28) - 0.5) * s;
    g.moveTo(0, y0);
    for (let x = 6 * s; x <= G.pw; x += 6 * s) g.lineTo(x, y0 + 0.3 * s * (vnoise(x / (11 * s), seed + 29 + k) * 2 - 1));
  }
  g.stroke();
  // 닥나무 섬유: 짧게 휜 결
  const area = (G.pw / s) * (G.ph / s);
  const nF = Math.round(area / 8);
  g.lineCap = 'round';
  for (let i = 0; i < nF; i++) {
    const x = hash2(i, seed + 30) * G.pw;
    const y = hash2(i, seed + 31) * G.ph;
    const len = (1.1 + 3.6 * hash2(i, seed + 32)) * s;
    const a = (hash2(i, seed + 33) - 0.5) * 2.4;
    const bend = (hash2(i, seed + 34) - 0.5) * len * 0.8;
    const dark = hash2(i, seed + 35) < 0.68;
    g.strokeStyle = dark ? alpha(M.fibreDark, 0.2 + 0.3 * hash2(i, seed + 36)) : alpha(M.fibreLight, 0.35 + 0.4 * hash2(i, seed + 36));
    g.lineWidth = (0.22 + 0.3 * hash2(i, seed + 37)) * s;
    const dx = Math.cos(a) * len * 0.5;
    const dy = Math.sin(a) * len * 0.5;
    g.beginPath();
    g.moveTo(x - dx, y - dy);
    g.quadraticCurveTo(x - dy * (bend / len), y + dx * (bend / len), x + dx, y + dy);
    g.stroke();
  }
  // 긴 섬유 몇 가닥
  for (let i = 0; i < Math.round(G.pw / (12 * s)); i++) {
    const x = hash2(i, seed + 40) * G.pw;
    const y = hash2(i, seed + 41) * G.ph;
    const len = (8 + 14 * hash2(i, seed + 42)) * s;
    const a = (hash2(i, seed + 43) - 0.5) * 0.9;
    g.strokeStyle = alpha(M.fibreDark, 0.16 + 0.12 * hash2(i, seed + 44));
    g.lineWidth = 0.26 * s;
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x + len * 0.33, y + Math.sin(a) * len * 0.3 + s, x + len * 0.66, y + Math.sin(a) * len * 0.5 - s, x + len, y + Math.sin(a) * len * 0.4);
    g.stroke();
  }
  // 검버섯
  for (let i = 0; i < Math.round(G.pw / (40 * s)); i++) {
    const x = hash2(i, seed + 50) * G.pw;
    const y = hash2(i, seed + 51) * G.ph;
    g.fillStyle = alpha(M.fibreDark, 0.16 + 0.18 * hash2(i, seed + 52));
    g.beginPath();
    g.arc(x, y, (0.5 + 1.1 * hash2(i, seed + 53)) * s, 0, Math.PI * 2);
    g.fill();
  }
  // 부적의 괘선: 위아래 두 줄, 닳아서 군데군데 끊겼다
  g.strokeStyle = alpha(M.rule, 0.62);
  const ruleY = [2.2 * s, G.ph - 2.2 * s];
  for (let k = 0; k < 2; k++) {
    const y0 = ruleY[k]!;
    g.lineWidth = 0.6 * s;
    g.beginPath();
    let x = 5.5 * s;
    let seg = 0;
    while (x < G.pw - 5.5 * s) {
      const len = (6 + 30 * hash2(seg, seed + 60 + k)) * s;
      const x2 = Math.min(G.pw - 5.5 * s, x + len);
      g.moveTo(x, y0 + 0.2 * s * (vnoise(x / (7 * s), seed + 62 + k) * 2 - 1));
      g.lineTo(x2, y0 + 0.2 * s * (vnoise(x2 / (7 * s), seed + 62 + k) * 2 - 1));
      x = x2 + (0.6 + 2.2 * hash2(seg, seed + 64 + k)) * s;
      seg++;
    }
    g.stroke();
  }
  // 왼쪽 머리 괘선 (부적의 머리)
  g.lineWidth = 0.6 * s;
  g.beginPath();
  g.moveTo(5.5 * s, ruleY[0]!);
  g.lineTo(5.6 * s, ruleY[1]!);
  g.stroke();
  // 바랜 가장자리: 안쪽으로만 번진 띠 세 겹, 양 끝은 손때가 더 탔다
  g.strokeStyle = alpha(M.rim, 0.22);
  g.lineWidth = 4.4 * s;
  g.stroke(path);
  g.strokeStyle = alpha(M.rim, 0.36);
  g.lineWidth = 2.2 * s;
  g.stroke(path);
  g.strokeStyle = alpha(M.rim, 0.62);
  g.lineWidth = 0.9 * s;
  g.stroke(path);
  for (let k = 0; k < 2; k++) {
    const ex = k === 0 ? 0 : G.pw;
    g.fillStyle = alpha(M.rim, 0.2);
    g.beginPath();
    g.ellipse(ex, G.ph * (0.35 + 0.3 * hash2(k, seed + 59)), 7 * s, G.ph * 0.7, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();

  // 찢긴 끝의 보풀: 테두리 밖으로 삐져나온 섬유
  g.strokeStyle = alpha(M.paper, 0.75);
  g.lineWidth = 0.2 * s;
  g.beginPath();
  for (let i = 0; i < 40; i++) {
    const right = i % 2 === 1;
    const y = hash2(i, seed + 70) * G.ph;
    const x = right ? G.pw - 3.4 * s * (0.3 + 0.5 * hash2(i, seed + 71)) : 3.4 * s * (0.3 + 0.5 * hash2(i, seed + 71));
    const len = (0.8 + 1.6 * hash2(i, seed + 72)) * s;
    const a = (hash2(i, seed + 73) - 0.5) * 1.6 + (right ? 0 : Math.PI);
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
  }
  g.stroke();

  const paper: Tex = { c, x: G.px - pad, y: G.py - pad, w: W, h: H };

  // 단계가 넘어갈 때 번쩍이는 하얀 종이 (같은 꼴)
  const [fc, fg] = canvas(W, H, dpr);
  fg.translate(pad, pad);
  fg.fillStyle = P.paperLit;
  fg.fill(path);
  const flash: Tex = { c: fc, x: paper.x, y: paper.y, w: W, h: H };
  const [lc, lg] = canvas(W, H, dpr);
  lg.translate(pad, pad);
  lg.fillStyle = P.dawn;
  lg.fill(path);
  const lit: Tex = { c: lc, x: paper.x, y: paper.y, w: W, h: H };

  // 울음: 종이 뒤에서 번지는 새벽빛 (종이 꼴을 흐린 것)
  const hp = 12 * s;
  const HW = G.pw + hp * 2;
  const HH = G.ph + hp * 2;
  const [hc, hg] = canvas(HW, HH, dpr);
  const far = HW + 40;
  hg.translate(hp - far, hp);
  hg.shadowColor = P.dawn;
  hg.shadowBlur = 8 * s * dpr;
  hg.shadowOffsetX = far * dpr;
  hg.fillStyle = P.dawn;
  hg.fill(path);
  hg.shadowBlur = 2.5 * s * dpr;
  hg.fill(path);
  const halo: Tex = { c: hc, x: G.px - hp, y: G.py - hp, w: HW, h: HH };
  return { paper, flash, lit, halo };
}

// ── 획 ──────────────────────────────────────────────────────────────────────

interface StrokeShape {
  path: Path2D;
  padL: number;
  padR: number;
  padY: number;
  top: (x: number) => number;
  bot: (x: number) => number;
  yc: (x: number) => number;
}

function strokeShape(G: Geo, seed: number): StrokeShape {
  const H = G.sh;
  const L = G.L;
  const s = G.s;
  const padL = 0.6 * H;
  const padR = 1.35 * H;
  const padY = 0.55 * H;
  const topStart = -0.18 * H;
  const botStart = 0.1 * H;
  const capR = 0.78 * H;
  const yc = (x: number): number => {
    const u = x / L;
    return H * 0.5 + H * 0.13 * (fbm(u * 2.1, seed + 1) - 0.5) - H * 0.06 * u + H * 0.025 * Math.sin(u * 3.3 + (seed % 7));
  };
  const thick = (x: number): number => {
    const u = x / L;
    let k: number;
    if (u < 0.12) k = 1.07 - 0.05 * (u / 0.12);
    else if (u < 0.5) k = 1.02 - 0.05 * ((u - 0.12) / 0.38);
    else if (u < 0.84) k = 0.97 - 0.06 * ((u - 0.5) / 0.34);
    else if (u < 0.96) k = 0.91 - 0.11 * ((u - 0.84) / 0.12);
    else k = 0.8 - 0.2 * clamp01((u - 0.96) / 0.04);
    // 붓을 눌러 멈춘 머리: 아래쪽이 불룩하다
    const press = Math.exp(-Math.pow((x - 0.42 * H) / (0.42 * H), 2));
    return k + 0.07 * press + 0.07 * (fbm(u * 6.3, seed + 3) - 0.5);
  };
  const bite = (x: number, sd: number): number => {
    const cell = 2.6 * s;
    const i = Math.floor(x / cell);
    if (hash2(i, sd) < 0.93) return 0;
    const f = x / cell - i;
    return Math.sin(Math.PI * f) * H * (0.05 + 0.06 * hash2(i, sd + 1));
  };
  const rough = (x: number, sd: number): number =>
    H * 0.04 * (vnoise(x / (1.7 * s), sd) * 2 - 1) + H * 0.022 * (vnoise(x / (0.55 * s), sd + 1) * 2 - 1);
  const top = (x: number): number => {
    const c = clamp01((x - topStart) / capR);
    const k = Math.sqrt(1 - (1 - c) * (1 - c));
    return yc(x) - H * 0.5 * thick(x) * k + rough(x, seed + 11) + bite(x, seed + 13);
  };
  const bot = (x: number): number => {
    const c = clamp01((x - botStart) / (capR * 1.12));
    const k = Math.sqrt(1 - (1 - c) * (1 - c));
    const press = 0.06 * H * Math.exp(-Math.pow((x - 0.5 * H) / (0.5 * H), 2));
    return yc(x) + H * 0.5 * thick(x) * k + press + rough(x, seed + 17) - bite(x, seed + 19);
  };

  const path = new Path2D();
  const step = Math.max(0.35, 0.5 * s);
  path.moveTo(topStart, yc(topStart));
  for (let x = topStart + step; x < L; x += step) path.lineTo(x, top(x));
  // 붓을 떼며 갈라진 털끝
  const hairs = 6 + (seed % 3);
  const t0 = top(L);
  const b0 = bot(L);
  path.lineTo(L, t0);
  for (let k = 0; k < hairs; k++) {
    const ya = t0 + ((b0 - t0) * k) / hairs;
    const yb = t0 + ((b0 - t0) * (k + 1)) / hairs;
    const len = H * (0.12 + 0.95 * hash2(k, seed + 23) * hash2(k, seed + 24) + (k === 2 || k === 3 ? 0.25 : 0));
    const drift = (hash2(k, seed + 25) - 0.4) * H * 0.12;
    path.lineTo(L + len * 0.5, ya + (yb - ya) * 0.18);
    path.lineTo(L + len, (ya + yb) * 0.5 + drift);
    path.lineTo(L + len * 0.45, yb - (yb - ya) * 0.2);
    if (k < hairs - 1) path.lineTo(L - H * (0.04 + 0.12 * hash2(k, seed + 26)), yb);
  }
  path.lineTo(L, b0);
  for (let x = L - step; x > botStart; x -= step) path.lineTo(x, bot(x));
  path.lineTo(botStart, yc(botStart));
  path.closePath();
  return { path, padL, padR, padY, top, bot, yc };
}

function bakeStrokeSet(G: Geo, M: Material, dpr: number, seed: number): Pick<Baked, 'stroke' | 'deep' | 'ghost' | 'stain' | 'wet' | 'profX0' | 'profTop' | 'profBot'> {
  const H = G.sh;
  const L = G.L;
  const s = G.s;
  const sh = strokeShape(G, seed);
  const W = sh.padL + L + sh.padR;
  const Hc = H + sh.padY * 2;
  const place = (c: HTMLCanvasElement): Tex => ({ c, x: G.sx0 - sh.padL, y: G.sy - sh.padY, w: W, h: Hc });
  const origin = (g: G2): void => g.translate(sh.padL, sh.padY);

  const dense = M.inkLight ? mix(M.ink, P.white, 0.3) : mix(M.ink, P.ink, 0.24);
  const thin = mix(M.ink, M.paper, 0.34);

  // ── 본 획 ──
  const [c, g] = canvas(W, Hc, dpr);
  origin(g);
  g.fillStyle = M.ink;
  g.fill(sh.path);
  g.save();
  g.clip(sh.path);
  // 머리에 고인 먹
  g.fillStyle = alpha(dense, 0.5);
  g.beginPath();
  g.ellipse(0.42 * H, sh.yc(0.42 * H) + 0.04 * H, 0.95 * H, 0.56 * H, 0.08, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = alpha(dense, 0.45);
  g.beginPath();
  g.ellipse(0.28 * H, sh.yc(0.28 * H) + 0.1 * H, 0.46 * H, 0.42 * H, 0, 0, Math.PI * 2);
  g.fill();
  // 먹이 덜 빠진 몸통 앞쪽 (머리에서 길게 옅어진다)
  g.fillStyle = alpha(dense, 0.16);
  g.beginPath();
  g.ellipse(0.2 * L, sh.yc(0.2 * L), 0.22 * L, 0.5 * H, 0, 0, Math.PI * 2);
  g.fill();
  // 붓털이 남긴 결: 길게 이어지는 짙고 옅은 줄
  const R1 = 11;
  g.lineCap = 'round';
  for (let r = 0; r < R1 * 3; r++) {
    const v = hash2(r, seed + 30);
    const xa = hash2(r, seed + 31) * L * 0.95;
    const len = L * (0.06 + 0.42 * hash2(r, seed + 32));
    const darkOne = hash2(r, seed + 33) < 0.62;
    g.strokeStyle = darkOne ? alpha(dense, 0.14 + 0.12 * hash2(r, seed + 34)) : alpha(thin, 0.12 + 0.12 * hash2(r, seed + 34));
    g.lineWidth = (H / R1) * (0.22 + 0.45 * hash2(r, seed + 35));
    g.beginPath();
    for (let x = xa; x <= Math.min(L, xa + len); x += 6 * s) {
      const y = sh.top(x) + (sh.bot(x) - sh.top(x)) * v;
      if (x === xa) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  g.restore();
  // 가장자리에 먹이 몰린 테두리 (먹이 있는 곳에만)
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.strokeStyle = alpha(dense, 0.5);
  g.lineWidth = Math.max(1.2 / dpr, 0.55 * s);
  g.stroke(sh.path);
  g.restore();
  // 머리 둘레에 튄 먹 방울
  g.fillStyle = M.ink;
  g.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI * 0.95 + Math.PI * 1.9 * hash2(i, seed + 36);
    const d = H * (0.62 + 0.4 * hash2(i, seed + 37));
    const x = 0.45 * H + Math.cos(a) * d * 1.25;
    const y = sh.yc(0.45 * H) + Math.sin(a) * d * 0.72;
    if (x > 0.05 * H && x < 1.2 * H && y > sh.top(x) - 0.1 * H && y < sh.bot(x) + 0.1 * H) continue;
    const r = (0.25 + 0.55 * hash2(i, seed + 38) * hash2(i, seed + 39)) * s;
    g.moveTo(x + r, y);
    g.arc(x, y, r, 0, Math.PI * 2);
  }
  g.fill();
  // 마른 붓: 획의 뒤쪽 삼 할과 위아래 가장자리에서 결 사이로 종이가 드러난다
  g.save();
  g.globalCompositeOperation = 'destination-out';
  const R2 = Math.max(9, Math.round((H * dpr) / 1.5));
  for (let r = 0; r < R2; r++) {
    const v = (r + 0.5) / R2;
    const e = Math.abs(v - 0.5) * 2;
    let x = L * (0.3 + 0.2 * hash2(r, seed + 40)) - (e > 0.74 ? L * (0.12 + 0.1 * hash2(r, seed + 44)) : 0);
    let k = 0;
    g.lineWidth = (H / R2) * (0.3 + 0.95 * hash2(r, seed + 41));
    g.strokeStyle = 'rgba(0,0,0,1)';
    g.beginPath();
    while (x < L + 1.2 * H) {
      const u = x / L;
      const hl = hash2(k, seed + 42 + r * 7);
      const len = H * (0.2 + 3.2 * hl * hl);
      const p = Math.pow(smooth(0.42, 1.0, u), 1.6) * (0.42 + 0.58 * e * e) * 1.1 + (e > 0.84 ? 0.1 * smooth(0.12, 0.55, u) : 0) + (u > 0.97 ? 0.25 : 0);
      if (hash2(k, seed + 43 + r * 13) < p) {
        const y1 = sh.top(x) + (sh.bot(x) - sh.top(x)) * v;
        const x2 = x + len * 0.9;
        const y2 = sh.top(x2) + (sh.bot(x2) - sh.top(x2)) * v;
        g.moveTo(x, y1);
        g.lineTo(x2, y2);
      }
      x += len;
      k++;
    }
    g.stroke();
  }
  // 한지가 먹을 덜 먹은 잔 점
  const nG = Math.round((L * H) / (5 * s * s));
  g.fillStyle = 'rgba(0,0,0,0.3)';
  g.beginPath();
  for (let i = 0; i < nG; i++) {
    const x = hash2(i, seed + 50) * L;
    const y = sh.top(x) + (sh.bot(x) - sh.top(x)) * hash2(i, seed + 51);
    const r = (0.18 + 0.32 * hash2(i, seed + 52)) * s;
    g.moveTo(x + r, y);
    g.arc(x, y, r, 0, Math.PI * 2);
  }
  g.fill();
  g.restore();
  const stroke = place(c);

  // ── 같은 꼴, 다른 빛깔 ──
  const recolor = (color: string): [HTMLCanvasElement, G2] => {
    const [cc, cg] = canvas(W, Hc, dpr);
    cg.setTransform(1, 0, 0, 1, 0, 0);
    cg.drawImage(c, 0, 0);
    cg.globalCompositeOperation = 'source-in';
    cg.fillStyle = color;
    cg.fillRect(0, 0, cc.width, cc.height);
    cg.globalCompositeOperation = 'source-atop';
    cg.setTransform(dpr, 0, 0, dpr, 0, 0);
    origin(cg);
    return [cc, cg];
  };
  const [dc] = recolor(M.deep);
  // 탄 자리와 얼룩은 먹이 닿았던 꼴 전체다 (마른 붓의 틈까지 그슬렸다)
  const solid = (color: string, grain: number): [HTMLCanvasElement, G2] => {
    const [cc, cg] = canvas(W, Hc, dpr);
    origin(cg);
    cg.fillStyle = color;
    cg.fill(sh.path);
    cg.save();
    cg.globalCompositeOperation = 'destination-out';
    cg.fillStyle = `rgba(0,0,0,${grain})`;
    cg.beginPath();
    for (let i = 0; i < nG; i++) {
      const x = hash2(i, seed + 150) * L;
      const y = sh.top(x) + (sh.bot(x) - sh.top(x)) * hash2(i, seed + 151);
      const r = (0.25 + 0.6 * hash2(i, seed + 152)) * s;
      cg.moveTo(x + r, y);
      cg.arc(x, y, r, 0, Math.PI * 2);
    }
    cg.fill();
    cg.restore();
    cg.globalCompositeOperation = 'source-atop';
    return [cc, cg];
  };
  const [sc] = solid(M.stain, 0.35);
  const [gc, gg] = solid(M.ghost, 0.25);
  ghostDetail(gg, M, sh, L, H, s, seed);

  // ── 젖은 먹: 조금 더 번진 꼴, 마른 결이 없다, 테두리에 먹이 몰렸다 ──
  const [wc, wg] = canvas(W, Hc, dpr);
  origin(wg);
  const bleed = 0.1 * H;
  const wetShape = (grow: number, color: string): void => {
    wg.fillStyle = color;
    wg.strokeStyle = color;
    wg.lineJoin = 'round';
    wg.lineWidth = (bleed + grow) * 2;
    wg.fill(sh.path);
    wg.stroke(sh.path);
    wg.beginPath();
    for (let i = 0; i < L / (1.6 * s); i++) {
      const x = i * 1.6 * s + hash2(i, seed + 60) * s;
      if (hash2(i, seed + 61) > 0.55) continue;
      const up = hash2(i, seed + 62) < 0.5;
      const y = up ? sh.top(x) - bleed * 0.6 : sh.bot(x) + bleed * 0.6;
      const r = H * (0.04 + 0.09 * hash2(i, seed + 63)) + grow;
      wg.moveTo(x + r, y);
      wg.arc(x, y, r, 0, Math.PI * 2);
    }
    wg.fill();
  };
  wetShape(0.35 * s, M.wetRim);
  wetShape(-0.35 * s, M.wet);
  const wet = place(wc);

  // ── 획 몸통의 위아래 (불씨 선을 그을 때 쓴다) ──
  const n = Math.ceil(W) + 1;
  const profTop = new Float32Array(n);
  const profBot = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = i - sh.padL;
    const inside = x > -0.1 * H && x < L + 0.2 * H;
    const yc = sh.yc(Math.max(0, Math.min(L, x)));
    profTop[i] = G.sy + (inside ? sh.top(Math.min(L, x)) : yc);
    profBot[i] = G.sy + (inside ? sh.bot(Math.min(L, x)) : yc);
  }

  return { stroke, deep: place(dc), ghost: place(gc), stain: place(sc), wet, profX0: G.sx0 - sh.padL, profTop, profBot };
}

/** 탄 자리의 결: 재료마다 다르다 (원래 획의 꼴 안에서만 그린다) */
function ghostDetail(g: G2, M: Material, sh: StrokeShape, L: number, H: number, s: number, seed: number): void {
  const at = (i: number, k: number): [number, number] => {
    const x = hash2(i, seed + 80 + k) * L;
    return [x, sh.top(x) + (sh.bot(x) - sh.top(x)) * hash2(i, seed + 81 + k)];
  };
  g.lineCap = 'round';
  g.lineJoin = 'round';
  switch (M.edge) {
    case 'ember': {
      // 숯의 갈라짐, 잿빛 얼룩, 아직 붉은 불씨 알갱이
      g.fillStyle = alpha(M.ghostHi, 0.22);
      for (let i = 0; i < L / (5 * s); i++) {
        const [x, y] = at(i, 0);
        g.beginPath();
        g.ellipse(x, y, (1 + 2.5 * hash01(i * 3 + seed)) * s, (0.6 + 1.4 * hash01(i * 5 + seed)) * s, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = alpha(M.ghostHi, 0.6);
      g.lineWidth = 0.32 * s;
      g.beginPath();
      for (let i = 0; i < L / (6 * s); i++) {
        let [x, y] = at(i, 10);
        g.moveTo(x, y);
        for (let k = 0; k < 3; k++) {
          x += (1 + 2.2 * hash2(i * 7 + k, seed + 90)) * s;
          y += (hash2(i * 7 + k, seed + 91) - 0.5) * 2.4 * s;
          g.lineTo(x, y);
        }
      }
      g.stroke();
      g.fillStyle = M.ghostLo;
      g.beginPath();
      for (let i = 0; i < L / (4 * s); i++) {
        const [x, y] = at(i, 20);
        const r = (0.2 + 0.45 * hash2(i, seed + 92)) * s;
        g.moveTo(x + r, y);
        g.arc(x, y, r, 0, Math.PI * 2);
      }
      g.fill();
      break;
    }
    case 'frost': {
      // 얼어붙은 먹: 서릿발 별, 흰 서리 알갱이, 어두운 금
      g.strokeStyle = alpha(M.ghostHi, 0.85);
      g.lineWidth = 0.26 * s;
      g.beginPath();
      for (let i = 0; i < L / (3.2 * s); i++) {
        const [x, y] = at(i, 0);
        const r = (0.6 + 1.3 * hash2(i, seed + 93)) * s;
        const a0 = hash2(i, seed + 94) * Math.PI;
        for (let k = 0; k < 3; k++) {
          const a = a0 + (k * Math.PI) / 3;
          g.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r);
          g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
      }
      g.stroke();
      g.strokeStyle = alpha(M.ghostLo, 0.7);
      g.lineWidth = 0.3 * s;
      g.beginPath();
      for (let i = 0; i < L / (7 * s); i++) {
        let [x, y] = at(i, 10);
        g.moveTo(x, y);
        for (let k = 0; k < 3; k++) {
          x += (hash2(i * 5 + k, seed + 95) - 0.3) * 3 * s;
          y += (hash2(i * 5 + k, seed + 96) - 0.5) * 3 * s;
          g.lineTo(x, y);
        }
      }
      g.stroke();
      break;
    }
    case 'ink': {
      // 다시 젖어 고인 먹: 짙은 웅덩이와 옅은 테
      for (let i = 0; i < L / (4 * s); i++) {
        const [x, y] = at(i, 0);
        g.fillStyle = alpha(hash2(i, seed + 97) < 0.6 ? M.ghostLo : M.ghostHi, 0.3);
        g.beginPath();
        g.ellipse(x, y, (1.4 + 3 * hash2(i, seed + 98)) * s, (0.8 + 1.6 * hash2(i, seed + 99)) * s, 0, 0, Math.PI * 2);
        g.fill();
      }
      break;
    }
    case 'feather': {
      // 깃: 가운데 깃대에서 비스듬히 뻗은 깃가지
      g.strokeStyle = alpha(M.ghostHi, 0.55);
      g.lineWidth = 0.24 * s;
      g.beginPath();
      for (let x = 0; x < L; x += 1.1 * s) {
        const mid = (sh.top(x) + sh.bot(x)) * 0.5;
        const half = (sh.bot(x) - sh.top(x)) * 0.5;
        const j = (hash01(Math.floor(x * 7) + seed) - 0.5) * s;
        g.moveTo(x, mid);
        g.lineTo(x + half * 0.7 + j, mid - half * 0.92);
        g.moveTo(x, mid);
        g.lineTo(x + half * 0.7 - j, mid + half * 0.92);
      }
      g.stroke();
      g.strokeStyle = alpha(M.ghostLo, 0.5);
      g.lineWidth = 0.35 * s;
      g.beginPath();
      for (let x = 0; x < L; x += 3 * s) {
        const mid = (sh.top(x) + sh.bot(x)) * 0.5;
        if (x === 0) g.moveTo(x, mid);
        else g.lineTo(x, mid);
      }
      g.stroke();
      break;
    }
    case 'gold': {
      // 금박: 조각조각 붙인 네모, 갈라진 금, 반짝이는 점
      for (let i = 0; i < L / (1.8 * s); i++) {
        const [x, y] = at(i, 0);
        const w = (1.4 + 2.4 * hash2(i, seed + 100)) * s;
        g.save();
        g.translate(x, y);
        g.rotate((hash2(i, seed + 101) - 0.5) * 0.6);
        g.fillStyle = alpha(hash2(i, seed + 102) < 0.5 ? M.ghostHi : P.gardenia, 0.5);
        g.fillRect(-w / 2, -w / 2, w, w * (0.7 + 0.5 * hash2(i, seed + 103)));
        g.restore();
      }
      g.strokeStyle = alpha(M.ghostLo, 0.65);
      g.lineWidth = 0.26 * s;
      g.beginPath();
      for (let i = 0; i < L / (5 * s); i++) {
        let [x, y] = at(i, 10);
        g.moveTo(x, y);
        for (let k = 0; k < 3; k++) {
          x += (hash2(i * 5 + k, seed + 104) - 0.2) * 2.6 * s;
          y += (hash2(i * 5 + k, seed + 105) - 0.5) * 2.6 * s;
          g.lineTo(x, y);
        }
      }
      g.stroke();
      g.fillStyle = P.white;
      g.beginPath();
      for (let i = 0; i < L / (12 * s); i++) {
        const [x, y] = at(i, 20);
        g.moveTo(x + 0.35 * s, y);
        g.arc(x, y, 0.35 * s, 0, Math.PI * 2);
      }
      g.fill();
      break;
    }
    case 'shadow':
    default: {
      // 그림자: 연기처럼 감도는 옅은 결
      g.strokeStyle = alpha(M.ghostHi, 0.3);
      g.lineWidth = 0.7 * s;
      g.beginPath();
      for (let i = 0; i < L / (6 * s); i++) {
        const [x, y] = at(i, 0);
        const r = (1.2 + 2.4 * hash2(i, seed + 106)) * s;
        g.moveTo(x - r, y);
        g.bezierCurveTo(x - r * 0.4, y - r, x + r * 0.4, y + r * 0.6, x + r, y - r * 0.3);
      }
      g.stroke();
      break;
    }
  }
}

// ── 인장 ────────────────────────────────────────────────────────────────────

/** 손으로 누른 도장의 네모: 모서리가 조금씩 어긋났다 */
function stampSquare(g: G2, S: number, seed: number): void {
  const h = S / 2;
  const n = 6;
  const j = (i: number, k: number): number => (hash2(i, seed + k) - 0.5) * S * 0.035;
  g.beginPath();
  g.moveTo(-h + j(0, 1), -h + j(0, 2));
  for (let i = 1; i <= n; i++) g.lineTo(-h + (S * i) / n + j(i, 3), -h + j(i, 4));
  for (let i = 1; i <= n; i++) g.lineTo(h + j(i, 5), -h + (S * i) / n + j(i, 6));
  for (let i = 1; i <= n; i++) g.lineTo(h - (S * i) / n + j(i, 7), h + j(i, 8));
  for (let i = 1; i < n; i++) g.lineTo(-h + j(i, 9), h - (S * i) / n + j(i, 10));
  g.closePath();
}

/** 도장이 고르게 묻지 않은 자리: 군데군데 빈 점과 긁힌 자국 */
function stampWear(g: G2, S: number, seed: number, n: number): void {
  g.save();
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < n; i++) {
    const x = (hash2(i, seed + 1) - 0.5) * S;
    const y = (hash2(i, seed + 2) - 0.5) * S;
    g.fillStyle = `rgba(0,0,0,${0.35 + 0.6 * hash2(i, seed + 3)})`;
    g.beginPath();
    g.arc(x, y, S * (0.008 + 0.022 * hash2(i, seed + 4)), 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.lineWidth = S * 0.012;
  g.beginPath();
  for (let i = 0; i < 2; i++) {
    const x = (hash2(i, seed + 5) - 0.5) * S * 0.8;
    const y = (hash2(i, seed + 6) - 0.5) * S * 0.8;
    g.moveTo(x, y);
    g.lineTo(x + S * 0.25, y + (hash2(i, seed + 7) - 0.5) * S * 0.2);
  }
  g.stroke();
  g.restore();
}

function bakeSeal(G: Geo, M: Material, dpr: number, glyph: string, font: string, seed: number): { seal: HTMLCanvasElement; box: number } {
  const S = G.sealSize;
  const box = S * 1.35;
  const [c, g] = canvas(box, box, dpr);
  g.translate(box / 2, box / 2);
  g.rotate(-0.075);
  stampSquare(g, S, seed);
  g.fillStyle = M.seal;
  g.fill();
  // 붉은 먹이 덜 묻고 더 묻은 자리
  g.save();
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 9; i++) {
    g.fillStyle = alpha(i % 3 === 0 ? P.paperLit : P.ink, 0.07 + 0.06 * hash2(i, seed + 11));
    g.beginPath();
    g.ellipse((hash2(i, seed + 12) - 0.5) * S, (hash2(i, seed + 13) - 0.5) * S, S * (0.1 + 0.2 * hash2(i, seed + 14)), S * (0.06 + 0.12 * hash2(i, seed + 15)), hash2(i, seed + 16) * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  // 안쪽 테 (닳아서 두어 군데 끊겼다)
  const inset = S * 0.1;
  const h = S / 2 - inset;
  g.strokeStyle = M.sealCut;
  g.lineWidth = S * 0.05;
  g.lineCap = 'butt';
  g.beginPath();
  g.moveTo(-h, -h);
  g.lineTo(h * 0.35, -h);
  g.moveTo(h * 0.55, -h);
  g.lineTo(h, -h);
  g.lineTo(h, h);
  g.lineTo(-h * 0.2, h);
  g.moveTo(-h * 0.42, h);
  g.lineTo(-h, h);
  g.lineTo(-h, -h);
  g.stroke();
  // 새긴 글자 (흰 글자: 파낸 자리)
  const size = S * 0.62;
  g.font = `900 ${size}px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const tm = g.measureText(glyph);
  const asc = tm.actualBoundingBoxAscent || size * 0.8;
  const desc = tm.actualBoundingBoxDescent || size * 0.1;
  const gw = Math.max(1, (tm.actualBoundingBoxLeft || 0) + (tm.actualBoundingBoxRight || tm.width));
  // 글자가 틀을 넘지 않게
  const fit = Math.min(1, (S * 0.68) / gw, (S * 0.68) / Math.max(1, asc + desc));
  g.save();
  g.scale(fit, fit);
  g.fillStyle = M.sealCut;
  g.fillText(glyph, 0, (asc - desc) / 2);
  g.restore();
  stampWear(g, S, seed + 40, 46);
  return { seal: c, box };
}

/** 단계 인장의 갈라지는 금: 왼쪽 위에서 오른쪽 아래로 (꼭짓점 5개, 인장 크기 1 기준) */
export function crackLine(i: number, out: Float32Array): void {
  for (let k = 0; k < 5; k++) {
    const t = k / 4;
    out[k * 2] = -0.55 + 1.1 * t + (k > 0 && k < 4 ? (hash2(k, 300 + i) - 0.5) * 0.3 : 0);
    out[k * 2 + 1] = -0.55 + 1.1 * t * 0.95 + (k > 0 && k < 4 ? (hash2(k, 310 + i) - 0.5) * 0.25 : 0) + (k === 0 ? 0.25 : 0);
  }
}

/** 갈라진 인장의 두 쪽이 벌어진 정도 (인장 크기 1 기준, 회전은 라디안) */
export const BROKEN_DX = 0.07;
export const BROKEN_DY = 0.06;
export const BROKEN_DROP = 0.05;
export const BROKEN_ROT = 0.09;

/** 금의 한쪽 (half 0 = 위, 1 = 아래). 인장 가운데 기준, T = 인장 크기 */
export function halfPath(g: G2, crack: Float32Array, T: number, half: number): void {
  const y0 = crack[1]! * T;
  const y4 = crack[9]! * T;
  const far = half === 0 ? -T : T;
  g.beginPath();
  g.moveTo(crack[0]! * T, y0);
  for (let k = 1; k < 5; k++) g.lineTo(crack[k * 2]! * T, crack[k * 2 + 1]! * T);
  g.lineTo(T, y4);
  g.lineTo(T, far);
  g.lineTo(-T, far);
  g.lineTo(-T, y0);
  g.closePath();
}

/** 一 二 三 亖: 붓으로 그은 가로획 */
function numeralBars(g: G2, n: number, T: number, color: string, seed: number): void {
  g.fillStyle = color;
  const gap = T * (n === 1 ? 0 : n === 2 ? 0.3 : n === 3 ? 0.22 : 0.165);
  const bh = T * (n >= 3 ? 0.095 : 0.12);
  for (let b = 0; b < n; b++) {
    const y = (b - (n - 1) / 2) * gap;
    // 아래 획이 조금 더 길다
    const w = T * (0.5 + (b === n - 1 && n > 1 ? 0.1 : 0) + (hash2(b, seed) - 0.5) * 0.06);
    g.beginPath();
    g.moveTo(-w / 2, y - bh * 0.35);
    g.quadraticCurveTo(0, y - bh * 0.75, w / 2, y - bh * 0.55);
    g.lineTo(w / 2 + bh * 0.25, y + bh * 0.1);
    g.quadraticCurveTo(0, y + bh * 0.55, -w / 2, y + bh * 0.6);
    g.closePath();
    g.fill();
  }
}

function bakeTicks(G: Geo, M: Material, dpr: number, seed: number): { ticks: HTMLCanvasElement[]; broken: HTMLCanvasElement[]; box: number } {
  const T = G.tickSize;
  const box = T * 1.7;
  const ticks: HTMLCanvasElement[] = [];
  const broken: HTMLCanvasElement[] = [];
  const crack = new Float32Array(10);
  for (let i = 0; i < MAX_TICKS; i++) {
    const [c, g] = canvas(box, box, dpr);
    g.translate(box / 2, box / 2);
    g.rotate((hash2(i, seed + 200) - 0.5) * 0.14);
    stampSquare(g, T, seed + i * 17);
    g.fillStyle = M.seal;
    g.fill();
    numeralBars(g, i + 1, T, M.sealCut, seed + i);
    stampWear(g, T, seed + 220 + i, 10);
    ticks.push(c);

    // 갈라진 인장: 금을 따라 두 쪽으로 벌어지고 빛이 바랬다
    const [bc, bg] = canvas(box, box, dpr);
    crackLine(i, crack);
    for (let half = 0; half < 2; half++) {
      const sgn = half === 0 ? -1 : 1;
      bg.save();
      bg.setTransform(dpr, 0, 0, dpr, 0, 0);
      bg.translate(box / 2 + sgn * T * BROKEN_DX, box / 2 + sgn * T * BROKEN_DY + (half === 1 ? T * BROKEN_DROP : 0));
      bg.rotate(sgn * BROKEN_ROT);
      halfPath(bg, crack, T, half);
      bg.clip();
      bg.drawImage(c, -box / 2, -box / 2, box, box);
      bg.restore();
    }
    bg.save();
    bg.setTransform(1, 0, 0, 1, 0, 0);
    bg.globalCompositeOperation = 'source-atop';
    bg.fillStyle = alpha(M.sealBroken, 0.6);
    bg.fillRect(0, 0, bc.width, bc.height);
    bg.restore();
    broken.push(bc);
  }
  return { ticks, broken, box };
}

// ── 작은 그림 ────────────────────────────────────────────────────────────────

function bakeGlow(color: string, dpr: number, size: number): HTMLCanvasElement {
  const [c, g] = canvas(size, size, dpr);
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, alpha(color, 1));
  grad.addColorStop(0.35, alpha(color, 0.45));
  grad.addColorStop(1, alpha(color, 0));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

function bakeBlot(G: Geo, M: Material, dpr: number, seed: number): { c: HTMLCanvasElement; d: number } {
  const D = G.sh * 1.25;
  const [c, g] = canvas(D, D, dpr);
  g.translate(D / 2, D / 2);
  const blob = (grow: number, color: string): void => {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + hash2(i, seed + 1);
      const d = D * 0.12 * hash2(i, seed + 2);
      const r = D * (0.2 + 0.1 * hash2(i, seed + 3)) + grow;
      const x = Math.cos(a) * d;
      const y = Math.sin(a) * d * 0.8;
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, Math.PI * 2);
    }
    g.fill();
  };
  blob(0.4 * G.s, M.wetRim);
  blob(-0.3 * G.s, M.wet);
  return { c, d: D };
}

function bakeWisp(color: string, dpr: number, s: number): HTMLCanvasElement {
  const size = 10 * s;
  const [c, g] = canvas(size, size, dpr);
  const far = size + 40;
  g.translate(-far, 0);
  g.shadowColor = color;
  g.shadowBlur = size * 0.22 * dpr;
  g.shadowOffsetX = far * dpr;
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(size / 2, size / 2, size * 0.27, size * 0.22, 0, 0, Math.PI * 2);
  g.fill();
  return c;
}

function bakeFeathers(M: Material, dpr: number, s: number): { list: HTMLCanvasElement[]; len: number } {
  const len = 6.5 * s;
  const list: HTMLCanvasElement[] = [];
  const pairs: Array<[string, string]> = [
    [M.colors[1]!, M.colors[0]!],
    [M.colors[0]!, M.colors[2]!],
  ];
  for (const [col, tone] of pairs) {
    const box = len * 1.3;
    const [c, g] = canvas(box, box, dpr);
    g.translate(box / 2, box / 2);
    paintFeather(g, len, 1, col, tone, dpr);
    list.push(c);
  }
  return { list, len };
}

/** 모두 굽는다 */
export function bakeAll(G: Geo, M: Material, dpr: number, seed: number, glyph: string, font: string): Baked {
  const { paper, flash, lit, halo } = bakePaper(G, M, dpr, seed);
  const strokes = bakeStrokeSet(G, M, dpr, seed + 1000);
  const blot = bakeBlot(G, M, dpr, seed + 2000);
  const seal = bakeSeal(G, M, dpr, glyph, font, seed + 3000);
  const t = bakeTicks(G, M, dpr, seed + 4000);
  const f = bakeFeathers(M, dpr, G.s);
  return {
    dpr,
    paper,
    flash,
    lit,
    halo,
    ...strokes,
    blot: blot.c,
    blotD: blot.d,
    seal: seal.seal,
    sealBox: seal.box,
    ticks: t.ticks,
    ticksBroken: t.broken,
    tickBox: t.box,
    glow: bakeGlow(M.hot, dpr, 16 * G.s),
    dawnGlow: bakeGlow(P.dawn, dpr, 16 * G.s),
    fireGlow: bakeGlow(P.persimmon, dpr, 16 * G.s),
    feathers: f.list,
    featherLen: f.len,
    wisp: bakeWisp(M.colors[0]!, dpr, G.s),
  };
}
