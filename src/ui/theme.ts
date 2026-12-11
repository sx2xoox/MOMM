/**
 * 화면 틀의 색·결·크기. 색은 전부 src/render/palette.ts 에서 온다 — 여기서 CSS 변수로 옮겨 적는다.
 * CSS 쪽 이름표(간격, 선 굵기, 움직임)는 src/styles/tokens.css 에 있다.
 */
import { hash01 } from '@/core/math';
import { Rng } from '@/core/rng';
import { ELEMENT_COLOR, P, SUIT_COLOR, alpha, mix } from '@/render/palette';
import { FONT } from './fonts';

/** 팔레트에서 섞어 만든 화면 틀 전용 색. 캔버스(제목 그림)도 같은 값을 쓴다. */
export const UI = {
  /** 종이 위 흐린 글 (AA 를 지킨다) */
  textMuted: mix(P.ink, P.paper, 0.34),
  /** 종이 위 장식선·꺼진 것 (글에는 쓰지 않는다) */
  textFaint: mix(P.ink, P.paper, 0.6),
  /** 밤 위 흐린 글 */
  nightMuted: mix(P.paper, P.night, 0.34),
  nightFaint: mix(P.paper, P.night, 0.68),
  /** 계선(가는 칸 줄) */
  rule: mix(P.ink, P.paper, 0.72),
  /** 종이가 겹친 자리의 그늘 */
  paperUnder: mix(P.paperShade, P.ink, 0.22),
  /** 인장 */
  seal: P.cinnabar,
  sealDeep: mix(P.cinnabar, P.ink, 0.32),
  sealInk: P.paperLit,
  /** 아직 뜨지 않은 해 */
  sunEgg: mix(P.cinnabar, P.night, 0.5),
  sunEggCore: mix(P.vermilion, P.night, 0.42),
  sunHalo: mix(P.cinnabar, P.night, 0.8),
  skyLow: mix(P.night, P.indigo, 0.62),
  skyBand: mix(P.night, P.indigo, 0.3),
} as const;

const kebab = (s: string): string => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

/** 종이 위에서 글로 읽히는 기운 색 (원색은 밝아서 먹 쪽으로 당긴다) */
export const suitInk = (c: string): string => mix(c, P.ink, 0.58);

/** 색 변수 전부: 이름 → 값. applyTheme 이 :root 에 적는다. */
export function themeVars(): Record<string, string> {
  const v: Record<string, string> = {};
  for (const [k, c] of Object.entries(P)) v[`--c-${kebab(k)}`] = c;
  for (const [k, c] of Object.entries(UI)) v[`--u-${kebab(k)}`] = c;
  for (const [k, c] of Object.entries(SUIT_COLOR)) {
    v[`--suit-${k}`] = c;
    v[`--suit-${k}-ink`] = suitInk(c);
  }
  for (const [k, c] of Object.entries(ELEMENT_COLOR)) {
    v[`--el-${k}`] = c;
    v[`--el-${k}-ink`] = suitInk(c);
  }
  v['--ink-a08'] = alpha(P.ink, 0.08);
  v['--ink-a16'] = alpha(P.ink, 0.16);
  v['--ink-a30'] = alpha(P.ink, 0.3);
  v['--night-a70'] = alpha(P.nightDeep, 0.7);
  v['--font-display'] = FONT.display;
  v['--font-read'] = FONT.read;
  v['--font-ui'] = FONT.ui;
  v['--font-num'] = FONT.num;
  return v;
}

// ── 크기 ─────────────────────────────────────────────────────────────────────

/** 한 줄 배치를 쓰는 화면. styles 의 좁은 화면 미디어 질의와 같은 조건이다. */
export function isNarrow(vw: number, vh: number): boolean {
  return vw <= 640 || (vw <= 960 && vh >= vw);
}

/** 기준 화면. 여기서 1rem = 16px. 더 큰 화면에서는 같은 비율로 커진다. */
const BASE_W = 1280;
const BASE_H = 720;

/**
 * 뿌리 글자 크기(px). 화면이 커지면 틀 전체가 따라 커지고, 설정의 글씨 크기 배율이 곱해진다.
 * 좁은 화면(전화기, 세워 든 판)은 늘리지도 줄이지도 않는다 — 한 줄로 흐르는 배치를 쓴다.
 */
export function rootFontPx(vw: number, vh: number, uiScale: number): number {
  const narrow = isNarrow(vw, vh) || vh <= 480;
  const fit = narrow ? 1 : Math.min(2.25, Math.max(0.85, Math.min(vw / BASE_W, vh / BASE_H)));
  const user = Math.min(1.3, Math.max(0.85, uiScale || 1));
  return Math.round(16 * fit * user * 100) / 100;
}

let userScale = 1;

function applyRootSize(): void {
  const px = rootFontPx(window.innerWidth, window.innerHeight, userScale);
  document.documentElement.style.fontSize = `${px}px`;
}

