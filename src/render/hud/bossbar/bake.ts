/**
 * 부적을 미리 굽는다. 칸 크기·기기 배율·생김새(skin)가 바뀔 때만 다시 굽는다 — 프레임마다는 찍기만 한다.
 *
 *  종이  : 결이 있는 누런 띠. 양 끝은 손으로 찢은 듯 보풀이 일고, 가장자리는 조금 바랬다. 테두리 괘선이 흐리게 있다.
 *  획    : 붓끝을 왼쪽 위에서 눌러 들어온 머리(역입: 뾰족한 어깨, 아래로 불룩한 배, 먹이 고였다),
 *          길게 이어지는 붓털 결, 오른쪽으로 갈수록 갈라지는 마른 붓 자국(비백), 고르지 않은 위아래 가장자리.
 *          같은 꼴로 짙은 먹(단계마다 덧칠), 탄 자리(재료마다 다른 빛깔, 부서지는 단계별), 얼룩, 젖은 먹(번진 꼴)을 함께 굽는다.
 *  인장  : 붉은 네모에 글자를 파낸 도장. 단계 인장은 작은 도장에 一 二 三 을 붓으로 긋는다.
 * 그라데이션은 빛(울음의 새벽빛, 불씨의 번짐)에만 쓴다. 면은 평평한 색과 결로만 만든다.
 *
 * 한 번에 다 구우면 한 프레임이 20ms 넘게 걸린다. 그래서 Baker 가 여러 단계로 나눠 프레임마다 하나씩 굽고,
 * 그리는 쪽이 아직 안 구운 것을 당장 써야 하면 need() 로 그 단계까지 마저 굽는다(등장 연출 순서와 같아서 거의 없다).
 * 구운 그림은 곧바로 한 번 찍어 두어(prime) 처음 쓰는 프레임에 래스터가 몰리지 않게 한다.
 */
import { alpha, mix, P } from '../../palette';
import type { Dress, PaperMotif } from './dress';
import type { Geo } from './geo';
import { MAX_TICKS } from './model';
import type { Material } from './material';
import { fbm, hash01, hash2, vnoise, vnoise2 } from './noise';

type G2 = CanvasRenderingContext2D;

