/**
 * 판 안의 HUD. 화면에 붙은 층 하나로 그린다(DOM 을 쓰지 않는다 — 싸움 중에는 캔버스만 바뀐다).
 *
 *   const hud = createHud(renderer, { icons, fonts: FONT, uiScale: () => settings.uiScale, run: () => run });
 *
 *  - 꼴: 누런 종이 위의 먹. 체력은 종이띠에 그은 쪽빛 붓질, 연장·재주는 낙관 같은 네모 칸.
 *  - 색: 밤손님의 것은 찬 색, 닭의 것(거짓 새벽, 대장닭 화살표)은 더운 색, 낟알·엽전은 치자색.
 *  - 숫자는 뚝뚝 바뀌지 않고 따라붙는다. 뜻 없이 깜빡이는 것은 없다
 *    (깜빡이는 것: 체력이 바닥일 때, 새벽이 코앞일 때, 재주가 막 돌아왔을 때).
 *  - 글은 전부 TextPainter 하나로 찍는다. 글꼴 이름은 cfg.fonts 로 받는다.
 *
 * 우두머리 체력바는 여기서 그리지 않는다. 자리(layout.bossBar)만 비워 두고 setBossBar 로 받은 것에게 맡긴다
 * (그 자리를 BossBarLayer 에 이어 주는 것은 bossSlot.ts 다).
 */
import { TAU } from '@/core/math';
import { skillSlots } from '@/sim/build';
import { Characters, Skills, Weapons } from '@/sim/registry';
import type { Enemy, ObjectiveKind, Player, WorldView } from '@/sim/types';
import type { Camera } from '../camera';
import { LAYER, type FxHost } from '../fx/api';
import type { IconApi } from '../icons/api';
import type { Color, IconSpec } from '../look';
import { alpha as rgba, mix, P } from '../palette';
import { paintFeather } from '../particles';
import { arrowReach, arrowSpot, bossClearBottom, hudInsets, layoutHud, LEVEL_EDGE, MAX_SKILL_TILES, skillTileCount, type ArrowSpot, type HudLayout, type Rect } from './layout';
import { createHudMarks, dashSlots, type MarkEnv } from './marks';
import { clockText, intText, TextPainter, type FontRole, type FontSet, type TextStyle } from './text';

/** 판의 진행 (낟알과 단계). 게임 쪽 RunState 에서 꺼내 준다 */
export interface HudRun {
  xp: number;
  xpNext: number;
  level: number;
}

export interface HudLabels {
  objective: Record<ObjectiveKind, string>;
  /** 울음 끊기 목표의 게이지 이름 */
  dawn: string;
  /** 쓰러진 동료 */
  downed: string;
  /** 낟알 단계 숫자표의 글. {n} 자리에 단계 숫자가 들어간다 */
  level: string;
}

/** 우두머리 체력바 자리가 그림꾼에게 건네는 것 */
export interface BossBarSlotEnv {
  /** HUD 단위 하나의 CSS 픽셀 수 */
  u: number;
  dpr: number;
  /** 설정의 글씨·HUD 배율 */
  uiScale: number;
  painter: TextPainter;
  /** 싸움터의 카메라 (기기 픽셀 = 월드 × scale + (tx, ty)). 우두머리가 체력바 밑에 들었는지 볼 때 쓴다 */
  cam?: Readonly<{ scale: number; tx: number; ty: number }>;
}

/**
 * 우두머리 체력바가 끼워지는 자리. g 는 CSS 픽셀 단위(화면 층과 같다), rect 는 비워 둔 자리.
 * 보통은 bossSlot.ts 의 createBossBarSlot 이 BossBarLayer 를 이 꼴로 감싸서 끼운다.
 */
export interface BossBarSlot {
  /** 자리를 잡아 둘까: 우두머리가 있는 동안, 그리고 쓰러진 뒤 부적이 다 탈 때까지 */
  shown(world: WorldView): boolean;
  draw(g: CanvasRenderingContext2D, rect: Rect, world: WorldView, dt: number, env: BossBarSlotEnv): void;
  /** 싸움터가 바뀔 때 */
  reset?(): void;
}

export interface HudConfig {
  /** 연장·재주 도안 */
  icons: IconApi;
  /** 글꼴 이름 (display · read · ui · num). 생략한 것은 기본 이름 */
  fonts?: Partial<FontSet>;
  /** 연출 쪽과 글 그리개를 함께 쓸 때 */
  painter?: TextPainter;
  /** 설정의 HUD 배율 0.85..1.3 */
  uiScale?: () => number;
  /** 낟알·단계. 없으면 낟알 줄을 그리지 않는다 */
  run?: () => HudRun | null;
  /** 길목 시간을 보일까 */
  showTimer?: () => boolean;
  /** 고유 재주 칸에 적을 글쇠 이름 */
  activeKey?: () => string;
  labels?: Partial<HudLabels>;
  bossBar?: BossBarSlot | null;
  /** 모음집에서 아직 잠긴 것인가. 다 키운 연장·재주의 각성 열쇠 패가 잠겨 있으면 칸에 자물쇠를 건다. 생략하면 잠긴 것이 없다 */
  locked?: (kind: 'card', id: string) => boolean;
}

export interface Hud {
  /** 지금 화면의 자리 배치 (우두머리 체력바 쪽이 읽는다) */
  layout(): HudLayout;
  setBossBar(slot: BossBarSlot | null): void;
  setVisible(on: boolean): void;
  /** 싸움터가 바뀔 때: 따라붙던 값들을 바로 맞춘다 */
  reset(): void;
  destroy(): void;
  readonly painter: TextPainter;
  readonly stats: { ms: number };
}

const DEFAULT_LABELS: HudLabels = {
  objective: { purge: '무리 잡기', survive: '버티기', silence: '울음 끊기', hunt: '사냥', boss: '우두머리' },
  dawn: '거짓 새벽',
  downed: '부축',
  level: '{n}단',
};

/** 쪽빛 먹: 밤손님의 체력 붓질 */
const INK_COOL = mix(P.ink, P.indigo, 0.62);
const VEIL = rgba(P.ink, 0.74);
const TRACK = rgba(P.black, 0.72);
const MIN_TEXT = 10;

type G = CanvasRenderingContext2D;

const hash01 = (n: number): number => {
  let h = Math.imul(n | 0, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
};

function canvasOf(w: number, h: number): [HTMLCanvasElement, G] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return [c, c.getContext('2d')!];
}

