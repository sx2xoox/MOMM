/**
 * HUD 의 자리 배치. 그림 없이 셈만 한다(화면 크기 → 각 칸의 사각형, CSS 픽셀).
 *
 *  넓은 화면: 왼쪽 아래 체력과 회피, 가운데 아래 연장·재주, 오른쪽 아래 엽전, 맨 아래 가장자리에 낟알 줄,
 *             가운데 위 목표(우두머리가 있으면 그 위에 우두머리 체력바 자리), 왼쪽 위 동료.
 *  좁은 화면(휴대폰 세로): 아래는 손가락 자리라서 전부 위 띠로 올린다. 낟알 줄만 맨 아래에 남는다.
 *
 * 어느 쪽이든 화면 한가운데(밤손님이 서는 곳)는 비워 둔다.
 */
import { emptyGeo, layoutGeo } from './bossbar/geo';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HudLayout {
  mode: 'wide' | 'narrow';
  /** HUD 단위 하나의 CSS 픽셀 수. 모든 치수에 곱해져 있다 */
  u: number;
  /** 가장자리 여백 */
  margin: number;
  health: Rect;
  /** 회피 깃들이 놓이는 줄 */
  dash: Rect;
  weapon: Rect;
  /** 재주 칸 (밤손님의 칸 수만큼: LayoutOpts.skillSlots) */
  skills: Rect[];
  /** 고유 재주 */
  active: Rect;
  coins: Rect;
  /** 낟알 줄 (맨 아래 가장자리, 화면 너비 전체) */
  xp: Rect;
  /** 단계 숫자표 (종이 쪽지의 안쪽. 먹 테두리는 둘레 LEVEL_EDGE 바깥에 둘러지고, 아래 테두리까지 낟알 줄 위에 얹힌다) */
  level: Rect;
  objective: Rect;
  /** 길목에서 흐른 시간 (설정에서 켰을 때) */
  timer: Rect;
  /**
   * 우두머리 체력바 자리: 가운데 위, 화면 너비의 46% (420..860 px 로 묶는다. 좁은 화면에서는 여백과 멈춤 단추 자리를 뺀 전체).
   * 높이 72u(좁은 화면 58u) 안에 작은 호칭 줄 · 이름 · 종이띠 · 단계 눈금이 들어간다. 한 줄 대사는 이 아래 18u 까지 내려써도 된다
   * (우두머리 길목에서는 목표표가 그 자리를 비운다).
   */
  bossBar: Rect;
  /** 동료 표 (최대 3) */
  coop: Rect[];
  /** 화면 밖 화살표가 도는 테두리 */
  arrows: Rect;
  /** 아무것도 놓이지 않는 한가운데 */
  centre: Rect;
}

/** 화면 밖 화살표 하나의 자리 */
export interface ArrowSpot {
  /** 화살 몸의 자리 (CSS 픽셀) */
  x: number;
  y: number;
  /** 가리키는 쪽 (단위 벡터) */
  dx: number;
  dy: number;
}

/** 화살표의 크기 s(화살촉 길이의 바탕, CSS 픽셀)와 먹 테두리 grow 로 화살촉 끝이 화살 몸에서 바깥으로 나가는 거리 */
export function arrowReach(s: number, grow: number): number {
  return s * 1.15 + grow * 1.6;
}

/**
 * 화면 밖 화살표의 자리: 칸(arrows) 가운데에서 (sx, sy) 쪽으로 그은 줄 위, 화살촉 끝(reach)까지 칸 안에 드는 가장 먼 곳.
 * 칸은 재주 줄 · 체력 칸 위에서 끝나므로 화살촉도 그 위에 머문다(아래를 가리키는 우두머리 표가 재주 칸을 덮지 않는다)
 */
export function arrowSpot(A: Rect, sx: number, sy: number, reach: number, out: ArrowSpot = { x: 0, y: 0, dx: 0, dy: 1 }): ArrowSpot {
  const ox = A.x + A.w / 2;
  const oy = A.y + A.h / 2;
  const hw = Math.max(1, A.w / 2 - reach);
  const hh = Math.max(1, A.h / 2 - reach);
  let dx = sx - ox;
  let dy = sy - oy;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len;
  dy /= len;
  const t = Math.min(hw / Math.max(1e-4, Math.abs(dx)), hh / Math.max(1e-4, Math.abs(dy)));
  out.x = ox + dx * t;
  out.y = oy + dy * t;
  out.dx = dx;
  out.dy = dy;
  return out;
}