/** 구운 그림과 그것을 놓을 자리 (CSS 픽셀) */
export interface Tex {
  c: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 탄 자리가 부서지는 단계 수 (단계마다 따로 구운 그림) */
export const GHOST_STAGES = 8;

export interface Baked {
  dpr: number;
  paper: Tex;
  /** 울음의 빛이 종이에 비친 꼴 (같은 꼴, 새벽빛) */
  lit: Tex;
  halo: Tex;
  stroke: Tex;
  deep: Tex;
  /** 울음: 빛 앞에서 그림자가 된 획 (같은 꼴, 짙은 빛깔) */
  sil: Tex;
  /** 두 가닥으로 갈린 획의 아래 가닥 (차림에 split 이 있을 때만) */
  split: Tex | null;
  /** 탄 자리: [0] 온전함 … [GHOST_STAGES-1] 거의 다 부서짐 */
  ghost: Tex[];
  /** 금박이 빛을 받은 꼴 (ghost[0] 과 같은 꼴, 새벽빛). 금가루가 아니면 빈 그림 */
  ghostLit: Tex;
  stain: Tex;
  wet: Tex;
  /** 붓머리의 고인 먹 (앞 끝 기준: 앞 끝이 blotFront 만큼 왼쪽에서 오른쪽 끝) */
  blot: HTMLCanvasElement;
  blotW: number;
  blotH: number;
  seal: HTMLCanvasElement;
  sealBox: number;
  ticks: HTMLCanvasElement[];
  ticksBroken: HTMLCanvasElement[];
  tickBox: number;
  glow: HTMLCanvasElement;
  fireGlow: HTMLCanvasElement;
  /** 새벽빛 번짐 (울음을 터뜨린 순간, 단계 인장이 갈라지는 순간, 첫닭의 끝) */
  dawnGlow: HTMLCanvasElement;
  feathers: HTMLCanvasElement[];
  featherLen: number;
  wisp: HTMLCanvasElement;
  wispW: number;
  wispH: number;
  /** 획 몸통의 위·아래 (CSS y). profX0 부터 1px 마다 */
  profX0: number;
  profTop: Float32Array;
  profBot: Float32Array;
  /** 탄 자리가 부서지는 칸: 칸마다 떨어져 나가는 때 0..1 (2 = 획 밖) */
  cell: number;
  cellX0: number;
  cellY0: number;
  cols: number;
  rows: number;
  cellT: Float32Array;
}

/** 굽는 단계 (등장 연출에서 쓰이는 순서) */
export const S_PAPER = 0;
export const S_STROKE = 1;
export const S_WET = 2;
export const S_SEAL = 3;
export const S_GHOST = 4;
export const S_BITS = 5;
export const S_HALO = 6;
const STAGES = 7;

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

/** 획 위의 자리 u(0..1)가 얼마나 마른 붓인가 0..1 (마른 붓 자국과 같은 셈) */
export function dryness(u: number): number {
  return Math.pow(smooth(0.42, 1.0, u), 1.6);
}

// ── 미리 찍어 두기 ──────────────────────────────────────────────────────────

let primeG: G2 | null = null;
let primeN = 0;
/** 구운 그림을 한 번 찍어 래스터를 지금 끝내 둔다 (보이지 않는 1×1 캔버스에) */
function prime(c: HTMLCanvasElement): void {
  if (typeof document === 'undefined') return;
  if (!primeG) {
    const pc = document.createElement('canvas');
    pc.width = pc.height = 1;
    primeG = pc.getContext('2d')!;
  }
  if (++primeN > 32) {
    primeN = 0;
    primeG.clearRect(0, 0, 1, 1);
  }
  primeG.drawImage(c, 0, 0, 1, 1);
}

// ── 종이 ────────────────────────────────────────────────────────────────────

/** 알껍데기의 금 간 가장자리: 엇갈린 톱니 (안쪽으로 들어간 깊이, 0 이상) */
function shellZig(x: number, s: number, seed: number): number {
  const cell = 6.5 * s;
  const k = Math.floor(x / cell);
  const f = x / cell - k;
  const h = (i: number): number => (i % 2 === 0 ? 0.1 : 0.9 + 1.5 * hash2(i, seed)) * s;
  return h(k) + (h(k + 1) - h(k)) * f;
}

/** 벤 종이(blade)의 끝이 비스듬히 물러난 너비 (s 단위) */
const BLADE_SLANT = 8.2;

/**
 * 종이띠의 테두리. (0,0) = 종이 왼쪽 위.
 *  plain · edict: 위아래는 칼로 잘랐고 양 끝은 찢었다.  shell: 위아래가 알껍데기처럼 톱니로 금 갔다.
 *  blade: 칼로 곧게 벤 평행사변형 (양 끝이 같은 쪽으로 비스듬하다).  scroll: 양 끝이 축에 감겨 곧다
 */
function paperPath(pw: number, ph: number, s: number, seed: number, motif: PaperMotif = 'plain'): Path2D {
  const p = new Path2D();
  const D = 3.4 * s;
  let endL = (y: number): number => D * (0.25 + 0.75 * fbm(y / (1.3 * s), seed + 1)) + (hash2(Math.floor(y / (0.45 * s)), seed + 2) < 0.18 ? -0.7 * s : 0);
  let endR = (y: number): number => D * (0.25 + 0.75 * fbm(y / (1.3 * s), seed + 3)) + (hash2(Math.floor(y / (0.45 * s)), seed + 4) < 0.18 ? -0.7 * s : 0);
  let edgeT = (x: number): number => 0.28 * s * (vnoise(x / (9 * s), seed + 5) * 2 - 1);
  let edgeB = (x: number): number => 0.28 * s * (vnoise(x / (9 * s), seed + 6) * 2 - 1);
  let stepL = 5 * s;
  if (motif === 'shell') {
    edgeT = (x) => shellZig(x, s, seed + 7);
    edgeB = (x) => -shellZig(x + 3.1 * s, s, seed + 8);
    stepL = 0.65 * s;
  } else if (motif === 'blade') {
    endL = (y) => 0.3 * s + BLADE_SLANT * s * (1 - y / ph);
    endR = (y) => 0.3 * s + BLADE_SLANT * s * (y / ph);
    edgeT = () => 0;
    edgeB = () => 0;
  } else if (motif === 'scroll') {
    endL = () => 0.2 * s;
    endR = () => 0.2 * s;
  }
  const stepE = 0.4 * s;
  p.moveTo(endL(0), edgeT(0));
  for (let x = endL(0) + stepL; x < pw - endR(0); x += stepL) p.lineTo(x, edgeT(x));
  for (let y = 0; y <= ph; y += stepE) p.lineTo(pw - endR(y), y + (y === 0 ? edgeT(pw) : 0));
  for (let x = pw - endR(ph) - stepL; x > endL(ph); x -= stepL) p.lineTo(x, ph + edgeB(x));
  for (let y = ph; y >= 0; y -= stepE) p.lineTo(endL(y), y);
  p.closePath();
  return p;
}

interface PaperOut {
  paper: Tex;
  lit: Tex;
  path: Path2D;
}

function bakePaper(G: Geo, M: Material, D: Dress, dpr: number, seed: number): PaperOut {
  const s = G.s;
  const px = 1 / dpr;
  // 그림 가장자리에서 종이까지 4u. 왼쪽 위는 기기 픽셀에 맞춘다 (그만큼 위·왼쪽 여백이 조금 다르다)
  const x0 = Math.floor((G.px - 4 * s) * dpr) / dpr;
  const y0 = Math.floor((G.py - 4 * s) * dpr) / dpr;
  const padX = G.px - x0;
  const padY = G.py - y0;
  const W = Math.ceil((padX + G.pw + 4 * s) * dpr) / dpr;
  const H = Math.ceil((padY + G.ph + 4 * s) * dpr) / dpr;
  const motif = D.motif;
  const path = paperPath(G.pw, G.ph, s, seed, motif);
  const [c, g] = canvas(W, H, dpr);
  g.translate(padX, padY);

  // 종이가 겹친 만큼의 그림자
  g.save();
  g.translate(1.1 * s, 1.6 * s);
  g.fillStyle = M.shadow;
  g.fill(path);
  g.restore();
  // 둘레를 얇게 어둡게 두른다: 해 뜬 싸움터(첫닭의 끝 단계, 울음의 새벽빛)처럼 바닥이 밝아도 종이 끝이 보인다
  g.strokeStyle = M.shadow;
  g.globalAlpha = 0.6;
  g.lineWidth = 1.5 * s;
  g.lineJoin = 'round';
  g.stroke(path);
  g.globalAlpha = 1;
  g.fillStyle = M.paper;
  g.fill(path);

  g.save();
  g.clip(path);
  // 얼룩덜룩 바랜 자리 (밝은 것·어두운 것 두 묶음으로 한 번씩 칠한다)
  for (let pass = 0; pass < 2; pass++) {
    g.beginPath();
    for (let i = 0; i < 46; i++) {
      const lightOne = hash2(i, seed + 24) < 0.4;
      if (lightOne !== (pass === 0)) continue;
      const x = hash2(i, seed + 20) * G.pw;
      const y = hash2(i, seed + 21) * G.ph;
      const rx = (4 + 16 * hash2(i, seed + 22)) * s;
      const ry = (1.5 + 5 * hash2(i, seed + 23)) * s;
      g.moveTo(x + rx, y);
      g.ellipse(x, y, rx, ry, (hash2(i, seed + 26) - 0.5) * 0.5, 0, Math.PI * 2);
    }
    g.fillStyle = pass === 0 ? alpha(M.fibreLight, 0.12) : alpha(M.fibreDark, 0.1);
    g.fill();
  }
  // 발 자국: 종이를 뜬 대발이 남긴 가는 세로 결 (화면 픽셀보다 촘촘하면 얼룩이 되니 간격을 띄운다)
  g.strokeStyle = alpha(M.fibreDark, 0.07);
  g.lineWidth = Math.max(px, 0.3 * s);
  g.beginPath();
  for (let x = 2 * s; x < G.pw; x += Math.max(1.55 * s, 2.6 * px)) {
    const lean = (vnoise(x / (40 * s), seed + 27) - 0.5) * 0.6 * s;
    g.moveTo(x, 0);
    g.lineTo(x + lean, G.ph);
  }
  g.stroke();
  // 발을 엮은 실 자국: 굵고 성긴 가로 결 두 줄
  g.strokeStyle = alpha(M.fibreDark, 0.1);
  g.lineWidth = Math.max(px, 0.5 * s);
  g.beginPath();
  for (let k = 1; k < 3; k++) {
    const y0 = (G.ph * k) / 3 + (hash2(k, seed + 28) - 0.5) * s;
    g.moveTo(0, y0);
    for (let x = 6 * s; x <= G.pw; x += 6 * s) g.lineTo(x, y0 + 0.3 * s * (vnoise(x / (11 * s), seed + 29 + k) * 2 - 1));
  }
  g.stroke();
  // 닥나무 섬유: 짧게 휜 결. 한 가닥이 화면 픽셀 하나보다 가늘지 않게, 색·짙기가 같은 것끼리 묶어 한 번에 긋는다
  const area = (G.pw / s) * (G.ph / s);
  const nF = Math.round(area / 16);
  g.lineCap = 'round';
  const BK = 5;
  for (let b = 0; b < BK * 2; b++) {
    const darkB = b < BK;
    const lvl = b % BK;
    g.beginPath();
    let any = false;
    for (let i = 0; i < nF; i++) {
      const dark = hash2(i, seed + 35) < 0.68;
      if (dark !== darkB) continue;
      if (Math.min(BK - 1, Math.floor(hash2(i, seed + 36) * BK)) !== lvl) continue;
      const x = hash2(i, seed + 30) * G.pw;
      const y = hash2(i, seed + 31) * G.ph;
      const len = (1.4 + 3.8 * hash2(i, seed + 32)) * s;
      const a = (hash2(i, seed + 33) - 0.5) * 2.4;
      const bend = (hash2(i, seed + 34) - 0.5) * len * 0.8;
      const dx = Math.cos(a) * len * 0.5;
      const dy = Math.sin(a) * len * 0.5;
      g.moveTo(x - dx, y - dy);
      g.quadraticCurveTo(x - dy * (bend / len), y + dx * (bend / len), x + dx, y + dy);
      any = true;
    }
    if (!any) continue;
    const k = (lvl + 0.5) / BK;
    g.strokeStyle = darkB ? alpha(M.fibreDark, 0.16 + 0.26 * k) : alpha(M.fibreLight, 0.3 + 0.38 * k);
    g.lineWidth = Math.max(px, (0.3 + 0.18 * k) * s);
    g.stroke();
  }
  // 긴 섬유 몇 가닥
  g.strokeStyle = alpha(M.fibreDark, 0.22);
  g.lineWidth = Math.max(px, 0.3 * s);
  g.beginPath();
  for (let i = 0; i < Math.round(G.pw / (12 * s)); i++) {
    const x = hash2(i, seed + 40) * G.pw;
    const y = hash2(i, seed + 41) * G.ph;
    const len = (8 + 14 * hash2(i, seed + 42)) * s;
    const a = (hash2(i, seed + 43) - 0.5) * 0.9;
    g.moveTo(x, y);
    g.bezierCurveTo(x + len * 0.33, y + Math.sin(a) * len * 0.3 + s, x + len * 0.66, y + Math.sin(a) * len * 0.5 - s, x + len, y + Math.sin(a) * len * 0.4);
  }
  g.stroke();
  // 검버섯
  g.fillStyle = alpha(M.fibreDark, 0.26);
  g.beginPath();
  for (let i = 0; i < Math.round(G.pw / (40 * s)); i++) {
    const x = hash2(i, seed + 50) * G.pw;
    const y = hash2(i, seed + 51) * G.ph;
    const r = Math.max(px, (0.5 + 1.1 * hash2(i, seed + 53)) * s);
    g.moveTo(x + r, y);
    g.arc(x, y, r, 0, Math.PI * 2);
  }
  g.fill();
  // 부적의 괘선: 위아래 두 줄, 닳아서 군데군데 끊겼다
  g.strokeStyle = alpha(M.rule, 0.62);
  const ruleY = [2.2 * s, G.ph - 2.2 * s];
  g.lineWidth = Math.max(px, 0.6 * s);
  g.beginPath();
  for (let k = 0; k < 2; k++) {
    const y0 = ruleY[k]!;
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
  }
  // 왼쪽 머리 괘선 (부적의 머리)
  g.moveTo(5.5 * s, ruleY[0]!);
  g.lineTo(5.6 * s, ruleY[1]!);
  g.stroke();
  if (motif === 'edict') {
    // 어명: 위아래로 끊기지 않은 붉은 괘선 두 줄씩 (굵은 줄 바깥, 가는 줄 안)
    g.strokeStyle = alpha(M.seal, 0.9);
    g.lineWidth = Math.max(px, 0.75 * s);
    g.beginPath();
    for (const y of [1.15 * s, G.ph - 1.15 * s]) {
      g.moveTo(3 * s, y);
      g.lineTo(G.pw - 3 * s, y);
    }
    g.stroke();
    g.lineWidth = Math.max(px, 0.35 * s);
    g.beginPath();
    for (const y of [2.6 * s, G.ph - 2.6 * s]) {
      g.moveTo(3.5 * s, y);
      g.lineTo(G.pw - 3.5 * s, y);
    }
    g.stroke();
  } else if (motif === 'shell') {
    // 알껍데기의 가는 금: 톱니 끝에서 안쪽으로 몇 가닥
    g.strokeStyle = alpha(M.fibreDark, 0.55);
    g.lineWidth = Math.max(px, 0.35 * s);
    g.beginPath();
    for (let i = 0; i < Math.round(G.pw / (22 * s)); i++) {
      const top = hash2(i, seed + 80) < 0.5;
      let x = hash2(i, seed + 81) * G.pw;
      let y = top ? 1.2 * s : G.ph - 1.2 * s;
      g.moveTo(x, y);
      const n = 2 + Math.floor(3 * hash2(i, seed + 82));
      for (let k = 0; k < n; k++) {
        x += (hash2(i * 7 + k, seed + 83) - 0.5) * 4 * s;
        y += (top ? 1 : -1) * (1.2 + 2 * hash2(i * 7 + k, seed + 84)) * s;
        g.lineTo(x, y);
      }
    }
    g.stroke();
  } else if (motif === 'blade') {
    // 벤 자리의 날빛: 위 가장자리를 따라 가는 밝은 줄
    g.strokeStyle = alpha(M.dark ? P.bone : P.paperLit, M.dark ? 0.55 : 0.8);
    g.lineWidth = Math.max(px, 0.45 * s);
    g.beginPath();
    g.moveTo((BLADE_SLANT + 1) * s, 0.6 * s);
    g.lineTo(G.pw - 0.8 * s, 0.6 * s);
    g.stroke();
  }
  // 바랜 가장자리: 안쪽으로만 번진 띠 세 겹, 양 끝은 손때가 더 탔다
  g.strokeStyle = alpha(M.rim, 0.22);
  g.lineWidth = 4.4 * s;
  g.stroke(path);
  g.strokeStyle = alpha(M.rim, 0.36);
  g.lineWidth = 2.2 * s;
  g.stroke(path);
  g.strokeStyle = alpha(M.rim, 0.62);
  g.lineWidth = Math.max(px, 0.9 * s);
  g.stroke(path);
  g.fillStyle = alpha(M.rim, 0.2);
  g.beginPath();
  for (let k = 0; k < 2; k++) {
    const ex = k === 0 ? 0 : G.pw;
    const ey = G.ph * (0.35 + 0.3 * hash2(k, seed + 59));
    g.moveTo(ex + 7 * s, ey);
    g.ellipse(ex, ey, 7 * s, G.ph * 0.7, 0, 0, Math.PI * 2);
  }
  g.fill();
  g.restore();

  // 찢긴 끝의 보풀: 테두리 밖으로 삐져나온 섬유 (벤 종이와 축에 감긴 종이에는 없다)
  if (motif !== 'blade' && motif !== 'scroll') fluff(g, G, M, px, seed);

  const paper: Tex = { c, x: x0, y: y0, w: W, h: H };

  // 울음: 뒤에서 새벽빛을 받은 한지. 빛이 종이를 지나며 결과 섬유가 그림자로 비친다 (종이 그림을 곱해 얹는다)
  const [lc, lg] = canvas(W, H, dpr);
  lg.translate(padX, padY);
  lg.save();
  lg.clip(path);
  lg.fillStyle = M.dark ? mix(P.persimmon, P.dawn, 0.55) : P.dawn;
  lg.fillRect(-padX, -padY, W, H);
  lg.setTransform(1, 0, 0, 1, 0, 0);
  lg.globalCompositeOperation = 'multiply';
  lg.globalAlpha = M.dark ? 0.5 : 1;
  lg.drawImage(c, 0, 0);
  // 곱하면 어두워진다: 결은 남기고 바탕을 새벽빛으로 다시 들어 올린다
  lg.globalCompositeOperation = 'screen';
  lg.globalAlpha = M.dark ? 0.3 : 0.42;
  lg.fillStyle = P.dawnHot;
  lg.fillRect(0, 0, lc.width, lc.height);
  lg.restore();
  const lit: Tex = { c: lc, x: paper.x, y: paper.y, w: W, h: H };
  return { paper, lit, path };
}

/** 찢긴 끝의 보풀 */
function fluff(g: G2, G: Geo, M: Material, px: number, seed: number): void {
  const s = G.s;
  g.strokeStyle = alpha(M.paper, 0.75);
  g.lineWidth = Math.max(px * 0.8, 0.22 * s);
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
}

/** 울음: 종이 뒤에서 번지는 새벽빛 (종이 꼴을 흐린 것) */
function bakeHalo(G: Geo, dpr: number, path: Path2D): Tex {
  const s = G.s;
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
  return { c: hc, x: G.px - hp, y: G.py - hp, w: HW, h: HH };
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
  const padL = 0.7 * H;
  const padR = 1.35 * H;
  const padY = 0.6 * H;
  // 역입: 붓끝이 왼쪽 위에 닿아 뾰족한 어깨를 남기고, 오른쪽 아래로 눌러 배가 불룩하다
  const topStart = -0.08 * H;
  const botStart = 0.2 * H;
  const yc = (x: number): number => {
    const u = x / L;
    return H * 0.5 + H * 0.13 * (fbm(u * 2.1, seed + 1) - 0.5) - H * 0.06 * u + H * 0.025 * Math.sin(u * 3.3 + (seed % 7));
  };
  // 굵기: 먹을 머금은 앞 15% 는 부풀었다가, 85% 까지는 거의 그대로 가고(체력이 어디서 닳든 끝이 굵게 읽히게), 마른 꼬리는 확 가늘다.
  // 그 위에 느린 물결(±1.5u 쯤)과 잔 물결 — 가만히 있을 때 획의 실루엣이 네모로 읽히지 않게
  const thick = (x: number): number => {
    const u = x / L;
    let k: number;
    if (u < 0.15) k = 1.16 - 0.1 * smooth(0, 1, u / 0.15);
    else if (u < 0.55) k = 1.06 - 0.06 * ((u - 0.15) / 0.4);
    else if (u < 0.85) k = 1.0 - 0.07 * ((u - 0.55) / 0.3);
    else if (u < 0.97) k = 0.93 - 0.19 * ((u - 0.85) / 0.12);
    else k = 0.74 - 0.18 * clamp01((u - 0.97) / 0.03);
    return k + 0.16 * (fbm(u * 2.4, seed + 4) - 0.5) + 0.07 * (fbm(u * 6.3, seed + 3) - 0.5);
  };
  // 위아래 가장자리가 저마다 느리게 ±1px 쯤 오르내린다
  const wander = (x: number, sd: number): number => H * 0.06 * (vnoise(x / (26 * s), sd) * 2 - 1);
  // 붓을 눌러 멈춘 배 (아래로), 붓끝이 들어온 어깨 (위로 살짝)
  const belly = (x: number): number => 0.14 * H * Math.exp(-Math.pow((x - 0.6 * H) / (0.55 * H), 2));
  const shoulder = (x: number): number => 0.06 * H * Math.exp(-Math.pow((x - 0.12 * H) / (0.3 * H), 2));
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
    const c = clamp01((x - topStart) / (0.2 * H));
    const k = Math.sqrt(1 - (1 - c) * (1 - c));
    return yc(x) - H * 0.5 * thick(x) * k - shoulder(x) + rough(x, seed + 11) + wander(x, seed + 41) + bite(x, seed + 13);
  };
  const bot = (x: number): number => {
    const c = clamp01((x - botStart) / (0.95 * H));
    const k = Math.sqrt(1 - (1 - c) * (1 - c));
    return yc(x) + H * 0.5 * thick(x) * k + belly(x) + rough(x, seed + 17) + wander(x, seed + 43) - bite(x, seed + 19);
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
  // 머리의 아래 왼쪽: 붓끝 자리에서 배로 비스듬히 내려온다
  path.quadraticCurveTo(-0.02 * H, yc(0) + 0.32 * H, topStart, yc(topStart));
  path.closePath();
  return { path, padL, padR, padY, top, bot, yc };
}

interface StrokeOut {
  stroke: Tex;
  profX0: number;
  profTop: Float32Array;
  profBot: Float32Array;
}

/**
 * 획 그림의 자리. 왼쪽 위를 기기 픽셀에 맞춰 두어 1:1 로 찍히게 한다 (반 픽셀에 걸치면 나눠 찍은 조각의 이음매가 보인다).
 * ox, oy = 그림 왼쪽 위에서 획 자리(sx0, sy)까지
 */
export function strokeBox(G: Geo, sh: { padL: number; padR: number; padY: number }, dpr: number): { W: number; Hc: number; x: number; y: number; ox: number; oy: number } {
  const x = Math.floor((G.sx0 - sh.padL) * dpr) / dpr;
  const y = Math.floor((G.sy - sh.padY) * dpr) / dpr;
  const ox = G.sx0 - x;
  const oy = G.sy - y;
  return { W: Math.ceil((ox + G.L + sh.padR) * dpr) / dpr, Hc: Math.ceil((oy + G.sh + sh.padY) * dpr) / dpr, x, y, ox, oy };
}

/** 획 몸통 안의 한 줄 (v = 0 위 … 1 아래) 을 따라 긋는 길 */
function trackPath(g: G2, sh: StrokeShape, v: number, x0: number, x1: number, step: number, wob: number, wseed: number, scale: number): void {
  g.moveTo(x0, sh.top(x0) + (sh.bot(x0) - sh.top(x0)) * v);
  for (let x = x0 + step; x <= x1; x += step) {
    const vv = v + wob * (vnoise(x / scale, wseed) - 0.5);
    g.lineTo(x, sh.top(x) + (sh.bot(x) - sh.top(x)) * vv);
  }
}

function bakeStroke(G: Geo, M: Material, dpr: number, seed: number, sh: StrokeShape): StrokeOut {
  const H = G.sh;
  const L = G.L;
  const s = G.s;
  const px = 1 / dpr;
  const box = strokeBox(G, sh, dpr);
  const W = box.W;
  const Hc = box.Hc;
  const place = (c: HTMLCanvasElement): Tex => ({ c, x: box.x, y: box.y, w: W, h: Hc });

  const dense = M.inkLight ? mix(M.ink, P.white, 0.3) : mix(M.ink, P.ink, 0.26);
  const thin = M.inkLight ? mix(M.ink, M.paper, 0.4) : mix(M.ink, M.paper, 0.36);

  // ── 본 획 ──
  const [c, g] = canvas(W, Hc, dpr);
  g.translate(box.ox, box.oy);
  g.fillStyle = M.ink;
  g.fill(sh.path);
  g.save();
  g.clip(sh.path);
  // 머리에 고인 먹 (눌러 멈춘 배 쪽으로 쏠렸다)
  g.fillStyle = alpha(dense, 0.5);
  g.beginPath();
  g.ellipse(0.5 * H, sh.yc(0.5 * H) + 0.1 * H, 0.95 * H, 0.58 * H, 0.12, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = alpha(dense, 0.42);
  g.beginPath();
  g.ellipse(0.3 * H, sh.yc(0.3 * H) + 0.16 * H, 0.42 * H, 0.42 * H, 0, 0, Math.PI * 2);
  g.fill();
  // 먹이 덜 빠진 몸통 앞쪽 (머리에서 길게 옅어진다)
  g.fillStyle = alpha(dense, 0.16);
  g.beginPath();
  g.ellipse(0.2 * L, sh.yc(0.2 * L), 0.22 * L, 0.5 * H, 0, 0, Math.PI * 2);
  g.fill();
  // 붓털이 남긴 넓은 결: 획 끝까지 이어지는 짙고 옅은 띠 세 줄 (멀리서도 붓 자국으로 읽히게)
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const bands: Array<[number, number, string, number, number]> = [
    [0.2 + 0.08 * hash2(1, seed + 27), 0.13, dense, 0.2, 0.02],
    [0.55 + 0.08 * hash2(2, seed + 27), 0.16, thin, 0.22, 0.12],
    [0.84, 0.08, dense, 0.18, 0.05],
  ];
  for (let b = 0; b < bands.length; b++) {
    const [v, wv, col, a, u0] = bands[b]!;
    g.strokeStyle = alpha(col, a);
    g.lineWidth = H * wv;
    g.beginPath();
    trackPath(g, sh, v, L * u0, L * 0.98, 4 * s, 0.08, seed + 28 + b, 34 * s);
    g.stroke();
  }
  // 붓털 하나하나의 결: 끝까지 가는 긴 줄과 중간에 끊기는 짧은 줄
  const R1 = 11;
  for (let r = 0; r < 30; r++) {
    const v = hash2(r, seed + 30);
    const longOne = r < 9;
    const xa = longOne ? hash2(r, seed + 31) * L * 0.08 : hash2(r, seed + 31) * L * 0.95;
    const len = longOne ? L : L * (0.06 + 0.42 * hash2(r, seed + 32));
    const darkOne = hash2(r, seed + 33) < 0.6;
    g.strokeStyle = darkOne ? alpha(dense, 0.16 + 0.12 * hash2(r, seed + 34)) : alpha(thin, 0.16 + 0.14 * hash2(r, seed + 34));
    g.lineWidth = Math.max(px, (H / R1) * (0.22 + 0.45 * hash2(r, seed + 35)));
    g.beginPath();
    trackPath(g, sh, v, xa, Math.min(L, xa + len), 5 * s, 0.05, seed + 300 + r, 26 * s);
    g.stroke();
  }
  g.restore();
  // 가장자리에 먹이 몰린 테두리 (먹이 있는 곳에만)
  g.save();
  g.globalCompositeOperation = 'source-atop';
  g.strokeStyle = alpha(dense, 0.55);
  g.lineWidth = Math.max(1.2 * px, 0.6 * s);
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
    const r = Math.max(0.6 * px, (0.3 + 0.6 * hash2(i, seed + 38) * hash2(i, seed + 39)) * s);
    g.moveTo(x + r, y);
    g.arc(x, y, r, 0, Math.PI * 2);
  }
  g.fill();
  // 마른 붓(비백): 획의 뒤쪽과 위아래 가장자리에서 붓털 사이로 종이가 드러난다.
  // 틈은 양 끝이 가늘어지는 길쭉한 잎 꼴이고, 조금씩 흔들리고, 빠진 정도가 저마다 다르다. 끝으로 갈수록 길어진다
  g.save();
  g.globalCompositeOperation = 'destination-out';
  const GAP_A = [0.5, 0.68, 0.84, 1];
  const gaps: Path2D[] = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
  const R2 = Math.max(9, Math.round((H * dpr) / 1.5));
  const lens = (p: Path2D, x1: number, x2: number, v: number, half: number, ws: number): void => {
    const n = 6;
    const ys: number[] = lensYs;
    const ws2: number[] = lensWs;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = x1 + (x2 - x1) * t;
      ys[i] = sh.top(x) + (sh.bot(x) - sh.top(x)) * v + 0.32 * s * (vnoise(x / (3.2 * s), ws) * 2 - 1);
      ws2[i] = half * Math.pow(Math.sin(Math.PI * t), 0.6);
    }
    p.moveTo(x1, ys[0]!);
    for (let i = 1; i <= n; i++) p.lineTo(x1 + ((x2 - x1) * i) / n, ys[i]! - ws2[i]!);
    for (let i = n - 1; i >= 1; i--) p.lineTo(x1 + ((x2 - x1) * i) / n, ys[i]! + ws2[i]!);
    p.closePath();
  };
  for (let r = 0; r < R2; r++) {
    const v = (r + 0.5) / R2;
    const e = Math.abs(v - 0.5) * 2;
    let x = L * (0.3 + 0.2 * hash2(r, seed + 40)) - (e > 0.74 ? L * (0.12 + 0.1 * hash2(r, seed + 44)) : 0);
    let k = 0;
    const rowHalf = (H / R2) * (0.3 + 0.95 * hash2(r, seed + 41)) * 0.5;
    while (x < L + 1.2 * H) {
      const u = x / L;
      const hl = hash2(k, seed + 42 + r * 7);
      const len = H * (0.2 + 3.2 * hl * hl) * (1 + 0.9 * u * u);
      const p = dryness(u) * (0.42 + 0.58 * e * e) * 1.1 + (e > 0.84 ? 0.1 * smooth(0.12, 0.55, u) : 0) + (u > 0.97 ? 0.25 : 0);
      if (hash2(k, seed + 43 + r * 13) < p) {
        const half = Math.max(0.45 * px, rowHalf * (0.75 + 0.5 * hash2(k, seed + 45 + r)) * (1 + 0.5 * dryness(u)));
        const bucket = Math.min(3, Math.floor(hash2(k, seed + 46 + r * 3) * 4 + dryness(u)));
        lens(gaps[bucket]!, x, x + len * 0.9, v, half, seed + 500 + r);
      }
      x += len;
      k++;
    }
  }
  for (let b = 0; b < 4; b++) {
    g.fillStyle = `rgba(0,0,0,${GAP_A[b]})`;
    g.fill(gaps[b]!);
  }
  // 한지가 먹을 덜 먹은 잔 점: 고르게 뿌리지 않고 군데군데 몰려 있다
  const nG = Math.round((L * H) / (5 * s * s));
  g.fillStyle = 'rgba(0,0,0,0.32)';
  g.beginPath();
  for (let i = 0; i < nG; i++) {
    const x = hash2(i, seed + 50) * L;
    const dens = vnoise(x / (16 * s), seed + 55);
    if (hash2(i, seed + 54) > 0.2 + 0.9 * dens * dens) continue;
    const y = sh.top(x) + (sh.bot(x) - sh.top(x)) * hash2(i, seed + 51);
    const r = Math.max(0.55 * px, (0.22 + 0.36 * hash2(i, seed + 52)) * s);
    g.moveTo(x + r, y);
    g.arc(x, y, r, 0, Math.PI * 2);
  }
  g.fill();
  g.restore();
  const stroke = place(c);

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
  return { stroke, profX0: G.sx0 - sh.padL, profTop, profBot };
}