/** 붓질의 몸: 위아래가 고르지 않은 긴 띠. 왼쪽 끝은 붓을 누른 자리 */
function bakeStroke(W: number, H: number, color: Color, seed: number): HTMLCanvasElement {
  const [c, g] = canvasOf(W, H);
  const n = Math.max(6, Math.round(W / (H * 0.8)));
  const wob = (i: number, k: number): number => (hash01(seed * 31 + i * 7 + k) - 0.5) * H * 0.16;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(H * 0.3, H * 0.12);
  for (let i = 1; i <= n; i++) g.lineTo((i / n) * W, H * 0.14 + wob(i, 1));
  for (let i = n; i >= 1; i--) g.lineTo((i / n) * W, H * 0.88 + wob(i, 2));
  g.lineTo(H * 0.3, H * 0.92);
  g.quadraticCurveTo(-H * 0.12, H * 0.5, H * 0.3, H * 0.12);
  g.fill();
  // 붓털 자국 두어 줄
  g.globalAlpha = 0.22;
  g.fillStyle = P.paperLit;
  for (let k = 0; k < 2; k++) {
    const y = H * (0.34 + 0.3 * k) + wob(k, 9);
    g.fillRect(H * 0.5, y, W - H * 0.5, Math.max(1, H * 0.05));
  }
  return c;
}

/** 붓질의 끝: 붓을 떼며 갈라진 털 */
function bakeTip(H: number, color: Color, seed: number): HTMLCanvasElement {
  const W = H * 0.85;
  const [c, g] = canvasOf(W, H);
  g.fillStyle = color;
  const hairs = 5;
  g.beginPath();
  for (let i = 0; i < hairs; i++) {
    const y0 = H * (0.14 + (0.74 * i) / hairs);
    const y1 = H * (0.14 + (0.74 * (i + 1)) / hairs);
    const reach = W * (0.35 + 0.65 * hash01(seed * 17 + i * 5));
    g.moveTo(0, y0);
    g.lineTo(reach, (y0 + y1) / 2 + (hash01(seed + i) - 0.5) * H * 0.08);
    g.lineTo(0, y1);
    g.closePath();
  }
  g.fill();
  return c;
}

/** 마른 붓: 체력이 바닥일 때 붓질 위로 드러나는 종이 결 */
function bakeDry(W: number, H: number, seed: number): HTMLCanvasElement {
  const [c, g] = canvasOf(W, H);
  g.fillStyle = P.paperAged;
  const rows = Math.max(4, Math.round(H / 3));
  for (let r = 0; r < rows; r++) {
    const y = (r / rows) * H;
    let x = hash01(seed + r * 13) * H;
    let k = 0;
    while (x < W) {
      const len = H * (0.5 + 2.2 * hash01(seed + r * 101 + k * 7));
      if (hash01(seed + r * 57 + k * 3) < 0.5) g.fillRect(x, y, len, Math.max(1, H / rows / 2));
      x += len + H * (0.2 + hash01(seed + r + k * 11));
      k++;
    }
  }
  return c;
}

function bakeFeather(len: number, color: Color, tone: Color): HTMLCanvasElement {
  const pad = len * 0.62;
  const [c, g] = canvasOf(pad * 2, pad * 2);
  g.translate(pad, pad);
  g.rotate(-0.95);
  paintFeather(g, len, 1, color, tone, 1);
  return c;
}

interface Arrow {
  x: number;
  y: number;
  /** 0 대장닭 · 1 쓰러진 동료 · 2 우는 닭 · 3 우두머리 */
  kind: number;
  /** 게이지(울음·부축) 0..1 */
  p: number;
  d2: number;
}

/** 이 밤손님의 재주 칸 수 (한 우물은 하나, 사랑방 · 멍텅구리는 다섯) */
const tileCount = (p: Player): number => skillTileCount(skillSlots(p), p.skills.length);