export interface LayoutOpts {
  /** 설정의 글씨·HUD 배율 0.85..1.3 */
  uiScale?: number;
  /** 우두머리 체력바가 떠 있는가 (목표표가 그 아래로 내려간다) */
  boss?: boolean;
  /** 울음 끊기 목표: 목표표가 새벽 게이지만큼 커진다 */
  tall?: boolean;
  coop?: number;
  /** 재주 칸 수 (skillSlots(player), 든 재주가 더 많으면 그 수). 기본 4 */
  skillSlots?: number;
}

export const SAFE_MARGIN = 16;
/** 재주 칸의 최대 수 (그보다 많으면 칸 줄이 화면을 넘는다) */
export const MAX_SKILL_TILES = 8;
/**
 * 재주 칸을 몇 개 그릴지: 밤손님의 칸 수(skillSlots). 칸이 줄어도 든 재주는 남으므로(build.ts) 든 것이 더 많으면 그 수.
 */
export function skillTileCount(slots: number, held: number): number {
  return clamp(Math.max(Math.round(slots), held), 0, MAX_SKILL_TILES);
}
/** 단계 숫자표의 먹 테두리 두께 */
export const LEVEL_EDGE = 1.5;
/** 단계 숫자표 종이 아래 끝과 낟알 줄 사이 (아래 테두리가 드는 자리, 화소에 맞춘 정수) */
export const LEVEL_FOOT = 2;
export const BOSS_BAR_WIDTH = 0.46;
export const BOSS_BAR_MIN = 420;
export const BOSS_BAR_MAX = 860;
/** 우두머리 체력바 자리의 높이 (HUD 단위) */
export const BOSS_BAR_H = 72;
/** 좁은 화면(휴대폰 세로)의 우두머리 체력바 자리 높이 */
export const BOSS_BAR_H_NARROW = 58;
/**
 * 좁은 화면에서 우두머리 체력바 오른쪽에 비워 두는 폭(여백 밖으로 더). 터치의 멈춤 단추(52px, 오른쪽 끝에서 8px,
 * src/input/touch.css)가 체력바 끝 인장 위에 앉지 않게 한다.
 */
export const NARROW_PAUSE_ROOM = 48;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const rect = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/**
 * 화면 위·아래를 HUD 가 덮는 높이(CSS 픽셀): [위, 아래]. 카메라가 이만큼 시야를 더 내줘서 싸움터 끝에 선 것이
 * HUD 밑에 깔리지 않는다(Camera.setInsets). 넓은 화면의 위는 목표표·시간(우두머리 체력바가 있으면 그 아래까지),
 * 아래는 체력·회피·연장 줄. 좁은 화면은 위 띠 전체와 맨 아래 단계 숫자표.
 */
export function hudInsets(lay: HudLayout, h: number): [number, number] {
  if (lay.mode === 'narrow') return [lay.arrows.y, Math.max(0, h - lay.level.y)];
  const top = lay.timer.y + lay.timer.h;
  let low = Math.min(lay.health.y, lay.dash.y, lay.weapon.y, lay.coins.y);
  for (const r of lay.skills) low = Math.min(low, r.y);
  return [top, Math.max(0, h - low)];
}