/** 같은 꼴, 짙은 먹 (단계마다 덧칠) */
function bakeDeep(stroke: Tex, M: Material, dpr: number): Tex {
  const [dc, dg] = canvas(stroke.w, stroke.h, dpr);
  dg.setTransform(1, 0, 0, 1, 0, 0);
  dg.drawImage(stroke.c, 0, 0);
  dg.globalCompositeOperation = 'source-in';
  dg.fillStyle = M.deep;
  dg.fillRect(0, 0, dc.width, dc.height);
  return { c: dc, x: stroke.x, y: stroke.y, w: stroke.w, h: stroke.h };
}
const lensYs: number[] = [];
const lensWs: number[] = [];

/** 획의 꼴을 grow 만큼 부풀린 대강의 꼴 (번짐용: 성기게 짚는다) */
function haloPath(sh: StrokeShape, L: number, H: number, s: number, grow: number): Path2D {
  const p = new Path2D();
  const st = Math.max(2, 3 * s);
  const x0 = 0.15 * H;
  const xh = -0.1 * H - grow;
  const xb = 0.6 * H;
  p.moveTo(xh, sh.yc(0));
  p.quadraticCurveTo(xh, sh.top(x0) - grow, x0, sh.top(x0) - grow);
  for (let x = x0 + st; x < L; x += st) p.lineTo(x, sh.top(x) - grow);
  const t0 = sh.top(L) - grow;
  const b0 = sh.bot(L) + grow;
  p.lineTo(L, t0);
  p.quadraticCurveTo(L + 0.9 * H + grow, (t0 + b0) * 0.5, L, b0);
  for (let x = L - st; x > xb; x -= st) p.lineTo(x, sh.bot(x) + grow);
  p.quadraticCurveTo(xh, sh.bot(xb) + grow, xh, sh.yc(0));
  p.closePath();
  return p;
}