/** 설정의 글씨 크기 배율(0.85..1.3)을 반영한다 */
export function setUiScale(scale: number): void {
  userScale = scale;
  if (typeof window !== 'undefined') applyRootSize();
}

// ── 움직임 ───────────────────────────────────────────────────────────────────

/** 움직임을 줄여 달라는 기기 설정. 캔버스 연출이 읽는다(CSS 는 tokens.css 의 미디어 질의가 맡는다). */
export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

// ── 결(종이·밤·인주) ─────────────────────────────────────────────────────────

const TILE = 256;

function tile(draw: (g: CanvasRenderingContext2D, rng: Rng) => void, seed: string): string | null {
  const cv = document.createElement('canvas');
  cv.width = TILE;
  cv.height = TILE;
  const g = cv.getContext('2d');
  if (!g) return null;
  draw(g, new Rng(seed));
  return cv.toDataURL('image/png');
}

/** 이어 붙여도 티가 나지 않게, 가장자리에 걸친 것은 반대편에도 한 번 더 그린다 */
function wrapped(g: CanvasRenderingContext2D, x: number, y: number, reach: number, draw: () => void): void {
  for (const ox of [-TILE, 0, TILE]) {
    for (const oy of [-TILE, 0, TILE]) {
      if (x + ox < -reach || x + ox > TILE + reach || y + oy < -reach || y + oy > TILE + reach) continue;
      g.save();
      g.translate(ox, oy);
      draw();
      g.restore();
    }
  }
}

/** 한지 섬유: 짧고 굽은 실 */
function fibres(g: CanvasRenderingContext2D, rng: Rng, count: number, color: (a: number) => string, aMin: number, aMax: number): void {
  g.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = rng.range(0, TILE);
    const y = rng.range(0, TILE);
    const len = rng.range(7, 34);
    const a = rng.angle();
    const bend = rng.range(-0.9, 0.9);
    const ex = x + Math.cos(a) * len;
    const ey = y + Math.sin(a) * len;
    const mx = (x + ex) / 2 + Math.cos(a + Math.PI / 2) * len * bend * 0.3;
    const my = (y + ey) / 2 + Math.sin(a + Math.PI / 2) * len * bend * 0.3;
    const width = rng.range(0.5, 1.25);
    const style = color(rng.range(aMin, aMax));
    wrapped(g, x, y, len, () => {
      g.strokeStyle = style;
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(mx, my, ex, ey);
      g.stroke();
    });
  }
}

function drawPaperGrain(g: CanvasRenderingContext2D, rng: Rng): void {
  fibres(g, rng, 230, (a) => alpha(P.paperLit, a), 0.22, 0.5);
  fibres(g, rng, 170, (a) => alpha(P.ochre, a), 0.06, 0.16);
  fibres(g, rng, 40, (a) => alpha(P.inkSoft, a), 0.04, 0.09);
  // 닥나무 껍질 티
  for (let i = 0; i < 16; i++) {
    const x = rng.range(0, TILE);
    const y = rng.range(0, TILE);
    const r = rng.range(0.7, 1.9);
    const style = alpha(P.henBrown, rng.range(0.14, 0.3));
    wrapped(g, x, y, 3, () => {
      g.fillStyle = style;
      g.beginPath();
      g.ellipse(x, y, r * rng.range(1, 2.2), r, rng.angle(), 0, Math.PI * 2);
      g.fill();
    });
  }
  for (let i = 0; i < 520; i++) {
    g.fillStyle = alpha(P.inkSoft, rng.range(0.03, 0.09));
    g.fillRect(Math.floor(rng.range(0, TILE)), Math.floor(rng.range(0, TILE)), 1, 1);
  }
}

function drawNightGrain(g: CanvasRenderingContext2D, rng: Rng): void {
  fibres(g, rng, 150, (a) => alpha(P.indigoLit, a), 0.05, 0.13);
  fibres(g, rng, 120, (a) => alpha(P.black, a), 0.14, 0.3);
  for (let i = 0; i < 420; i++) {
    g.fillStyle = alpha(P.paper, rng.range(0.015, 0.05));
    g.fillRect(Math.floor(rng.range(0, TILE)), Math.floor(rng.range(0, TILE)), 1, 1);
  }
}