export function layoutHud(w: number, h: number, opts: LayoutOpts = {}): HudLayout {
  const scale = clamp(opts.uiScale ?? 1, 0.7, 1.5);
  const narrow = w < 720 || w < h * 0.9;
  const coopN = clamp(opts.coop ?? 0, 0, 3);
  const slots = clamp(Math.round(opts.skillSlots ?? 4), 0, MAX_SKILL_TILES);
  const m = SAFE_MARGIN;

  if (!narrow) {
    // 화면이 클수록 같이 커진다(게임 화면도 높이에 맞춰 커진다)
    let u = scale * clamp(Math.min(w / 1180, h / 720), 0.8, 1.7);
    // 낮은 화면(휴대폰 가로): 위에 쌓이는 것들이 한가운데까지 내려오지 않게 줄인다
    const stack = (opts.boss ? BOSS_BAR_H + 8 : 0) + (opts.tall ? 62 : 32) + 20;
    // (칸마다 따로 반올림하므로 3px 남겨 둔다)
    u = Math.min(u, (h * 0.3 - m - 3) / stack);
    const xpH = Math.max(3, Math.round(4 * u));
    // 낟알 줄과 아래 칸들 사이: 단계 숫자표가 들어갈 틈
    const foot = Math.round(Math.max(m, 20 * u));
    const baseY = h - xpH - foot;

    const healthW = Math.round(Math.min(252 * u, w * 0.26));
    const healthH = Math.round(30 * u);
    const health = rect(m, baseY - healthH, healthW, healthH);
    const dash = rect(m, health.y - Math.round(22 * u), Math.round(120 * u), Math.round(18 * u));
    // 단계 숫자표: 체력 칸의 테두리와 낟알 줄 사이. 먹 테두리(위 · 양옆 · 아래)까지 그 틈에 든다
    const levelH = Math.max(8, foot - 2 - 2 * LEVEL_EDGE);
    const level = rect(m, h - xpH - LEVEL_FOOT - levelH, Math.round(36 * u), levelH);

    const tile = Math.round(44 * u);
    const big = Math.round(52 * u);
    const gap = Math.round(6 * u);
    const sep = Math.round(14 * u);
    const coinW = Math.round(96 * u);
    const coinH = Math.round(26 * u);
    const coins = rect(w - m - coinW, baseY - coinH, coinW, coinH);

    // 연장 · 재주 칸 수만큼 · 고유 재주를 한 줄로, 화면 가운데에. 칸이 많아 체력 칸에 닿으면 오른쪽으로 민다
    const rowW = big + gap + slots * (tile + gap) + sep - gap + tile;
    let x = Math.round((w - rowW) / 2);
    x = Math.max(x, health.x + health.w + Math.round(18 * u));
    const weapon = rect(x, baseY - big, big, big);
    x += big + gap;
    const skills: Rect[] = [];
    for (let i = 0; i < slots; i++) {
      skills.push(rect(x, baseY - tile, tile, tile));
      x += tile + gap;
    }
    x += sep - gap;
    const active = rect(x, baseY - tile, tile, tile);

    const bossW = Math.round(Math.min(w - m * 2, clamp(w * BOSS_BAR_WIDTH, BOSS_BAR_MIN, BOSS_BAR_MAX * scale)));
    const bossBar = rect(Math.round((w - bossW) / 2), m, bossW, Math.round(BOSS_BAR_H * u));
    const objW = Math.round(Math.min(w * BOSS_BAR_WIDTH, (opts.tall ? 300 : 236) * u));
    const objH = Math.round((opts.tall ? 62 : 32) * u);
    const objY = opts.boss ? bossBar.y + bossBar.h + Math.round(8 * u) : m;
    const objective = rect(Math.round((w - objW) / 2), objY, objW, objH);
    const timer = rect(objective.x, objective.y + objective.h + Math.round(4 * u), objective.w, Math.round(16 * u));

    const coop: Rect[] = [];
    const tagW = Math.round(Math.min(150 * u, w * 0.2));
    const tagH = Math.round(24 * u);
    for (let i = 0; i < coopN; i++) coop.push(rect(m, m + i * (tagH + Math.round(6 * u)), tagW, tagH));

    const inset = Math.round(30 * u);
    const top = timer.y + timer.h + Math.round(10 * u);
    const bottom = dash.y - Math.round(12 * u);
    const arrows = rect(inset, top, w - inset * 2, Math.max(40, bottom - top));
    const centre = rect(w * 0.3, h * 0.3, w * 0.4, h * 0.4);
    return { mode: 'wide', u, margin: m, health, dash, weapon, skills, active, coins, xp: rect(0, h - xpH, w, xpH), level, objective, timer, bossBar, coop, arrows, centre };
  }

  const narrowAt = (u: number): { lay: HudLayout; bottom: number } => {
    // 좁은 화면: 위에서부터 목표 → 우두머리 자리 → 체력·엽전 → 연장·재주
    const xpH = Math.max(3, Math.round(4 * u));
    const inner = w - m * 2;
    let y = m;

    const bossBar = rect(m, y, inner - NARROW_PAUSE_ROOM, Math.round(BOSS_BAR_H_NARROW * u));
    if (opts.boss) y += bossBar.h + Math.round(6 * u);

    const objW = Math.round(Math.min(inner, (opts.tall ? 260 : 210) * u));
    const objH = Math.round((opts.tall ? 56 : 28) * u);
    const objective = rect(Math.round((w - objW) / 2), y, objW, objH);
    y += objH + Math.round(4 * u);
    const timer = rect(objective.x, y, objective.w, Math.round(14 * u));
    y += timer.h + Math.round(6 * u);

    const coinW = Math.round(78 * u);
    const healthH = Math.round(26 * u);
    const healthW = Math.round(Math.min(200 * u, inner - coinW - 70 * u));
    const health = rect(m, y, healthW, healthH);
    const dash = rect(health.x + health.w + Math.round(8 * u), y + Math.round(4 * u), Math.round(62 * u), Math.round(18 * u));
    const coins = rect(w - m - coinW, y + Math.round((healthH - 22 * u) / 2), coinW, Math.round(22 * u));
    y += healthH + Math.round(8 * u);

    const gap = Math.round(5 * u);
    const sep = Math.round(10 * u);
    // 연장 · 재주 칸 수만큼 · 고유 재주가 한 줄에 들어가게 칸을 줄인다 (재주 넷이면 여섯 칸)
    const cells = Math.max(6, slots + 2);
    const tile = Math.floor(Math.min(40 * u, (inner - (cells - 1) * gap - sep) / (cells + 0.15)));
    const big = Math.round(tile * 1.15);
    let x = m;
    const weapon = rect(x, y, big, big);
    x += big + gap;
    const skills: Rect[] = [];
    for (let i = 0; i < slots; i++) {
      skills.push(rect(x, y + big - tile, tile, tile));
      x += tile + gap;
    }
    x += sep - gap;
    const active = rect(x, y + big - tile, tile, tile);
    y += big + Math.round(8 * u);

    const coop: Rect[] = [];
    const tagW = Math.round(Math.min(120 * u, inner / 3 - 6 * u));
    const tagH = Math.round(20 * u);
    for (let i = 0; i < coopN; i++) coop.push(rect(m + i * (tagW + Math.round(6 * u)), y, tagW, tagH));
    if (coopN > 0) y += tagH + Math.round(8 * u);

    const levelH = Math.round(18 * u) - 2 * LEVEL_EDGE;
    const level = rect(m, h - xpH - LEVEL_FOOT - levelH, Math.round(36 * u), levelH);
    const inset = Math.round(26 * u);
    const top = y + Math.round(8 * u);
    const arrows = rect(inset, top, w - inset * 2, Math.max(40, h - xpH - Math.round(36 * u) - top));
    const centre = rect(w * 0.2, h * 0.36, w * 0.6, h * 0.34);
    return { lay: { mode: 'narrow', u, margin: m, health, dash, weapon, skills, active, coins, xp: rect(0, h - xpH, w, xpH), level, objective, timer, bossBar, coop, arrows, centre }, bottom: y };
  };
  const u0 = scale * clamp(w / 400, 0.85, 1.15);
  const first = narrowAt(u0);
  // 위 띠가 화면의 3분의 1을 넘으면 통째로 줄인다(글씨 배율을 키운 작은 휴대폰)
  const limit = h * 0.34;
  if (first.bottom <= limit) return first.lay;
  return narrowAt(Math.max(u0 * 0.6, (u0 * (limit - m)) / (first.bottom - m))).lay;
}

const barkGeo = emptyGeo();

/**
 * 우두머리 체력바 칸 아래로 내려쓰는 한 줄 대사(받침과 테두리까지)의 아래 끝, CSS 픽셀.
 * 머리 위 표식(숫자 도장, 까마귀 노끈)은 이보다 아래에만 그려야 대사 글자에 닿지 않는다.
 */
export function bossClearBottom(bar: Rect): number {
  layoutGeo(barkGeo, bar);
  // 대사 받침은 barkY 아래로 글자 크기의 0.7 (bossbar 의 받침 1.45 × 0.48, 글자 아랫선 + 테두리도 그 안)
  return Math.ceil(barkGeo.barkY + 0.7 * barkGeo.barkSize + 1);
}