/** 젖은 먹: 마른 틈 없이 꽉 찼고, 붓털 결이 짙게 보이고, 둘레의 종이로 먹이 번졌다 (번진 털 같은 결) */
function bakeWet(G: Geo, M: Material, dpr: number, seed: number, sh: StrokeShape): Tex {
  const H = G.sh;
  const L = G.L;
  const s = G.s;
  const px = 1 / dpr;
  const box = strokeBox(G, sh, dpr);
  const [wc, wg] = canvas(box.W, box.Hc, dpr);
  wg.translate(box.ox, box.oy);
  wg.lineJoin = 'round';
  wg.lineCap = 'round';
  // 번짐: 획 둘레 0.3H 까지 옅게, 그 끝은 한지 섬유를 타고 가늘게 뻗는다
  const bleed = 0.3 * H;
  // (긴 꼴을 굵은 선으로 긋는 것보다 부풀린 꼴을 채우는 것이 훨씬 싸다)
  wg.fillStyle = alpha(M.wetRim, 0.3);
  wg.fill(haloPath(sh, L, H, s, bleed));
  wg.fill(haloPath(sh, L, H, s, bleed * 0.5));
  wg.strokeStyle = alpha(M.wetRim, 0.5);
  wg.lineWidth = Math.max(px, 0.32 * s);
  wg.beginPath();
  for (let i = 0; i < L / (1.3 * s); i++) {
    const x = i * 1.3 * s + hash2(i, seed + 60) * s;
    if (hash2(i, seed + 61) > 0.6) continue;
    const up = hash2(i, seed + 62) < 0.5;
    const y0 = up ? sh.top(x) : sh.bot(x);
    const len = bleed * (0.6 + 0.9 * hash2(i, seed + 63));
    const a = (up ? -1 : 1) * (Math.PI / 2 + (hash2(i, seed + 64) - 0.5) * 1.4);
    wg.moveTo(x, y0);
    wg.lineTo(x + Math.cos(a) * len, y0 + Math.sin(a) * len);
  }
  wg.stroke();
  // 몸통: 꽉 찬 젖은 먹에 짙은 붓털 결
  wg.fillStyle = M.wet;
  wg.fill(sh.path);
  wg.save();
  wg.clip(sh.path);
  for (let r = 0; r < 14; r++) {
    const v = (r + 0.5) / 14 + (hash2(r, seed + 65) - 0.5) * 0.05;
    const darkOne = hash2(r, seed + 66) < 0.55;
    wg.strokeStyle = darkOne ? alpha(M.wetRim, 0.32 + 0.2 * hash2(r, seed + 67)) : alpha(M.ink, 0.18 + 0.12 * hash2(r, seed + 67));
    wg.lineWidth = Math.max(px, (H / 14) * (0.35 + 0.5 * hash2(r, seed + 68)));
    wg.beginPath();
    trackPath(wg, sh, v, 0, L + 0.2 * H, 5 * s, 0.05, seed + 700 + r, 22 * s);
    wg.stroke();
  }
  wg.restore();
  // 먹이 몰린 테두리
  wg.strokeStyle = M.wetRim;
  wg.lineWidth = Math.max(px, 0.5 * s);
  wg.stroke(sh.path);
  return { c: wc, x: box.x, y: box.y, w: box.W, h: box.Hc };
}

interface GhostOut {
  /** 곧 떨어질 칸을 물들이는 빛깔 (타는 앞자락) */
  front: string;
  ghost: Tex[];
  stain: Tex;
  dpr: number;
  seed: number;
  cell: number;
  cellX0: number;
  cellY0: number;
  cols: number;
  rows: number;
  cellT: Float32Array;
}

/** 탄 자리 1: 얼룩과 부서지는 칸의 때 */
function bakeGhostCells(G: Geo, M: Material, dpr: number, seed: number, sh: StrokeShape): GhostOut {
  const H = G.sh;
  const s = G.s;
  const box = strokeBox(G, sh, dpr);
  const W = box.W;
  const Hc = box.Hc;

  // 얼룩: 먹이 닿았던 꼴 전체 (마른 붓의 틈까지 그슬렸다)
  const [sc, sg] = canvas(W, Hc, dpr);
  sg.translate(box.ox, box.oy);
  sg.fillStyle = M.stain;
  sg.fill(sh.path);
  ghostGrain(sg, G, sh, seed, 0.35);

  // 부서지는 칸: 칸마다 떨어지는 때를 정한다. 재료의 방향(아래로·위로)을 조금 따르고, 나머지는 부드러운 2차원 잡음:
  // 군데군데 구멍이 먼저 뚫리고 그 둘레로 번져 나간다 (칸마다 따로 뽑으면 낡은 화면의 네모 점처럼 흩어진다)
  const cell = Math.max(2.5, 3 * s);
  const cols = Math.ceil(W / cell);
  const rows = Math.ceil(Hc / cell);
  const cellT = new Float32Array(cols * rows);
  const bias = M.crumbleBias;
  const L = G.L;
  for (let ci = 0; ci < cols; ci++) {
    const x = (ci + 0.5) * cell - box.ox;
    const xc = Math.max(0, Math.min(L, x));
    const t = sh.top(xc);
    const b = sh.bot(xc);
    for (let ri = 0; ri < rows; ri++) {
      const y = (ri + 0.5) * cell - box.oy;
      const inside = x > -0.2 * H && x < L + 1.3 * H && y > t - 0.6 * cell && y < b + 0.6 * cell;
      if (!inside) {
        cellT[ri * cols + ci] = 2;
        continue;
      }
      const v = clamp01((y - t) / Math.max(1e-3, b - t));
      const dir = M.crumbleDir > 0 ? v : M.crumbleDir < 0 ? 1 - v : 0.5;
      const big = vnoise2(x / (7 * s), y / (5 * s), seed + 160);
      const fine = vnoise2(x / (2.6 * s), y / (2.6 * s), seed + 162);
      const n = clamp01((0.6 * big + 0.28 * fine + 0.12 * hash2(ci * 977 + ri, seed + 161) - 0.5) * 1.7 + 0.5);
      cellT[ri * cols + ci] = 0.02 + 0.94 * clamp01(bias * dir + (1 - bias) * n);
    }
  }
  return { ghost: [], stain: { c: sc, x: box.x, y: box.y, w: W, h: Hc }, dpr, seed, cell, cellX0: box.x, cellY0: box.y, cols, rows, cellT, front: frontOf(M) };
}

function ghostGrain(cg: G2, G: Geo, sh: StrokeShape, seed: number, a: number): void {
  const s = G.s;
  const L = G.L;
  const nG = Math.round((L * G.sh) / (5 * s * s));
  cg.save();
  cg.globalCompositeOperation = 'destination-out';
  cg.fillStyle = `rgba(0,0,0,${a})`;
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
}