/** 인주가 덜 묻은 자리. 마스크로 쓴다(불투명 = 찍힌 곳). */
function drawSealMask(g: CanvasRenderingContext2D, rng: Rng): void {
  g.fillStyle = '#000';
  g.fillRect(0, 0, TILE, TILE);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 900; i++) {
    const x = rng.range(0, TILE);
    const y = rng.range(0, TILE);
    const r = rng.next() < 0.93 ? rng.range(0.3, 0.9) : rng.range(1, 2.1);
    const a = rng.range(0.35, 0.95);
    wrapped(g, x, y, 3, () => {
      g.fillStyle = `rgba(0,0,0,${a})`;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    });
  }
  // 결 따라 길게 빠진 자리 몇 줄
  g.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = rng.range(0, TILE);
    const y = rng.range(0, TILE);
    const len = rng.range(6, 22);
    const a = rng.range(-0.25, 0.25);
    wrapped(g, x, y, len, () => {
      g.strokeStyle = `rgba(0,0,0,${rng.range(0.3, 0.7)})`;
      g.lineWidth = rng.range(0.4, 1);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      g.stroke();
    });
  }
  g.globalCompositeOperation = 'source-over';
}

/**
 * 넘치는 두루마리의 끝에 찍는 작은 어미 표(옛 책 판심의 물고기 꼬리). 기본은 아래를 가리킨다.
 * up 은 뒤집고, 옆으로 미는 줄(right)에는 눕혀 찍는다. 먹을 조금 묽게 — 글보다 먼저 읽히면 안 된다.
 */
function cueMark(dir: 'down' | 'up' | 'right'): string | null {
  const side = dir === 'right';
  const w = side ? 18 : 48;
  const h = side ? 48 : 18;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  if (!g) return null;
  if (dir === 'up') {
    g.translate(0, h);
    g.scale(1, -1);
  } else if (dir === 'right') {
    // 아래를 가리키는 꼴을 시계 반대로 눕힌다: 끝이 오른쪽
    g.translate(0, h);
    g.rotate(-Math.PI / 2);
  }
  g.fillStyle = alpha(P.ink, 0.55);
  g.beginPath();
  g.moveTo(6, 2);
  g.quadraticCurveTo(15, 7.5, 24, 8);
  g.quadraticCurveTo(33, 7.5, 42, 2);
  g.lineTo(24, 16);
  g.closePath();
  g.fill();
  return cv.toDataURL('image/png');
}

// ── 가장자리 ─────────────────────────────────────────────────────────────────

/**
 * 손으로 뜬 종이의 가장자리. CSS clip-path 다각형 문자열을 만든다.
 * 점의 자리는 %, 들쭉날쭉은 px 이라 크기가 달라져도 결이 굵어지지 않는다.
 *  rough  들어가는 깊이(px) · step  한 변을 몇 토막으로 나눌지
 */
export function deckle(seed: number, rough = 1.6, step = 28): string {
  const pts: string[] = [];
  let n = seed * 977 + 13;
  const j = (): number => hash01(n++) * rough;
  const along = (i: number): number => {
    // 토막 길이도 조금씩 다르게
    const t = (i + (hash01(n++) - 0.5) * 0.7) / step;
    return Math.min(100, Math.max(0, t * 100));
  };
  const pt = (xPct: number, xPx: number, yPct: number, yPx: number): string =>
    `calc(${xPct.toFixed(2)}% + ${xPx.toFixed(2)}px) calc(${yPct.toFixed(2)}% + ${yPx.toFixed(2)}px)`;
  pts.push(pt(0, j(), 0, j()));
  for (let i = 1; i < step; i++) pts.push(pt(along(i), 0, 0, j()));
  pts.push(pt(100, -j(), 0, j()));
  for (let i = 1; i < step; i++) pts.push(pt(100, -j(), along(i), 0));
  pts.push(pt(100, -j(), 100, -j()));
  for (let i = step - 1; i > 0; i--) pts.push(pt(along(i), 0, 100, -j()));
  pts.push(pt(0, j(), 100, -j()));
  for (let i = step - 1; i > 0; i--) pts.push(pt(0, j(), along(i), 0));
  return `polygon(${pts.join(',')})`;
}

// ── 적용 ─────────────────────────────────────────────────────────────────────

let applied = false;

/**
 * 색 변수와 종이결을 :root 에 적고, 화면 크기에 맞춰 뿌리 글자 크기를 잡는다. 한 번만 부르면 된다.
 */
export function applyTheme(): void {
  if (applied || typeof document === 'undefined') return;
  applied = true;
  const root = document.documentElement;
  for (const [k, v] of Object.entries(themeVars())) root.style.setProperty(k, v);

  const paper = tile(drawPaperGrain, 'hanji');
  const night = tile(drawNightGrain, 'bam');
  const seal = tile(drawSealMask, 'inju');
  root.style.setProperty('--tex-paper', paper ? `url(${paper})` : 'none');
  root.style.setProperty('--tex-night', night ? `url(${night})` : 'none');
  root.style.setProperty('--tex-seal', seal ? `url(${seal})` : 'none');
  for (const dir of ['down', 'up', 'right'] as const) {
    const mark = cueMark(dir);
    root.style.setProperty(`--cue-${dir}`, mark ? `url(${mark})` : 'none');
  }

  applyRootSize();
  window.addEventListener('resize', applyRootSize);
}