export function createHud(host: FxHost, cfg: HudConfig): Hud {
  const cam: Camera = host.camera;
  const painter = cfg.painter ?? new TextPainter(cfg.fonts);
  const labels: HudLabels = {
    objective: { ...DEFAULT_LABELS.objective, ...cfg.labels?.objective },
    dawn: cfg.labels?.dawn ?? DEFAULT_LABELS.dawn,
    downed: cfg.labels?.downed ?? DEFAULT_LABELS.downed,
    level: cfg.labels?.level ?? DEFAULT_LABELS.level,
  };
  const stats = { ms: 0 };
  let visible = true;
  let bossBar: BossBarSlot | null = cfg.bossBar ?? null;
  /** 이번 프레임에 우두머리 체력바가 자리를 차지하는가 */
  let bossShown = false;

  // ── 자리와 구운 그림 (화면 크기가 바뀔 때만 다시 만든다) ──
  let lay: HudLayout = layoutHud(1280, 720);
  let layKey = '';
  let bossClear = 0;
  let bakeKey = '';
  let D = 1;
  let clock = 0;
  const styles = new Map<string, TextStyle>();
  const digitW = new Map<TextStyle, number>();
  const iconCache = new Map<string, HTMLCanvasElement>();
  let strokeInk: HTMLCanvasElement | null = null;
  let strokeGhost: HTMLCanvasElement | null = null;
  let strokeHeal: HTMLCanvasElement | null = null;
  let strokeShield: HTMLCanvasElement | null = null;
  let strokeDry: HTMLCanvasElement | null = null;
  let tipInk: HTMLCanvasElement | null = null;
  let tipGhost: HTMLCanvasElement | null = null;
  let tipHeal: HTMLCanvasElement | null = null;
  let featherFull: HTMLCanvasElement | null = null;
  let featherEmpty: HTMLCanvasElement | null = null;

  // ── 따라붙는 값 ──
  let fresh = true;
  let hpShown = 0;
  let hpGhost = 0;
  let ghostHold = 0;
  let coinsShown = 0;
  let xpShown = 0;
  let levelSeen = -1;
  let levelPop = 0;
  let coinPop = 0;
  let lastCoins = 0;
  // 칸 번호: 0 연장, 1..MAX_SKILL_TILES 재주, 그 다음 고유 재주
  const ACTIVE_TILE = MAX_SKILL_TILES + 1;
  const tileCd = new Float32Array(ACTIVE_TILE + 1);
  const tilePop = new Float32Array(ACTIVE_TILE + 1);
  const arrows: Arrow[] = [];
  for (let i = 0; i < 10; i++) arrows.push({ x: 0, y: 0, kind: 0, p: 0, d2: 0 });
  // 작은 표식들 (marks.ts)
  const marks = createHudMarks({ locked: cfg.locked });
  const markEnv: MarkEnv = { u: 1, D: 1, dt: 0, clock: 0, painter, clearTop: 0 };

  function style(role: FontRole, size: number, weight: number, color: Color, outline?: Color): TextStyle {
    const px = Math.round(Math.max(size * lay.u, MIN_TEXT) * D);
    const key = `${role}|${px}|${weight}|${color}|${outline ?? ''}`;
    let s = styles.get(key);
    if (!s) {
      s = outline ? { role, size: px, weight, color, outline, outlineWidth: Math.max(1.5, px * 0.16) } : { role, size: px, weight, color };
      styles.set(key, s);
    }
    return s;
  }

  /** 글 한 줄. (x, y) 는 CSS 픽셀, y 는 글의 눈높이 가운데 */
  function text(g: G, str: string, x: number, y: number, st: TextStyle, align = 0): number {
    g.setTransform(1, 0, 0, 1, 0, 0);
    const w = painter.draw(g, str, x * D, y * D, st, align);
    g.setTransform(D, 0, 0, D, 0, 0);
    return w / D;
  }

  /** 숫자 한 자의 폭 (기기 픽셀, 가장 넓은 숫자) */
  function digitWidth(st: TextStyle): number {
    let dw = digitW.get(st);
    if (dw === undefined) {
      dw = 0;
      for (let d = 0; d < 10; d++) dw = Math.max(dw, painter.width(String(d), st));
      digitW.set(st, dw);
    }
    return dw;
  }

  /** digits 가 적을 글의 폭 (기기 픽셀) */
  function digitsWidth(str: string, st: TextStyle): number {
    const dw = digitWidth(st);
    let total = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      total += ch >= 48 && ch <= 57 ? dw : painter.width(str[i]!, st);
    }
    return total;
  }

  /** 숫자: 한 자씩 찍는다. 자릿수 폭이 같아서 값이 바뀌어도 흔들리지 않는다 */
  function digits(g: G, str: string, x: number, y: number, st: TextStyle, align = 0): number {
    const dw = digitWidth(st);
    const total = digitsWidth(str, st);
    g.setTransform(1, 0, 0, 1, 0, 0);
    let cx = x * D - total * align;
    const Y = y * D;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      if (ch >= 48 && ch <= 57) {
        painter.draw(g, str[i]!, cx + dw / 2, Y, st, 0.5);
        cx += dw;
      } else {
        cx += painter.draw(g, str[i]!, cx, Y, st, 0);
      }
    }
    g.setTransform(D, 0, 0, D, 0, 0);
    return total / D;
  }

  function iconOf(spec: IconSpec, size: number): HTMLCanvasElement {
    const px = Math.round(size * D);
    const key = `${spec.motif}|${spec.variant ?? 0}|${spec.tint ?? ''}|${px}`;
    let c = iconCache.get(key);
    if (!c) {
      if (iconCache.size > 48) iconCache.clear();
      const made = canvasOf(px, px);
      c = made[0];
      cfg.icons.draw(made[1], spec, px / 2, px / 2, px);
      iconCache.set(key, c);
    }
    return c;
  }

  function bake(): void {
    const hs = lay.health;
    const sw = strokeW() * D;
    const sh = hs.h * 0.56 * D;
    strokeInk = bakeStroke(sw, sh, INK_COOL, 3);
    strokeGhost = bakeStroke(sw, sh, P.ash, 3);
    strokeHeal = bakeStroke(sw, sh, P.jade, 3);
    strokeShield = bakeStroke(sw, sh * 0.42, P.ice, 11);
    strokeDry = bakeDry(sw, sh, 5);
    tipInk = bakeTip(sh, INK_COOL, 4);
    tipGhost = bakeTip(sh, P.ash, 4);
    tipHeal = bakeTip(sh, P.jade, 4);
    const fl = lay.dash.h * 1.05 * D;
    featherFull = bakeFeather(fl, P.celadon, mix(P.celadon, P.indigo, 0.42));
    featherEmpty = bakeFeather(fl, P.inkSoft, P.ink);
    styles.clear();
    digitW.clear();
    iconCache.clear();
  }

  const numW = (): number => 62 * lay.u;
  const strokeW = (): number => lay.health.w - 14 * lay.u - numW();

  // ── 체력 ──
  function drawStroke(g: G, body: HTMLCanvasElement, tip: HTMLCanvasElement | null, x: number, y: number, w: number, h: number, frac: number): void {
    if (frac <= 0.004) return;
    const tipW = tip ? h * 0.85 : 0;
    // 붓끝까지 w × frac 안에 든다 (가득 찬 획이 오른쪽 숫자에 닿지 않게)
    const len = Math.max(0, w * frac - tipW);
    if (len > 0) g.drawImage(body, 0, 0, Math.max(1, (body.width * len) / w), body.height, x, y, len, h);
    if (tip) g.drawImage(tip, x + len - 0.5, y, tipW, h);
  }

  function drawHealth(g: G, p: Player, dt: number): void {
    const R = lay.health;
    const u = lay.u;
    const max = Math.max(1, p.maxHp);
    const hp = Math.max(0, p.hp);
    if (fresh) {
      hpShown = hpGhost = hp;
      ghostHold = 0;
    }
    // 깎인 만큼은 잠깐 잔상으로 남았다가 따라 줄어든다. 차오를 때는 옥빛이 앞서고 먹이 따라간다
    if (hp < hpShown) {
      hpShown = hp;
      ghostHold = 0.28;
    } else {
      hpShown += (hp - hpShown) * Math.min(1, dt * 7);
      if (hp - hpShown < 0.05) hpShown = hp;
    }
    if (hpGhost < hpShown) hpGhost = hpShown;
    if (ghostHold > 0) ghostHold -= dt;
    else hpGhost = Math.max(hpShown, hpGhost - max * dt * 0.9);

    const low = hp / max < 0.25 && p.alive && !p.downed;
    // 종이띠
    g.fillStyle = P.ink;
    g.fillRect(R.x - 1.5, R.y - 1.5, R.w + 3, R.h + 3);
    g.fillStyle = P.paperAged;
    g.fillRect(R.x, R.y, R.w, R.h);
    g.fillStyle = P.paperShade;
    g.fillRect(R.x, R.y + R.h - Math.max(1.5, 2 * u), R.w, Math.max(1.5, 2 * u));
    // 책 매듯 뚫은 두 점
    g.fillStyle = P.ink;
    const dot = Math.max(1.2, 1.6 * u);
    g.fillRect(R.x + 4 * u, R.y + R.h * 0.3 - dot / 2, dot, dot);
    g.fillRect(R.x + 4 * u, R.y + R.h * 0.7 - dot / 2, dot, dot);

    // 숫자를 먼저 적고, 획은 그 왼쪽 끝 앞에서 멈춘다 (체력 자릿수가 늘어도 붓끝이 숫자를 덮지 않는다)
    const nx = R.x + R.w - 7 * u;
    const ny = R.y + R.h / 2;
    const small = style('num', 10.5, 600, P.ashDark);
    const big = style('num', 17, 600, P.ink);
    const mw = digits(g, `/${intText(max)}`, nx, ny + 2 * u, small, 1);
    digits(g, intText(Math.ceil(hp)), nx - mw - 1.5 * u, ny, big, 1);
    // 획의 길이는 최대 체력의 자릿수로 정한다 (지금 체력의 자릿수가 줄 때 획이 늘어나지 않게)
    const bw = digitsWidth(intText(max), big) / D;
    const sx = R.x + 10 * u;
    const sw = Math.max(0, Math.min(strokeW(), nx - mw - 1.5 * u - bw - 6 * u - sx));
    const sh = R.h * 0.56;
    const sy = R.y + (R.h - sh) / 2 - 0.5 * u;
    if (strokeInk && strokeGhost && strokeHeal && strokeDry && strokeShield) {
      if (hpGhost > hpShown + 0.01) drawStroke(g, strokeGhost, tipGhost, sx, sy, sw, sh, hpGhost / max);
      if (hp > hpShown + 0.01) drawStroke(g, strokeHeal, tipHeal, sx, sy, sw, sh, hp / max);
      drawStroke(g, strokeInk, tipInk, sx, sy, sw, sh, hpShown / max);
      const dry = Math.min(1, Math.max(0, (0.38 - hpShown / max) / 0.24));
      if (dry > 0 && hpShown > 0) {
        g.globalAlpha = 0.85 * dry;
        const len = sw * (hpShown / max);
        g.drawImage(strokeDry, 0, 0, Math.max(1, (strokeDry.width * len) / sw), strokeDry.height, sx, sy, len, sh);
        g.globalAlpha = 1;
      }
      if (p.shield > 0.5) {
        // 보호막: 붓질 위에 얹힌 엷은 서리 한 줄
        const f = Math.min(1, p.shield / max);
        const h2 = sh * 0.42;
        g.fillStyle = P.ink;
        g.fillRect(sx - 1, sy - h2 * 0.55 - 1, sw * f + 2, h2 + 2);
        g.drawImage(strokeShield, 0, 0, Math.max(1, strokeShield.width * f), strokeShield.height, sx, sy - h2 * 0.55, sw * f, h2);
      }
    }
    if (low) {
      // 체력이 바닥이다: 띠 둘레가 숨 쉬듯 밝아진다
      g.globalAlpha = 0.45 + 0.45 * Math.sin(clock * 5.5);
      g.strokeStyle = P.white;
      g.lineWidth = Math.max(1.5, 2 * u);
      g.strokeRect(R.x - 3.5, R.y - 3.5, R.w + 7, R.h + 7);
      g.globalAlpha = 1;
    }
  }

  // ── 회피 ──
  function drawDash(g: G, p: Player): void {
    if (!featherFull || !featherEmpty) return;
    const R = lay.dash;
    const size = featherFull.width / D;
    const step = R.h * 0.92;
    const n = Math.min(6, p.dashMax);
    for (let i = 0; i < n; i++) {
      const x = R.x + i * step - size * 0.22;
      const y = R.y + R.h / 2 - size / 2;
      if (i < p.dashCharges) {
        g.drawImage(featherFull, x, y, size, size);
      } else {
        g.drawImage(featherEmpty, x, y, size, size);
        if (i === p.dashCharges && p.dashRecharge > 0.02) {
          // 다음 깃이 아래(깃대)에서부터 차오른다
          const f = Math.min(1, p.dashRecharge);
          const cut = featherFull.height * (1 - f);
          g.drawImage(featherFull, 0, cut, featherFull.width, featherFull.height - cut, x, y + (cut / featherFull.height) * size, size, size * f);
        }
      }
    }
  }

  // ── 연장·재주 칸 ──
  function drawTile(g: G, R: Rect, slot: number, icon: IconSpec | null, level: number, awakened: boolean, cd: number, maxCd: number, dt: number, fill = 0): void {
    const u = lay.u;
    const b = Math.max(1.5, 2 * u);
    if (!icon) {
      // 빈 칸: 자리만 보인다
      g.globalAlpha = 0.5;
      g.strokeStyle = P.paperShade;
      g.lineWidth = Math.max(1, 1.2 * u);
      g.strokeRect(R.x + 0.5, R.y + 0.5, R.w - 1, R.h - 1);
      g.globalAlpha = 1;
      tileCd[slot] = 0;
      return;
    }
    g.fillStyle = P.ink;
    g.fillRect(R.x, R.y, R.w, R.h);
    g.fillStyle = P.paperLit;
    g.fillRect(R.x + b, R.y + b, R.w - b * 2, R.h - b * 2);
    if (awakened) {
      // 깨어난 것: 안쪽에 청자 테를 한 줄 더 두른다
      g.strokeStyle = P.jade;
      g.lineWidth = Math.max(1.5, 1.8 * u);
      g.strokeRect(R.x + b + 1.5 * u, R.y + b + 1.5 * u, R.w - b * 2 - 3 * u, R.h - b * 2 - 3 * u);
    }
    const is = R.w * 0.74;
    g.drawImage(iconOf(icon, is), R.x + (R.w - is) / 2, R.y + (R.h - is) / 2 - 1.5 * u, is, is);

    // 단계 눈금
    if (level > 0) {
      const pw = (R.w - b * 2 - 6 * u) / 5;
      const ph = Math.max(2, 2.6 * u);
      const py = R.y + R.h - b - ph - 1.5 * u;
      for (let i = 0; i < 5; i++) {
        g.fillStyle = i < level ? P.ink : P.paperShade;
        g.fillRect(R.x + b + 3 * u + i * pw, py, pw - Math.max(1, u), ph);
      }
    }
    if (fill > 0.01) {
      // 모으는 연장: 아래에서 차오른다
      g.fillStyle = P.celadon;
      g.fillRect(R.x + b, R.y + R.h - b - (R.h - b * 2) * Math.min(1, fill), Math.max(2, 3 * u), (R.h - b * 2) * Math.min(1, fill));
    }

    // 재사용: 시계 방향으로 걷히는 먹
    if (cd > 0.02 && maxCd > 0) {
      const f = Math.min(1, cd / maxCd);
      const cx = R.x + R.w / 2;
      const cy = R.y + R.h / 2;
      g.save();
      g.beginPath();
      g.rect(R.x + b, R.y + b, R.w - b * 2, R.h - b * 2);
      g.clip();
      g.fillStyle = VEIL;
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, R.w, -Math.PI / 2 + (1 - f) * TAU, -Math.PI / 2 + TAU);
      g.closePath();
      g.fill();
      g.restore();
      if (cd >= 1) digits(g, intText(Math.ceil(cd)), cx, cy, style('num', R.w / lay.u > 48 ? 18 : 16, 600, P.white, P.black), 0.5);
    } else if (tileCd[slot]! > 0.02) {
      tilePop[slot] = 1;
    }
    tileCd[slot] = cd;
    const pop = tilePop[slot]!;
    if (pop > 0) {
      // 막 돌아왔다: 흰 테가 한 번 벌어진다
      const grow = (1 - pop) * 6 * u;
      g.strokeStyle = P.white;
      g.lineWidth = Math.max(1, 3 * u * pop);
      g.strokeRect(R.x - grow, R.y - grow, R.w + grow * 2, R.h + grow * 2);
      tilePop[slot] = Math.max(0, pop - dt * 3.6);
    }
  }

  function drawTiles(g: G, p: Player, dt: number): void {
    const w = p.weapon;
    drawTile(g, lay.weapon, 0, Weapons.find(w.defId)?.icon ?? null, w.level, w.awakened, 0, 0, dt, w.charge);
    // 칸은 밤손님의 재주 칸 수만큼 (layout 이 tileCount 로 받아 둔다)
    for (let i = 0; i < lay.skills.length; i++) {
      const s = p.skills[i];
      const def = s ? Skills.find(s.defId) : undefined;
      if (s && def) drawTile(g, lay.skills[i]!, 1 + i, def.icon, s.level, s.awakened, s.cd, s.maxCd, dt);
      else drawTile(g, lay.skills[i]!, 1 + i, null, 0, false, 0, 0, dt);
    }
    const ch = Characters.find(p.charId);
    drawTile(g, lay.active, ACTIVE_TILE, ch?.active.icon ?? null, 0, false, p.activeCd, p.activeMaxCd, dt);
    const key = ch ? cfg.activeKey?.() : undefined;
    if (key) {
      // 글쇠 이름표: 칸 왼쪽 위에 걸친 작은 종이
      const R = lay.active;
      const st = style('ui', 10, 600, P.ink);
      const tw = painter.width(key, st) / D + 7 * lay.u;
      const th = 14 * lay.u;
      g.fillStyle = P.ink;
      g.fillRect(R.x - 4 * lay.u - 1, R.y - th * 0.5 - 1, tw + 2, th + 2);
      g.fillStyle = P.paperAged;
      g.fillRect(R.x - 4 * lay.u, R.y - th * 0.5, tw, th);
      text(g, key, R.x - 4 * lay.u + tw / 2, R.y, st, 0.5);
    }
  }

  // ── 엽전 ──
  function drawCoins(g: G, p: Player, dt: number): void {
    const R = lay.coins;
    const u = lay.u;
    if (fresh) coinsShown = lastCoins = p.coins;
    if (p.coins > lastCoins) coinPop = 1;
    lastCoins = p.coins;
    const gap = p.coins - coinsShown;
    coinsShown = Math.abs(gap) < 0.6 ? p.coins : coinsShown + gap * Math.min(1, dt * 9);
    coinPop = Math.max(0, coinPop - dt * 4);
    const cy = R.y + R.h / 2;
    const st = style('num', 16, 600, P.paperLit, P.black);
    const w = digits(g, intText(coinsShown), R.x + R.w, cy, st, 1);
    // 엽전: 둥근 쇠에 네모 구멍
    const r = R.h * 0.36 * (1 + 0.18 * coinPop);
    const cx = R.x + R.w - w - 8 * u - r;
    g.fillStyle = P.black;
    g.beginPath();
    g.arc(cx, cy, r + Math.max(1.5, 1.8 * u), 0, TAU);
    g.fill();
    g.fillStyle = coinPop > 0.5 ? P.gardeniaLit : P.gardenia;
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.fill();
    g.fillStyle = P.black;
    const q = r * 0.42;
    g.fillRect(cx - q, cy - q, q * 2, q * 2);
  }

  // ── 낟알 ──
  function drawXp(g: G, run: HudRun, dt: number): void {
    const R = lay.xp;
    const u = lay.u;
    const f = run.xpNext > 0 ? Math.min(1, Math.max(0, run.xp / run.xpNext)) : 0;
    if (fresh || levelSeen < 0) {
      xpShown = f;
      levelSeen = run.level;
    }
    if (run.level !== levelSeen) {
      // 단계가 올랐다: 줄이 한 번 희게 차고 처음부터 다시 찬다
      levelSeen = run.level;
      levelPop = 1;
      xpShown = 0;
    }
    xpShown += (f - xpShown) * Math.min(1, dt * 8);
    levelPop = Math.max(0, levelPop - dt * 2.4);
    g.fillStyle = TRACK;
    g.fillRect(R.x, R.y, R.w, R.h);
    g.fillStyle = P.gardenia;
    g.fillRect(R.x, R.y, R.w * xpShown, R.h);
    g.fillStyle = P.gardeniaLit;
    g.fillRect(R.x + R.w * xpShown - Math.max(2, 2 * u), R.y, Math.max(2, 2 * u), R.h);
    if (levelPop > 0) {
      g.globalAlpha = levelPop;
      g.fillStyle = P.white;
      g.fillRect(R.x, R.y - 1, R.w, R.h + 1);
      g.globalAlpha = 1;
    }
    // 단계 숫자표: 줄 위에 얹힌 종이 쪽지. 먹 테두리를 네 변 모두 둘러 낟알 줄이 비어도 잘려 보이지 않고,
    // 단계가 오를 때는 늘이지 않고 통째로 들어 올려 높이가 늘 같다. 숫자 뒤에 '단'을 붙여 낟알 단계로 읽힌다
    // (길목 지도의 '낟알 N단'과 같은 말). 글이 길면 쪽지가 오른쪽으로 늘어난다
    const L = lay.level;
    const lift = levelPop > 0 ? Math.sin(levelPop * Math.PI) * 3 * u : 0;
    const ly = L.y - lift;
    const num = style('num', 13, 600, P.ink);
    const unit = style('read', 10.5, 700, P.ink);
    const at = labels.level.indexOf('{n}');
    const head = at < 0 ? '' : labels.level.slice(0, at);
    const tail = at < 0 ? labels.level : labels.level.slice(at + 3);
    const n = intText(run.level);
    const gap = 1.5 * u;
    const headW = head ? painter.width(head, unit) / D + gap : 0;
    const numW = digitsWidth(n, num) / D;
    const tailW = tail ? painter.width(tail, unit) / D + gap : 0;
    const textW = headW + numW + tailW;
    const lw = Math.max(L.w, Math.ceil(textW + 10 * u));
    g.fillStyle = P.ink;
    g.fillRect(L.x - LEVEL_EDGE, ly - LEVEL_EDGE, lw + 2 * LEVEL_EDGE, L.h + 2 * LEVEL_EDGE);
    g.fillStyle = levelPop > 0.5 ? P.white : P.paperAged;
    g.fillRect(L.x, ly, lw, L.h);
    const cy = ly + L.h / 2 + 0.5 * u;
    let tx = L.x + (lw - textW) / 2;
    if (head) text(g, head, tx, cy, unit, 0);
    tx += headW;
    digits(g, n, tx, cy, num, 0);
    tx += numW + gap;
    if (tail) text(g, tail, tx, cy, unit, 0);
  }

  // ── 목표 ──
  function drawObjective(g: G, world: WorldView): void {
    const cs = world.combat;
    // 우두머리 길목은 체력바가 목표를 대신 말한다
    if (cs.objective === 'boss' && bossShown) return;
    const R = lay.objective;
    const u = lay.u;
    const tall = cs.objective === 'silence';
    const rowH = tall ? R.h * 0.5 : R.h;
    g.fillStyle = P.ink;
    g.fillRect(R.x - 1.5, R.y - 1.5, R.w + 3, R.h + 3);
    g.fillStyle = P.paperAged;
    g.fillRect(R.x, R.y, R.w, R.h);
    // 꼬리표의 끈 구멍
    g.fillStyle = P.ink;
    g.beginPath();
    g.arc(R.x + 9 * u, R.y + rowH / 2, Math.max(1.6, 2.2 * u), 0, TAU);
    g.fill();
    const cy = R.y + rowH / 2;
    text(g, labels.objective[cs.objective], R.x + 18 * u, cy, style('read', 14, 700, P.ink), 0);
    const right = R.x + R.w - 10 * u;
    if (cs.cleared) {
      // 다 했다: 먹으로 찍은 동그라미에 붓 한 획
      const r = rowH * 0.3;
      g.strokeStyle = P.ink;
      g.lineWidth = Math.max(1.5, 2 * u);
      g.beginPath();
      g.arc(right - r, cy, r, 0, TAU);
      g.stroke();
      g.beginPath();
      g.moveTo(right - r * 1.5, cy);
      g.lineTo(right - r * 1.1, cy + r * 0.45);
      g.lineTo(right - r * 0.45, cy - r * 0.5);
      g.stroke();
    } else if (cs.objective === 'survive') {
      digits(g, clockText(cs.count), right, cy, style('num', 15, 600, P.ink), 1);
    } else if (cs.goal > 0) {
      const st = style('num', 15, 600, P.ink);
      const gw = digits(g, `/${intText(cs.goal)}`, right, cy + 0.5 * u, style('num', 12, 600, P.ashDark), 1);
      digits(g, intText(cs.count), right - gw - u, cy, st, 1);
    }
    if (!tall) {
      // 진행: 표 아래에 그은 먹줄
      const h = Math.max(2, 2.5 * u);
      g.fillStyle = P.paperShade;
      g.fillRect(R.x, R.y + R.h - h, R.w, h);
      g.fillStyle = P.ink;
      g.fillRect(R.x, R.y + R.h - h, R.w * Math.min(1, Math.max(0, cs.progress)), h);
      return;
    }

    // 울음 끊기: 거짓 새벽이 얼마나 찼는가. 해가 지평선 위로 떠오른다
    const dawn = Math.min(1, Math.max(0, cs.dawn));
    const gx = R.x + 10 * u;
    const gw = R.w - 20 * u;
    const top = R.y + rowH;
    const base = R.y + R.h - 7 * u;
    const gh = base - top;
    const near = dawn >= 0.75;
    const beat = near ? 0.5 + 0.5 * Math.sin(clock * (7 + dawn * 6)) : 0;
    const rr = gh * 0.92;
    const cx = gx + gw / 2;
    g.save();
    g.beginPath();
    g.rect(gx, top - 2 * u, gw, gh + 2 * u);
    g.clip();
    // 햇살: 찬 만큼 켜진다
    const rays = 9;
    const lit = Math.round(dawn * rays);
    g.lineWidth = Math.max(1.5, 2 * u);
    for (let i = 0; i < rays; i++) {
      // 가운데부터 바깥으로 켜진다
      const order = i % 2 === 0 ? (rays - 1) / 2 - i / 2 : (rays - 1) / 2 + (i + 1) / 2;
      const a = Math.PI + ((order + 0.5) / rays) * Math.PI;
      g.strokeStyle = i < lit ? (near && beat > 0.5 ? P.vermilion : P.persimmon) : P.paperShade;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * rr * 1.2, base + Math.sin(a) * rr * 1.2);
      g.lineTo(cx + Math.cos(a) * rr * 1.75, base + Math.sin(a) * rr * 1.75);
      g.stroke();
    }
    const sunY = base + rr * (1.02 - 1.5 * dawn);
    g.fillStyle = P.persimmon;
    g.beginPath();
    g.arc(cx, sunY, rr + Math.max(1.5, 2 * u), 0, TAU);
    g.fill();
    g.fillStyle = near && beat > 0.5 ? P.dawnHot : P.dawn;
    g.beginPath();
    g.arc(cx, sunY, rr, 0, TAU);
    g.fill();
    g.restore();
    // 지평선과 그 위의 눈금줄
    const lh = Math.max(2.5, 3 * u);
    g.fillStyle = P.paperShade;
    g.fillRect(gx, base, gw, lh);
    g.fillStyle = near ? P.vermilion : P.persimmon;
    g.fillRect(cx - (gw * dawn) / 2, base, gw * dawn, lh);
    g.fillStyle = P.ink;
    g.fillRect(gx, base + lh, gw, Math.max(1, u));
    text(g, labels.dawn, gx, top + 7 * u, style('read', 10.5, 700, P.ashDark), 0);
    digits(g, `${intText(dawn * 100)}%`, gx + gw, top + 7 * u, style('num', 11.5, 600, near ? P.cinnabar : P.ashDark), 1);
  }

  function drawTimer(g: G, world: WorldView): void {
    if (!cfg.showTimer?.()) return;
    const cs = world.combat;
    if (cs.objective === 'boss' && bossShown) return;
    const R = lay.timer;
    digits(g, clockText(cs.time), R.x + R.w / 2, R.y + R.h / 2, style('num', 12, 600, P.paper, P.black), 0.5);
  }

  // ── 동료 ──
  function drawCoop(g: G, world: WorldView): void {
    const u = lay.u;
    let k = 0;
    for (let i = 0; i < world.players.length && k < lay.coop.length; i++) {
      const p = world.players[i]!;
      if (p.local) continue;
      const R = lay.coop[k++]!;
      const down = p.downed || !p.alive;
      g.fillStyle = P.ink;
      g.fillRect(R.x - 1.5, R.y - 1.5, R.w + 3, R.h + 3);
      g.fillStyle = down ? P.inkSoft : P.paperAged;
      g.fillRect(R.x, R.y, R.w, R.h);
      const lh = Math.max(3, 4 * u);
      const ty = R.y + (R.h - lh) / 2;
      text(g, p.name, R.x + 6 * u, ty, style('read', 11.5, 700, down ? P.paper : P.ink), 0);
      g.fillStyle = down ? P.ink : P.paperShade;
      g.fillRect(R.x, R.y + R.h - lh, R.w, lh);
      if (down) {
        // 쓰러졌다: 부축이 얼마나 됐는가
        g.fillStyle = P.celadon;
        g.fillRect(R.x, R.y + R.h - lh, R.w * Math.min(1, Math.max(0, p.revive)), lh);
        if (p.alive) text(g, labels.downed, R.x + R.w - 6 * u, ty, style('read', 10.5, 700, P.celadon), 1);
      } else {
        g.fillStyle = INK_COOL;
        g.fillRect(R.x, R.y + R.h - lh, R.w * Math.min(1, Math.max(0, p.hp / Math.max(1, p.maxHp))), lh);
        if (p.shield > 0.5) {
          g.fillStyle = P.ice;
          g.fillRect(R.x, R.y + R.h - lh, R.w * Math.min(1, p.shield / Math.max(1, p.maxHp)), Math.max(1.5, lh * 0.45));
        }
      }
    }
  }

  // ── 화면 밖 화살표 ──
  function collectArrows(world: WorldView, alpha: number): number {
    let n = 0;
    const cx = cam.x;
    const cy = cam.y;
    const add = (x: number, y: number, kind: number, p: number): void => {
      const dx = x - cx;
      const dy = y - cy;
      const d2 = dx * dx + dy * dy;
      let slot: Arrow | null = null;
      if (n < arrows.length) {
        slot = arrows[n++]!;
      } else {
        // 다 찼다: 덜 급한 것(대장닭 가운데 가장 먼 것)을 내준다
        let worst = -1;
        for (let i = 0; i < n; i++) {
          const a = arrows[i]!;
          if (a.kind === 0 && (kind > 0 || a.d2 > d2) && (worst < 0 || a.d2 > arrows[worst]!.d2)) worst = i;
        }
        if (worst < 0) return;
        slot = arrows[worst]!;
      }
      slot.x = x;
      slot.y = y;
      slot.kind = kind;
      slot.p = p;
      slot.d2 = d2;
    };
    const es = world.enemies;
    for (let i = 0; i < es.length; i++) {
      const e: Enemy = es[i]!;
      if (e.dead) continue;
      const boss = e.boss !== null;
      if (!boss && !e.leader && e.crow <= 0.01) continue;
      const x = e.px + (e.x - e.px) * alpha;
      const y = e.py + (e.y - e.py) * alpha;
      if (cam.sees(x, y, e.radius * 0.4)) continue;
      add(x, y, boss ? 3 : e.crow > 0.01 ? 2 : 0, e.crow);
    }
    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i]!;
      if (p.local || !p.downed || !p.alive) continue;
      if (cam.sees(p.x, p.y, 8)) continue;
      add(p.x, p.y, 1, p.revive);
    }
    return n;
  }

  const ARROW_COLOR: readonly Color[] = [P.vermilion, P.celadon, P.dawn, P.cinnabar];
  const arrowAt: ArrowSpot = { x: 0, y: 0, dx: 0, dy: 1 };

  function drawArrows(g: G, world: WorldView, alpha: number): void {
    const n = collectArrows(world, alpha);
    if (n === 0) return;
    const u = lay.u;
    const A = lay.arrows;
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < n; i++) {
        const a = arrows[i]!;
        if (a.kind !== pass) continue;
        const big = a.kind === 3;
        const s = (big ? 17 : a.kind === 1 ? 10 : a.kind === 0 ? 14 : 12) * u;
        // 화살촉 끝까지 칸 안에: 아래를 가리키는 표가 재주 줄 위에 얹히지 않는다
        const spot = arrowSpot(A, (a.x * cam.scale + cam.tx) / D, (a.y * cam.scale + cam.ty) / D, arrowReach(s, Math.max(2, 2.4 * u)), arrowAt);
        const x = spot.x;
        const y = spot.y;
        const dx = spot.dx;
        const dy = spot.dy;
        const color = ARROW_COLOR[a.kind]!;
        const urgent = a.kind === 2 && a.p > 0.7;
        const beat = urgent ? 0.5 + 0.5 * Math.sin(clock * 14) : 0;
        // 화살촉: 먹 테두리를 두른 세모
        const px = -dy;
        const py = dx;
        const tipX = x + dx * s * 1.15;
        const tipY = y + dy * s * 1.15;
        for (let k = 0; k < 2; k++) {
          const grow = k === 0 ? Math.max(2, 2.4 * u) : 0;
          g.fillStyle = k === 0 ? P.black : urgent && beat > 0.5 ? P.dawnHot : color;
          g.beginPath();
          g.moveTo(tipX + dx * grow * 1.6, tipY + dy * grow * 1.6);
          g.lineTo(x - dx * (s * 0.5 + grow) + px * (s * 0.85 + grow), y - dy * (s * 0.5 + grow) + py * (s * 0.85 + grow));
          g.lineTo(x - dx * (s * 0.12 + grow * 0.4), y - dy * (s * 0.12 + grow * 0.4));
          g.lineTo(x - dx * (s * 0.5 + grow) - px * (s * 0.85 + grow), y - dy * (s * 0.5 + grow) - py * (s * 0.85 + grow));
          g.closePath();
          g.fill();
        }
        // 뒤에 붙는 표: 누구인지
        const bx = x - dx * s * 1.9;
        const by = y - dy * s * 1.9;
        const br = s * 0.62;
        if (a.kind === 0 || a.kind === 3) {
          // 볏관: 대장닭과 우두머리. 머리 위 표식(particles 의 paintCrown)과 같은 둥근 세 갈래 볏 (뾰족한 왕관이 아니다)
          const w = br * (big ? 1.5 : 1.25);
          const k = w / 10;
          g.save();
          g.translate(bx, by + 7.75 * k);
          g.scale(k, k);
          g.beginPath();
          g.moveTo(-8.5, 0);
          g.lineTo(-8.5, -4);
          g.quadraticCurveTo(-10.5, -11, -6, -11.5);
          g.quadraticCurveTo(-2.6, -11.8, -2.8, -7);
          g.quadraticCurveTo(-3.2, -15.5, 0.4, -15.5);
          g.quadraticCurveTo(4, -15.5, 3.2, -7);
          g.quadraticCurveTo(3.4, -11.6, 6.6, -11);
          g.quadraticCurveTo(10.6, -10, 8.5, -4);
          g.lineTo(8.5, 0);
          g.closePath();
          g.lineJoin = 'round';
          g.strokeStyle = P.black;
          g.lineWidth = (2 * Math.max(1.5, 2 * u)) / k;
          g.stroke();
          g.fillStyle = color;
          g.fill();
          g.restore();
        } else {
          // 고리 게이지: 울음이 얼마나 모였는가 / 부축이 얼마나 됐는가
          g.fillStyle = P.black;
          g.beginPath();
          g.arc(bx, by, br + Math.max(2, 2.6 * u), 0, TAU);
          g.fill();
          g.strokeStyle = a.kind === 2 ? P.ashDark : P.inkSoft;
          g.lineWidth = Math.max(2, 2.8 * u);
          g.beginPath();
          g.arc(bx, by, br, 0, TAU);
          g.stroke();
          g.strokeStyle = urgent && beat > 0.5 ? P.dawnHot : color;
          g.beginPath();
          g.arc(bx, by, br, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, Math.max(0.04, a.p)));
          g.stroke();
        }
      }
    }
  }

  const now = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);
  const slotEnv: BossBarSlotEnv = { u: 1, dpr: 1, uiScale: 1, painter, cam };

  const off = host.addLayer({
    order: LAYER.HUD,
    space: 'screen',
    draw(g, world, _cam, alpha, dt) {
      if (!visible) return;
      const t0 = now();
      const p = world.localPlayer();
      const cs = world.combat;
      D = cam.dpr;
      clock += dt;
      const scale = cfg.uiScale?.() ?? 1;
      const boss = bossBar !== null && bossBar.shown(world);
      bossShown = boss;
      const tall = cs.objective === 'silence';
      let coop = 0;
      for (let i = 0; i < world.players.length; i++) if (!world.players[i]!.local) coop++;
      const slots = tileCount(p);
      const key = `${cam.screenW}|${cam.screenH}|${scale}|${boss ? 1 : 0}|${tall ? 1 : 0}|${coop}|${slots}`;
      if (key !== layKey) {
        layKey = key;
        lay = layoutHud(cam.screenW, cam.screenH, { uiScale: scale, boss, tall, coop, skillSlots: slots });
        bossClear = bossClearBottom(lay.bossBar);
        // 싸움터 끝에 선 것이 HUD 밑에 깔리지 않게 카메라가 시야를 그만큼 더 내준다
        const [top, bottom] = hudInsets(lay, cam.screenH);
        cam.setInsets(top, bottom);
      }
      const bk = `${lay.health.w}|${lay.health.h}|${lay.dash.h}|${D}|${painter.version}`;
      if (bk !== bakeKey) {
        bakeKey = bk;
        bake();
      }
      g.setTransform(D, 0, 0, D, 0, 0);
      g.imageSmoothingEnabled = true;
      markEnv.u = lay.u;
      markEnv.D = D;
      markEnv.dt = dt;
      markEnv.clock = clock;
      // 체력바 아래 한 줄 대사 자리까지 비운다 (머리 위 표식이 대사에 닿지 않게)
      markEnv.clearTop = boss ? bossClear : 0;
      marks.world(g, world, cam, alpha, markEnv);
      drawArrows(g, world, alpha);
      const run = cfg.run?.() ?? null;
      if (run) drawXp(g, run, dt);
      drawHealth(g, p, dt);
      if (dashSlots(p) > 0) drawDash(g, p);
      drawTiles(g, p, dt);
      marks.panel(g, p, world, lay, markEnv);
      drawCoins(g, p, dt);
      drawObjective(g, world);
      drawTimer(g, world);
      if (coop > 0) drawCoop(g, world);
      if (boss && bossBar) {
        g.save();
        slotEnv.u = lay.u;
        slotEnv.dpr = D;
        slotEnv.uiScale = scale;
        bossBar.draw(g, lay.bossBar, world, dt, slotEnv);
        g.restore();
        g.setTransform(D, 0, 0, D, 0, 0);
        g.globalAlpha = 1;
      }
      fresh = false;
      stats.ms = now() - t0;
    },
  });

  return {
    layout: () => lay,
    setBossBar(slot) {
      bossBar = slot;
      layKey = '';
    },
    setVisible(on) {
      visible = on;
    },
    reset() {
      bossBar?.reset?.();
      marks.reset();
      fresh = true;
      levelSeen = -1;
      tileCd.fill(0);
      tilePop.fill(0);
    },
    destroy() {
      off();
      iconCache.clear();
      styles.clear();
    },
    painter,
    stats,
  };
}