/** 탄 자리 바탕의 짙기와, 원래 획의 결을 어떤 빛으로 얼마나 비치게 하나 (재료마다) */
function ghostBase(M: Material): { body: number; grainColor: string; grain: number } {
  switch (M.edge) {
    // 서리와 금박은 남은 획과 빛깔이 확 달라야 잃은 만큼이 읽힌다: 바탕을 꽉 채우고 붓 결은 그늘로만
    case 'frost':
      return { body: 0.95, grainColor: M.ghostLo, grain: 0.2 };
    case 'gold':
      return { body: 0.96, grainColor: M.ghostLo, grain: 0.22 };
    default:
      return { body: 0.6, grainColor: M.ghost, grain: 0.55 };
  }
}

/** 탄 자리 2: 꼴 전체를 옅게 + 원래 획의 결(마른 붓 자국까지)을 짙게. 마른 끝에서도 덩어리가 되지 않는다 */
function bakeGhostBody(G: Geo, M: Material, dpr: number, seed: number, sh: StrokeShape, stroke: Tex): Tex {
  const box = strokeBox(G, sh, dpr);
  const W = box.W;
  const Hc = box.Hc;
  const base = ghostBase(M);
  const [gc, gg] = canvas(W, Hc, dpr);
  gg.translate(box.ox, box.oy);
  gg.globalAlpha = base.body;
  gg.fillStyle = M.ghost;
  gg.fill(sh.path);
  gg.globalAlpha = 1;
  const [tc, tg] = canvas(W, Hc, dpr);
  tg.setTransform(1, 0, 0, 1, 0, 0);
  tg.drawImage(stroke.c, 0, 0);
  tg.globalCompositeOperation = 'source-in';
  tg.fillStyle = base.grainColor;
  tg.fillRect(0, 0, tc.width, tc.height);
  gg.save();
  gg.setTransform(1, 0, 0, 1, 0, 0);
  gg.globalAlpha = base.grain;
  gg.drawImage(tc, 0, 0);
  gg.restore();
  ghostGrain(gg, G, sh, seed, 0.25);
  gg.save();
  gg.globalCompositeOperation = 'source-atop';
  ghostDetail(gg, M, sh, G.L, G.s, seed, dpr);
  gg.restore();
  return { c: gc, x: box.x, y: box.y, w: W, h: Hc };
}

/** 같은 꼴을 한 빛깔로 칠한 그림 (빛이 쓸고 지나가는 자리에 찍는다) */
function litCopy(t: Tex, color: string): Tex {
  const c = document.createElement('canvas');
  c.width = t.c.width;
  c.height = t.c.height;
  const g = c.getContext('2d')!;
  g.drawImage(t.c, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  return { c, x: t.x, y: t.y, w: t.w, h: t.h };
}

/** 타는 앞자락의 빛깔: 불씨는 달아오른 감빛, 나머지는 재료의 짙은 빛 (구멍 둘레가 그을린다) */
function frontOf(M: Material): string {
  return M.edge === 'ember' ? alpha(P.persimmon, 0.6) : alpha(M.ghostLo, 0.5);
}

/** 칸 i 의 다섯모 조각 (네모 칸이 그대로 보이지 않게 꼭짓점이 어긋났다. grow 만큼 부풀린다) */
function cellPoly(g: G2, o: GhostOut, i: number, grow: number): void {
  const { cell, cols, seed } = o;
  const ci = i % cols;
  const ri = (i - ci) / cols;
  const cx = ci * cell + cell / 2 + (hash01(i * 13 + seed) - 0.5) * 0.35 * cell;
  const cy = ri * cell + cell / 2 + (hash01(i * 17 + seed) - 0.5) * 0.35 * cell;
  const a0 = hash01(i * 7 + seed) * 6.283;
  for (let q = 0; q < 5; q++) {
    const a = a0 + (q * 6.283) / 5 + (hash01(i * 31 + q * 5 + seed) - 0.5) * 0.9;
    const r = cell * (0.62 + 0.4 * hash01(i * 23 + q * 3 + seed)) * grow;
    if (q === 0) g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    else g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
}

/**
 * 부서지는 k 번째 그림: 앞 그림에서 그 사이에 떨어진 칸을 뺀다 (한 프레임에 몇 장씩 나눠 굽는다).
 * 다음에 떨어질 칸은 미리 물들인다: 구멍 둘레로 타는 앞자락이 번져 나가는 것처럼 보인다
 */
function bakeGhostStage(o: GhostOut, k: number): Tex {
  const prevT = o.ghost[k - 1]!;
  const prev = prevT.c;
  const { cellT, dpr } = o;
  const [kc, kg] = canvas(prevT.w, prevT.h, dpr);
  kg.setTransform(1, 0, 0, 1, 0, 0);
  kg.drawImage(prev, 0, 0);
  kg.setTransform(dpr, 0, 0, dpr, 0, 0);
  kg.globalCompositeOperation = 'destination-out';
  kg.fillStyle = '#000';
  kg.beginPath();
  const lo = (k - 1) / GHOST_STAGES;
  const hi = k / GHOST_STAGES;
  for (let i = 0; i < cellT.length; i++) {
    const T = cellT[i]!;
    if (T < lo || T >= hi) continue;
    cellPoly(kg, o, i, 1);
  }
  kg.fill();
  // 앞 그림이 물들인 자리는 이제 떨어졌다. 남은 것 중 다음에 떨어질 칸을 물들인다 (남은 그림 위에만)
  kg.globalCompositeOperation = 'source-atop';
  kg.fillStyle = o.front;
  kg.beginPath();
  const nx = (k + 1) / GHOST_STAGES;
  for (let i = 0; i < cellT.length; i++) {
    const T = cellT[i]!;
    if (T < hi || T >= nx) continue;
    cellPoly(kg, o, i, 0.85);
  }
  kg.fill();
  return { c: kc, x: prevT.x, y: prevT.y, w: prevT.w, h: prevT.h };
}

/** 탄 자리의 결: 재료마다 다르다 (원래 획의 꼴 안에서만 그린다) */
function ghostDetail(g: G2, M: Material, sh: StrokeShape, L: number, s: number, seed: number, dpr: number): void {
  const px = 1 / dpr;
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
      g.beginPath();
      for (let i = 0; i < L / (5 * s); i++) {
        const [x, y] = at(i, 0);
        const rx = (1 + 2.5 * hash01(i * 3 + seed)) * s;
        g.moveTo(x + rx, y);
        g.ellipse(x, y, rx, (0.6 + 1.4 * hash01(i * 5 + seed)) * s, 0, 0, Math.PI * 2);
      }
      g.fill();
      g.strokeStyle = alpha(M.ghostHi, 0.6);
      g.lineWidth = 0.36 * s;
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
        const r = (0.25 + 0.45 * hash2(i, seed + 92)) * s;
        g.moveTo(x + r, y);
        g.arc(x, y, r, 0, Math.PI * 2);
      }
      g.fill();
      break;
    }
    case 'frost': {
      // 얼어붙은 자리: 서리가 덮어 희뿌옇다. 짙은 돌판 테두리, 모나게 갈라진 얼음 금, 흰 서리꽃과 모난 서리 더께
      g.fillStyle = alpha(M.ghostHi, 0.42);
      g.beginPath();
      for (let i = 0; i < L / (4.2 * s); i++) {
        const [x, y] = at(i, 30);
        const r = (1.2 + 2.2 * hash2(i, seed + 120)) * s;
        const a0 = hash2(i, seed + 122) * 6.283;
        for (let q = 0; q < 4; q++) {
          const a = a0 + q * 1.571 + (hash2(i * 4 + q, seed + 123) - 0.5) * 0.9;
          const rr = r * (0.55 + 0.6 * hash2(i * 4 + q, seed + 124));
          if (q === 0) g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.7);
          else g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.7);
        }
        g.closePath();
      }
      g.fill();
      g.strokeStyle = alpha(M.ghostLo, 0.6);
      g.lineWidth = Math.max(px, 0.45 * s);
      g.lineJoin = 'miter';
      g.beginPath();
      for (let i = 0; i < L / (5.5 * s); i++) {
        let [x, y] = at(i, 10);
        g.moveTo(x, y);
        // 금은 한 방향으로 번개 꼴로 꺾이며 뻗는다 (꺾는 쪽을 번갈아: 같은 쪽으로 감겨 글자처럼 말리지 않게)
        let a = (hash2(i, seed + 95) - 0.5) * 2.4;
        const turn = hash2(i, seed + 99) < 0.5 ? -1 : 1;
        for (let k = 0; k < 4; k++) {
          const len = (1.6 + 2.4 * hash2(i * 5 + k, seed + 96)) * s;
          x += Math.cos(a) * len;
          y += Math.sin(a) * len;
          g.lineTo(x, y);
          a += (k % 2 === 0 ? turn : -turn) * (0.6 + 0.5 * hash2(i * 5 + k, seed + 98));
        }
      }
      g.stroke();
      g.lineJoin = 'round';
      g.strokeStyle = alpha(M.ghostHi, 0.95);
      g.lineWidth = Math.max(px, 0.4 * s);
      g.beginPath();
      for (let i = 0; i < L / (3.6 * s); i++) {
        const [x, y] = at(i, 0);
        const r = (1 + 1.4 * hash2(i, seed + 93)) * s;
        const a0 = hash2(i, seed + 94) * Math.PI;
        for (let k = 0; k < 3; k++) {
          const a = a0 + (k * Math.PI) / 3;
          g.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r);
          g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
      }
      g.stroke();
      // 돌판 테두리: 원래 획의 꼴을 따라 (안쪽 반만 남는다)
      g.strokeStyle = alpha(M.ghostLo, 0.9);
      g.lineWidth = 2 * Math.max(px, 0.75 * s);
      g.stroke(sh.path);
      break;
    }
    case 'ink': {
      // 다시 젖어 고인 먹: 짙은 웅덩이와 옅은 테
      for (let pass = 0; pass < 2; pass++) {
        g.fillStyle = alpha(pass === 0 ? M.ghostLo : M.ghostHi, 0.3);
        g.beginPath();
        for (let i = 0; i < L / (4 * s); i++) {
          if ((hash2(i, seed + 97) < 0.6) !== (pass === 0)) continue;
          const [x, y] = at(i, 0);
          const rx = (1.4 + 3 * hash2(i, seed + 98)) * s;
          g.moveTo(x + rx, y);
          g.ellipse(x, y, rx, (0.8 + 1.6 * hash2(i, seed + 99)) * s, 0, 0, Math.PI * 2);
        }
        g.fill();
      }
      break;
    }
    case 'feather': {
      // 깃: 가운데 깃대에서 비스듬히 뻗은 깃가지
      g.strokeStyle = alpha(M.ghostHi, 0.6);
      g.lineWidth = 0.3 * s;
      g.beginPath();
      for (let x = 0; x < L; x += 1.3 * s) {
        const mid = (sh.top(x) + sh.bot(x)) * 0.5;
        const half = (sh.bot(x) - sh.top(x)) * 0.5;
        const j = (hash01(Math.floor(x * 7) + seed) - 0.5) * s;
        g.moveTo(x, mid);
        g.lineTo(x + half * 0.7 + j, mid - half * 0.92);
        g.moveTo(x, mid);
        g.lineTo(x + half * 0.7 - j, mid + half * 0.92);
      }
      g.stroke();
      g.strokeStyle = alpha(M.ghostLo, 0.6);
      g.lineWidth = 0.45 * s;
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
      // 두드려 편 금박: 비스듬히 빛을 받는 너른 면, 구김마다 짙은 골과 밝은 등, 작은 반짝임 (네모 조각은 없다)
      const H = sh.bot(L * 0.5) - sh.top(L * 0.5);
      g.fillStyle = alpha(M.ghostHi, 0.32);
      g.beginPath();
      for (let x = (hash2(1, seed + 108) * 14 - 10) * s; x < L; x += (12 + 18 * hash2(Math.floor(x), seed + 109)) * s) {
        const w = (3 + 5 * hash2(Math.floor(x), seed + 110)) * s;
        const lean = 0.55 * H;
        g.moveTo(x, -H);
        g.lineTo(x + w, -H);
        g.lineTo(x + w - lean * 3, 2 * H);
        g.lineTo(x - lean * 3, 2 * H);
        g.closePath();
      }
      g.fill();
      for (let pass = 0; pass < 2; pass++) {
        g.strokeStyle = pass === 0 ? alpha(M.ghostLo, 0.6) : alpha(M.ghostHi, 0.9);
        g.lineWidth = Math.max(px, (pass === 0 ? 0.45 : 0.36) * s);
        const ox = pass === 0 ? 0 : 0.55 * s;
        const oy = pass === 0 ? 0 : -0.55 * s;
        g.beginPath();
        for (let i = 0; i < L / (4.5 * s); i++) {
          let [x, y] = at(i, 10);
          g.moveTo(x + ox, y + oy);
          let a = (hash2(i, seed + 104) - 0.5) * 2.8;
          for (let k = 0; k < 3; k++) {
            const len = (1.4 + 2.2 * hash2(i * 5 + k, seed + 105)) * s;
            x += Math.cos(a) * len;
            y += Math.sin(a) * len;
            g.lineTo(x + ox, y + oy);
            a += (hash2(i * 5 + k, seed + 106) - 0.5) * 2.6;
          }
        }
        g.stroke();
      }
      g.fillStyle = M.hot2;
      g.beginPath();
      for (let i = 0; i < L / (9 * s); i++) {
        const [x, y] = at(i, 20);
        const r = Math.max(px * 0.8, 0.45 * s);
        g.moveTo(x + r, y);
        g.arc(x, y, r, 0, Math.PI * 2);
      }
      g.fill();
      break;
    }
    case 'shadow':
    default: {
      // 그림자: 연기처럼 감도는 옅은 결
      g.strokeStyle = alpha(M.ghostHi, 0.32);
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

/**
 * 이 글꼴(과 그 뒤를 받치는 글꼴)로 글자가 그려지는가. 어느 글꼴에도 없는 글자는 빈 네모(두부)나 빈칸으로 나오는데,
 * 그 모양은 아무 글꼴에도 없는 글자(사적 영역)와 같다. 굽는 때에 한 번만 본다.
 */
function glyphDrawable(glyph: string, font: string): boolean {
  const probe = (ch: string): Uint8ClampedArray => {
    const c = document.createElement('canvas');
    c.width = c.height = 24;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.font = `900 20px ${font}`;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.fillStyle = '#000';
    g.fillText(ch, 12, 12);
    return g.getImageData(0, 0, 24, 24).data;
  };
  try {
    const a = probe(glyph);
    const b = probe('\u{10FFFD}');
    let ink = 0;
    let diff = 0;
    for (let i = 3; i < a.length; i += 4) {
      if (a[i]! > 40) ink++;
      if (Math.abs(a[i]! - b[i]!) > 40) diff++;
    }
    return ink > 6 && diff > 6;
  } catch {
    return true;
  }
}

/** 인장에 새길 수 있는 글자인가: 한글 한 음절 (가 U+AC00 ~ 힣 U+D7A3). 아니면 닭발을 새긴다 */
export function isSealSyllable(text: string): boolean {
  if (text.length !== 1) return false;
  const cp = text.charCodeAt(0);
  return cp >= 0xac00 && cp <= 0xd7a3;
}

/** 글자를 그릴 수 없을 때 새기는 닭발 (세 발가락과 며느리발톱) */
function carveFoot(g: G2, S: number, color: string): void {
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = S * 0.085;
  const cy = S * 0.06;
  g.beginPath();
  g.moveTo(0, cy);
  g.lineTo(-S * 0.24, -S * 0.22);
  g.moveTo(0, cy);
  g.lineTo(S * 0.02, -S * 0.29);
  g.moveTo(0, cy);
  g.lineTo(S * 0.25, -S * 0.2);
  g.moveTo(0, cy);
  g.lineTo(-S * 0.02, S * 0.27);
  g.moveTo(-S * 0.01, S * 0.15);
  g.lineTo(-S * 0.15, S * 0.21);
  g.stroke();
}

/** 큰 인장의 테가 끊긴 자리 (위 · 오른쪽 · 아래 · 왼쪽) */
const SEAL_CUTS = [
  [0.67, 0.77],
  [0, 0],
  [0.6, 0.71],
  [0, 0],
] as const;

/** 둥근 도장 (해 인장): 테두리가 조금씩 어긋난 원 */
function stampRound(g: G2, S: number, seed: number): void {
  const n = 28;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = S * (0.5 + (hash2(i, seed + 1) - 0.5) * 0.03);
    if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
}

/** 둥근 인장의 안쪽 테: 해의 둘레 (닳아서 두 군데 끊겼다) */
function stampRing(g: G2, S: number, color: string, lw: number, inset: number): void {
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.beginPath();
  g.arc(0, 0, S / 2 - inset, -1.2, 1.9);
  g.moveTo(Math.cos(2.15) * (S / 2 - inset), Math.sin(2.15) * (S / 2 - inset));
  g.arc(0, 0, S / 2 - inset, 2.15, 4.75);
  g.stroke();
}

function bakeSeal(G: Geo, M: Material, dpr: number, glyph: string, font: string, seed: number, round: boolean): { seal: HTMLCanvasElement; box: number } {
  const S = G.sealSize;
  const box = S * 1.35;
  const [c, g] = canvas(box, box, dpr);
  g.translate(box / 2, box / 2);
  g.rotate(-0.075);
  if (round) stampRound(g, S, seed);
  else stampSquare(g, S, seed);
  g.fillStyle = M.seal;
  g.fill();
  stampInk(g, S, seed);
  // 안쪽 테 (닳아서 두어 군데 끊겼다)
  if (round) stampRing(g, S, M.sealCut, S * 0.05, S * 0.1);
  else stampFrame(g, S, M.sealCut, S * 0.05, S * 0.1, SEAL_CUTS);
  // 새긴 글자 (흰 글자: 파낸 자리). 인장 글자는 한글 한 음절만 새긴다: 실어 보내는 글꼴에 한자가 없어서
  // 한자는 컴퓨터마다 다른 글꼴로 찍히거나 빈 네모가 된다. 그런 글자와 그릴 글꼴이 없는 글자 대신 닭발을 새긴다 (어디서나 같은 꼴)
  if (isSealSyllable(glyph) && glyphDrawable(glyph, font)) {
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
  } else {
    carveFoot(g, S, M.sealCut);
  }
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

/**
 * 一 二 三 亖: 붓으로 그은 가로획 (인장에 흰 글자로 파낸다). 획마다 왼쪽 위에서 비스듬히 눌러 들어온 무거운 머리(기필),
 * 오른쪽으로 조금 올라가며 가늘어지는 몸, 둥글게 거두는 꼬리. 아래 획일수록 길고 三 의 가운데 획이 가장 짧다.
 * 인장 가운데를 (0,0) 으로 한 다각형을 out 에 [x0,y0,x1,y1,…] 로 하나씩 채운다 (T = 인장 크기).
 * 시험이 이 다각형을 그대로 칠해 보고 1280 화면에서 12px 넘게 넓은지 잰다.
 */
export function numeralShape(n: number, T: number, seed: number, out: number[][]): void {
  out.length = 0;
  const lens = n === 1 ? [0.8] : n === 2 ? [0.66, 0.8] : n === 3 ? [0.66, 0.56, 0.8] : [0.62, 0.54, 0.6, 0.78];
  const gap = T * (n === 1 ? 0 : n === 2 ? 0.3 : n === 3 ? 0.235 : 0.17);
  const bh = T * (n === 1 ? 0.17 : n === 2 ? 0.15 : n === 3 ? 0.12 : 0.095);
  const N = 12;
  for (let b = 0; b < n; b++) {
    const w = T * (lens[b]! + (hash2(b, seed) - 0.5) * 0.04);
    const yc = (b - (n - 1) / 2) * gap;
    const xL = -w / 2 + T * (hash2(b, seed + 1) - 0.5) * 0.03;
    const rise = bh * 0.35;
    // 몸의 굵기 (머리 1.25 → 가운데 0.85 → 꼬리 0.6, 끝은 둥글게)
    const th = (t: number): number => (t < 0.18 ? 1.25 - (0.4 * t) / 0.18 : t < 0.8 ? 0.85 - 0.12 * ((t - 0.18) / 0.62) : 0.73 * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.8) / 0.2, 2))));
    const pts: number[] = [];
    // 기필: 왼쪽 위의 뾰족한 어깨에서 시작
    pts.push(xL - 0.04 * w, yc - 0.78 * bh);
    for (let k = 1; k <= N; k++) {
      const t = k / N;
      const x = xL + w * t;
      const y = yc - rise * t;
      pts.push(x, y - 0.5 * bh * th(t) - (t < 0.12 ? 0.18 * bh * (1 - t / 0.12) : 0));
    }
    for (let k = N - 1; k >= 1; k--) {
      const t = k / N;
      const x = xL + w * t;
      const y = yc - rise * t;
      pts.push(x, y + 0.5 * bh * th(t));
    }
    // 머리 아래: 눌러 들어온 자리가 비스듬히 잘렸다
    pts.push(xL + 0.05 * w, yc + 0.62 * bh);
    pts.push(xL - 0.02 * w, yc + 0.2 * bh);
    out.push(pts);
  }
}
const numeralPolys: number[][] = [];
function numeralBars(g: G2, n: number, T: number, color: string, seed: number): void {
  numeralShape(n, T, seed, numeralPolys);
  g.fillStyle = color;
  g.beginPath();
  for (const p of numeralPolys) {
    g.moveTo(p[0]!, p[1]!);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
    g.closePath();
  }
  g.fill();
}

/** 붉은 먹이 덜 묻고 더 묻은 자리 (인장 크기 S) */
function stampInk(g: G2, S: number, seed: number): void {
  g.save();
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 9; i++) {
    g.fillStyle = alpha(i % 3 === 0 ? P.paperLit : P.ink, 0.07 + 0.06 * hash2(i, seed + 11));
    g.beginPath();
    g.ellipse((hash2(i, seed + 12) - 0.5) * S, (hash2(i, seed + 13) - 0.5) * S, S * (0.1 + 0.2 * hash2(i, seed + 14)), S * (0.06 + 0.12 * hash2(i, seed + 15)), hash2(i, seed + 16) * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/**
 * 인장의 안쪽 테. 닳아서 군데군데 끊겼다. sides = 끊긴 자리 (변마다 [시작, 끝] 0..1, 시계 방향으로 위·오른쪽·아래·왼쪽)
 */
function stampFrame(g: G2, S: number, color: string, lw: number, inset: number, cuts: readonly (readonly [number, number])[]): void {
  const h = S / 2 - inset;
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.lineCap = 'butt';
  g.beginPath();
  const corner = [
    [-h, -h, h, -h],
    [h, -h, h, h],
    [h, h, -h, h],
    [-h, h, -h, -h],
  ] as const;
  for (let k = 0; k < 4; k++) {
    const [x0, y0, x1, y1] = corner[k]!;
    const [c0, c1] = cuts[k]!;
    const at = (t: number): [number, number] => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    let [ax, ay] = at(0);
    if (c1 > c0) {
      const [bx, by] = at(c0);
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      [ax, ay] = at(c1);
    }
    const [ex, ey] = at(1);
    g.moveTo(ax, ay);
    g.lineTo(ex, ey);
  }
  g.stroke();
}

/**
 * 단계 인장: 작은 도장에 一 二 三 亖 을 붓으로 그어 파냈다. 안쪽 테는 두지 않는다 (작은 인장에서 테가 숫자 획처럼 읽혀
 * 一 이 三 으로 보인다). broken = 갈라진 두 쪽이 떨어져 나간 뒤 종이에 남은 자국: 바랜 붉은 얼룩에 금 한 줄
 */
function bakeTicks(G: Geo, M: Material, dpr: number, seed: number, round: boolean): { ticks: HTMLCanvasElement[]; broken: HTMLCanvasElement[]; box: number } {
  const T = G.tickSize;
  const box = T * 1.9;
  const ticks: HTMLCanvasElement[] = [];
  const broken: HTMLCanvasElement[] = [];
  const crack = new Float32Array(10);
  for (let i = 0; i < MAX_TICKS; i++) {
    const [c, g] = canvas(box, box, dpr);
    g.translate(box / 2, box / 2);
    g.rotate((hash2(i, seed + 200) - 0.5) * 0.14);
    if (round) stampRound(g, T, seed + i * 17);
    else stampSquare(g, T, seed + i * 17);
    g.fillStyle = M.seal;
    g.fill();
    // 큰 인장과 같은 손: 먹이 고르지 않게 묻었다
    stampInk(g, T, seed + 230 + i);
    numeralBars(g, i + 1, T, M.sealCut, seed + i);
    stampWear(g, T, seed + 220 + i, 8);
    ticks.push(c);

    const [bc, bg] = canvas(box, box, dpr);
    bg.translate(box / 2, box / 2);
    bg.rotate((hash2(i, seed + 200) - 0.5) * 0.14);
    if (round) stampRound(bg, T, seed + i * 17);
    else stampSquare(bg, T, seed + i * 17);
    bg.fillStyle = alpha(M.sealBroken, 0.38);
    bg.fill();
    stampWear(bg, T, seed + 240 + i, 14);
    crackLine(i, crack);
    bg.strokeStyle = alpha(M.sealBroken, 0.9);
    bg.lineWidth = Math.max(1 / dpr, T * 0.06);
    bg.lineJoin = 'round';
    bg.beginPath();
    for (let k = 0; k < 5; k++) {
      if (k === 0) bg.moveTo(crack[0]! * T, crack[1]! * T);
      else bg.lineTo(crack[k * 2]! * T, crack[k * 2 + 1]! * T);
    }
    bg.stroke();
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

/**
 * 붓머리: 먹을 머금은 붓이 종이를 누르며 나아가는 자리. 앞은 둥글고 뒤로 길게 빠지는 물방울 꼴,
 * 앞자락에만 먹이 몰린 짙은 테(밀려 나가는 먹), 몸 안에는 붓털 결. 닫힌 고리가 생기지 않는다.
 * 캔버스의 오른쪽 끝이 붓의 앞 끝이다.
 */
function bakeBlot(G: Geo, M: Material, dpr: number, seed: number): { c: HTMLCanvasElement; w: number; h: number } {
  const H = G.sh;
  const w = H * 1.9;
  const h = H * 1.2;
  const [c, g] = canvas(w, h, dpr);
  const cy = h / 2;
  const R = H * 0.5;
  const fx = w - 0.06 * H - R;
  // 몸: 앞의 머리에서 뒤로 가늘어지는 꼬리 (옅게: 머리 앞자락의 털 다발이 주인공이다)
  g.fillStyle = alpha(M.wet, 0.5);
  g.beginPath();
  g.moveTo(fx, cy - R);
  g.arc(fx, cy, R, -Math.PI / 2, Math.PI / 2);
  g.bezierCurveTo(fx - R * 1.2, cy + R * 1.02, 0.1 * H, cy + R * 0.3, 0.02 * H, cy + 0.04 * H);
  g.bezierCurveTo(0.1 * H, cy - R * 0.36, fx - R * 1.2, cy - R * 1.02, fx, cy - R);
  g.closePath();
  g.fill();
  g.save();
  g.clip();
  // 붓털 결: 짙은 줄 몇 가닥이 꼬리까지
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const v = (i + 0.5) / 6 + (hash2(i, seed + 4) - 0.5) * 0.08;
    const y = cy - R + 2 * R * v;
    g.strokeStyle = alpha(i % 2 === 0 ? M.wetRim : M.ink, 0.22 + 0.15 * hash2(i, seed + 5));
    g.lineWidth = Math.max(1 / dpr, H * (0.04 + 0.05 * hash2(i, seed + 6)));
    g.beginPath();
    g.moveTo(0, cy + (y - cy) * 0.4);
    g.quadraticCurveTo(fx - R * 0.8, y, fx + R * Math.cos(Math.asin(Math.min(0.95, Math.abs(y - cy) / R))) * 0.9, y);
    g.stroke();
  }
  g.restore();
  // 붓털이 갈라진 앞자락: 둥근 머리를 털 다발 대여섯으로 가른다 (다발 사이가 비고, 다발마다 길이가 다르다)
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.lineCap = 'round';
  for (let i = 1; i < 6; i++) {
    const v = i / 6 + (hash2(i, seed + 7) - 0.5) * 0.06;
    const y = cy - R + 2 * R * v;
    const reach = R * Math.sqrt(Math.max(0, 1 - Math.pow((y - cy) / R, 2)));
    g.strokeStyle = 'rgba(0,0,0,0.9)';
    g.lineWidth = Math.max(1 / dpr, H * (0.035 + 0.03 * hash2(i, seed + 8)));
    g.beginPath();
    g.moveTo(fx + reach + 1, y);
    g.lineTo(fx + reach - R * (0.35 + 0.4 * hash2(i, seed + 9)), y + (y - cy) * 0.08);
    g.stroke();
  }
  // 다발 끝이 가지런하지 않다: 몇 다발은 앞이 덜 나왔다
  for (let i = 0; i < 6; i++) {
    if (hash2(i, seed + 10) < 0.45) continue;
    const y = cy - R + (2 * R * (i + 0.5)) / 6;
    const reach = R * Math.sqrt(Math.max(0, 1 - Math.pow((y - cy) / R, 2)));
    g.beginPath();
    g.ellipse(fx + reach + R * 0.05, y, R * (0.12 + 0.12 * hash2(i, seed + 11)), (R / 6) * 0.9, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(0,0,0,0.85)';
    g.fill();
  }
  g.restore();
  // 앞자락에 몰린 먹: 다발마다 끝에 짙게 맺혔다 (위아래로 갈수록 작다)
  g.fillStyle = alpha(M.wetRim, 0.8);
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    const y = cy - R + (2 * R * (i + 0.5)) / 6;
    const reach = R * Math.sqrt(Math.max(0, 1 - Math.pow((y - cy) / R, 2)));
    const cut = hash2(i, seed + 10) < 0.45 ? 0 : R * (0.17 + 0.12 * hash2(i, seed + 11));
    const rr = (R / 6) * (0.55 + 0.3 * hash2(i, seed + 12));
    const x = fx + reach - cut - rr * 1.1;
    g.moveTo(x + rr * 1.3, y);
    g.ellipse(x, y, rr * 1.3, rr * 0.8, 0, 0, Math.PI * 2);
  }
  g.fill();
  return { c, w, h };
}

/** 깃털 한 장: 길이 대 폭 3:1, 크림빛 깃에 짙은 끝, 가운데 깃대 */
function bakeFeathers(M: Material, dpr: number, s: number): { list: HTMLCanvasElement[]; len: number } {
  const len = 8.5 * s;
  const list: HTMLCanvasElement[] = [];
  const looks: Array<[string, string, string]> = [
    [M.colors[1]!, M.colors[2]!, M.colors[2]!],
    [mix(M.colors[1]!, M.colors[0]!, 0.45), P.ink, M.colors[2]!],
  ];
  for (const [body, tip, quill] of looks) {
    const box = len * 1.15;
    const [c, g] = canvas(box, box, dpr);
    g.translate(box / 2, box / 2);
    const x0 = -len * 0.42;
    const x1 = len * 0.5;
    const W = len / 6;
    const vane = (): void => {
      g.beginPath();
      g.moveTo(x0, 0);
      g.bezierCurveTo(x0 + len * 0.2, -W * 1.25, x1 - len * 0.32, -W * 1.2, x1, -W * 0.15);
      g.bezierCurveTo(x1 - len * 0.3, W * 1.2, x0 + len * 0.22, W * 1.15, x0, 0);
      g.closePath();
    };
    vane();
    g.fillStyle = body;
    g.fill();
    g.save();
    vane();
    g.clip();
    g.fillStyle = tip;
    g.globalAlpha = 0.85;
    g.fillRect(x1 - len * 0.3, -W * 2, len * 0.4, W * 4);
    g.globalAlpha = 1;
    // 깃가지
    g.strokeStyle = alpha(quill, 0.4);
    g.lineWidth = Math.max(0.6 / dpr, 0.22 * s);
    g.beginPath();
    for (let k = 1; k < 7; k++) {
      const x = x0 + (len * 0.9 * k) / 7;
      g.moveTo(x, 0);
      g.lineTo(x + W * 0.9, -W * 1.2);
      g.moveTo(x, 0);
      g.lineTo(x + W * 0.9, W * 1.2);
    }
    g.stroke();
    g.restore();
    // 깃대: 깃 밖으로 조금 나온 깃촉까지
    g.strokeStyle = quill;
    g.lineCap = 'round';
    g.lineWidth = Math.max(0.8 / dpr, 0.38 * s);
    g.beginPath();
    g.moveTo(-len * 0.52, 0.15 * W);
    g.quadraticCurveTo(0, -0.1 * W, x1 - len * 0.05, -W * 0.12);
    g.stroke();
    list.push(c);
  }
  return { list, len };
}

/**
 * 그림자의 김: 뭉게뭉게 피어오르는 연기 한 덩이 (오르는 쪽으로 돌려서 찍는다). 머리(오른쪽) 뭉치가 짙고, 뒤로 갈수록 흐리다.
 * 가는 줄로 그리면 풀잎이나 털처럼 읽힌다: 둥근 뭉치 셋에 짧게 말린 심 하나만 얹는다.
 * 짙은 심에 흐린 테: 남은 밝은 획 위에서는 검은 김으로, 밤 바닥 위에서는 테로 읽힌다
 */
function bakeWisp(core: string, rim: string, dpr: number, s: number): { c: HTMLCanvasElement; w: number; h: number } {
  const w = 16 * s;
  const h = 11 * s;
  const [c, g] = canvas(w, h, dpr);
  const far = w + 40;
  g.translate(-far, 0);
  g.shadowOffsetX = far * dpr;
  const lobe = (x: number, y: number, r: number): void => {
    g.moveTo(x + r, y);
    g.arc(x, y, r, 0, Math.PI * 2);
  };
  g.shadowColor = rim;
  g.shadowBlur = h * 0.22 * dpr;
  g.fillStyle = rim;
  g.globalAlpha = 0.6;
  g.beginPath();
  lobe(w * 0.3, h * 0.56, h * 0.17);
  lobe(w * 0.5, h * 0.44, h * 0.22);
  lobe(w * 0.72, h * 0.52, h * 0.26);
  g.fill();
  g.shadowColor = core;
  g.shadowBlur = h * 0.14 * dpr;
  g.globalAlpha = 0.8;
  g.fillStyle = core;
  g.beginPath();
  lobe(w * 0.74, h * 0.5, h * 0.15);
  lobe(w * 0.56, h * 0.42, h * 0.1);
  g.fill();
  // 짧게 말린 심: 머리 뭉치에서 뒤로 한 번 감긴다
  g.globalAlpha = 0.55;
  g.strokeStyle = core;
  g.lineCap = 'round';
  g.lineWidth = h * 0.11;
  g.beginPath();
  g.moveTo(w * 0.7, h * 0.36);
  g.bezierCurveTo(w * 0.52, h * 0.22, w * 0.4, h * 0.5, w * 0.5, h * 0.62);
  g.bezierCurveTo(w * 0.56, h * 0.7, w * 0.64, h * 0.6, w * 0.6, h * 0.5);
  g.stroke();
  return { c, w, h };
}

// ── 굽는 사람 ───────────────────────────────────────────────────────────────

let emptyCanvas: HTMLCanvasElement | null = null;
function empty(): HTMLCanvasElement {
  if (!emptyCanvas) {
    emptyCanvas = document.createElement('canvas');
    emptyCanvas.width = emptyCanvas.height = 1;
  }
  return emptyCanvas;
}
const noTex = (): Tex => ({ c: empty(), x: 0, y: 0, w: 0, h: 0 });

function emptyBaked(dpr: number): Baked {
  const e = empty();
  return {
    dpr,
    paper: noTex(),
    lit: noTex(),
    halo: noTex(),
    stroke: noTex(),
    deep: noTex(),
    sil: noTex(),
    split: null,
    ghost: [noTex()],
    ghostLit: noTex(),
    stain: noTex(),
    wet: noTex(),
    blot: e,
    blotW: 0,
    blotH: 0,
    seal: e,
    sealBox: 0,
    ticks: [e, e, e, e],
    ticksBroken: [e, e, e, e],
    tickBox: 0,
    glow: e,
    fireGlow: e,
    dawnGlow: e,
    feathers: [e],
    featherLen: 1,
    wisp: e,
    wispW: 1,
    wispH: 1,
    profX0: 0,
    profTop: new Float32Array(1),
    profBot: new Float32Array(1),
    cell: 1,
    cellX0: 0,
    cellY0: 0,
    cols: 0,
    rows: 0,
    cellT: new Float32Array(0),
  };
}

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);

/**
 * 한 벌을 여러 프레임에 나눠 굽는다. G 는 굽는 동안 바뀌지 않게 따로 떼어 받는다.
 * step() 한 번이 한 단계 (1920×1080 에서 단계마다 몇 ms). need(k) 는 k 단계까지 당장 마친다.
 */
export class Baker {
  readonly B: Baked;
  private next = 0;
  private shape: StrokeShape | null = null;
  private paperPath: Path2D | null = null;
  /** 한 단계를 여러 프레임에 나눌 때 그 안의 차례 */
  private sub = 0;
  private gh: GhostOut | null = null;
  /** 가장 오래 걸린 단계 (ms) */
  maxMs = 0;

  constructor(
    readonly G: Geo,
    readonly M: Material,
    readonly D: Dress,
    readonly dpr: number,
    readonly seed: number,
    private glyph: string,
    private font: string,
  ) {
    this.B = emptyBaked(dpr);
  }

  get done(): boolean {
    return this.next >= STAGES;
  }

  has(stage: number): boolean {
    return this.next > stage;
  }

  need(stage: number): void {
    while (this.next <= stage) this.step();
  }

  /** 다 굽는다 (시험·시연장) */
  all(): void {
    this.need(STAGES - 1);
  }

  /** 글꼴이 뒤늦게 올라왔다: 글자를 쓰는 인장만 다시 */
  refont(font: string): void {
    this.font = font;
    if (!this.has(S_SEAL)) return;
    const seal = bakeSeal(this.G, this.M, this.dpr, this.glyph, font, this.seed + 3000, this.D.sealRound === true);
    this.B.seal = seal.seal;
    this.B.sealBox = seal.box;
    prime(seal.seal);
  }

  step(): void {
    if (this.next >= STAGES) return;
    const t0 = now();
    const { G, M, dpr, seed, B } = this;
    let more = false;
    switch (this.next) {
      case S_PAPER: {
        const p = bakePaper(G, M, this.D, dpr, seed);
        B.paper = p.paper;
        B.lit = p.lit;
        this.paperPath = p.path;
        prime(p.paper.c);
        prime(p.lit.c);
        break;
      }
      case S_STROKE: {
        if (this.sub === 0) {
          this.shape = strokeShape(G, seed + 1000);
          const o = bakeStroke(G, M, dpr, seed + 1000, this.shape);
          B.stroke = o.stroke;
          B.profX0 = o.profX0;
          B.profTop = o.profTop;
          B.profBot = o.profBot;
          prime(o.stroke.c);
          this.sub = 1;
          more = true;
        } else {
          B.deep = bakeDeep(B.stroke, M, dpr);
          prime(B.deep.c);
          if (this.D.split) {
            B.split = litCopy(B.stroke, this.D.split);
            prime(B.split.c);
          }
          this.sub = 0;
        }
        break;
      }
      case S_WET: {
        if (this.sub === 0) {
          B.wet = bakeWet(G, M, dpr, seed + 1000, this.shape!);
          prime(B.wet.c);
          this.sub = 1;
          more = true;
        } else {
          const bl = bakeBlot(G, M, dpr, seed + 2000);
          B.blot = bl.c;
          B.blotW = bl.w;
          B.blotH = bl.h;
          prime(bl.c);
          this.sub = 0;
        }
        break;
      }
      case S_SEAL: {
        const round = this.D.sealRound === true;
        const seal = bakeSeal(G, M, dpr, this.glyph, this.font, seed + 3000, round);
        B.seal = seal.seal;
        B.sealBox = seal.box;
        const t = bakeTicks(G, M, dpr, seed + 4000, round);
        B.ticks = t.ticks;
        B.ticksBroken = t.broken;
        B.tickBox = t.box;
        prime(seal.seal);
        for (const c of t.ticks) prime(c);
        for (const c of t.broken) prime(c);
        break;
      }
      case S_GHOST: {
        // 탄 자리는 여러 프레임에 나눈다: 얼룩과 칸, 바탕, 부서지는 그림은 두 장씩
        if (this.sub === 0) {
          const o = bakeGhostCells(G, M, dpr, seed + 1000, this.shape!);
          this.gh = o;
          B.ghost = o.ghost;
          B.stain = o.stain;
          B.cell = o.cell;
          B.cellX0 = o.cellX0;
          B.cellY0 = o.cellY0;
          B.cols = o.cols;
          B.rows = o.rows;
          B.cellT = o.cellT;
          prime(o.stain.c);
          this.sub = 1;
        } else if (this.sub === 1) {
          const t = bakeGhostBody(G, M, dpr, seed + 1000, this.shape!, B.stroke);
          this.gh!.ghost.push(t);
          prime(t.c);
          if (M.edge === 'gold') {
            B.ghostLit = litCopy(t, M.hot2);
            prime(B.ghostLit.c);
          }
          this.sub = 2;
        } else {
          const o = this.gh!;
          for (let q = 0; q < 2 && this.sub <= GHOST_STAGES; q++, this.sub++) {
            const t = bakeGhostStage(o, this.sub - 1);
            o.ghost.push(t);
            prime(t.c);
          }
        }
        if (this.sub <= GHOST_STAGES) {
          more = true;
        } else {
          this.sub = 0;
          this.gh = null;
        }
        break;
      }
      case S_BITS: {
        B.glow = bakeGlow(M.hot, dpr, 16 * G.s);
        B.fireGlow = bakeGlow(M.deathGlow ? (this.D.finish === 'dawn' ? P.dawn : M.deathCore) : M.deathHot, dpr, 16 * G.s);
        const f = bakeFeathers(M, dpr, G.s);
        B.feathers = f.list;
        B.featherLen = f.len;
        const w = bakeWisp(M.colors[0]!, M.colors[2]!, dpr, G.s);
        B.wisp = w.c;
        B.wispW = w.w;
        B.wispH = w.h;
        B.dawnGlow = bakeGlow(P.dawnHot, dpr, 16 * G.s);
        prime(B.glow);
        prime(B.fireGlow);
        prime(B.dawnGlow);
        for (const c of f.list) prime(c);
        prime(w.c);
        break;
      }
      case S_HALO: {
        B.halo = bakeHalo(G, dpr, this.paperPath!);
        prime(B.halo.c);
        // 빛 앞의 획은 그림자: 먹이 짙을수록 검붉게, 밝은 먹(검은 종이)도 빛을 막아 어둡다
        B.sil = litCopy(B.stroke, mix(P.ink, P.henRust, 0.3));
        prime(B.sil.c);
        this.shape = null;
        this.paperPath = null;
        break;
      }
    }
    if (!more) this.next++;
    const ms = now() - t0;
    if (ms > this.maxMs) this.maxMs = ms;
  }
}
