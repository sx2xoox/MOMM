/**
 * HUD 의 자리 배치. 그림 없이 셈만 한다(화면 크기 → 각 칸의 사각형, CSS 픽셀).
 *
 *  넓은 화면: 왼쪽 아래 체력과 회피, 가운데 아래 연장·재주, 오른쪽 아래 엽전, 맨 아래 가장자리에 낟알 줄,
 *             가운데 위 목표(우두머리가 있으면 그 위에 우두머리 체력바 자리), 왼쪽 위 동료.
 *  좁은 화면(휴대폰 세로): 아래는 손가락 자리라서 전부 위 띠로 올린다. 낟알 줄만 맨 아래에 남는다.
 *
 * 어느 쪽이든 화면 한가운데(밤손님이 서는 곳)는 비워 둔다.
 */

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
  /** 재주 네 칸 */
  skills: Rect[];
  /** 고유 재주 */
  active: Rect;
  coins: Rect;
  /** 낟알 줄 (맨 아래 가장자리, 화면 너비 전체) */
  xp: Rect;
  /** 단계 숫자표 */
  level: Rect;
  objective: Rect;
  /** 길목에서 흐른 시간 (설정에서 켰을 때) */
  timer: Rect;
  /**
   * 우두머리 체력바 자리: 가운데 위, 화면 너비의 46% (420..860 px 로 묶는다. 좁은 화면에서는 여백을 뺀 전체).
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

export interface LayoutOpts {
  /** 설정의 글씨·HUD 배율 0.85..1.3 */
  uiScale?: number;
  /** 우두머리 체력바가 떠 있는가 (목표표가 그 아래로 내려간다) */
  boss?: boolean;
  /** 울음 끊기 목표: 목표표가 새벽 게이지만큼 커진다 */
  tall?: boolean;
  coop?: number;
}

export const SAFE_MARGIN = 16;
export const BOSS_BAR_WIDTH = 0.46;
export const BOSS_BAR_MIN = 420;
export const BOSS_BAR_MAX = 860;
/** 우두머리 체력바 자리의 높이 (HUD 단위) */
export const BOSS_BAR_H = 72;
/** 좁은 화면(휴대폰 세로)의 우두머리 체력바 자리 높이 */
export const BOSS_BAR_H_NARROW = 58;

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
    const level = rect(m, h - xpH - (foot - 3), Math.round(36 * u), foot - 3);

    const tile = Math.round(44 * u);
    const big = Math.round(52 * u);
    const gap = Math.round(6 * u);
    const sep = Math.round(14 * u);
    const rowW = big + gap + 4 * tile + 3 * gap + sep + tile;
    let x = Math.round((w - rowW) / 2);
    // 체력 칸과 겹치지 않게 오른쪽으로 민다
    x = Math.max(x, health.x + health.w + Math.round(18 * u));
    const weapon = rect(x, baseY - big, big, big);
    x += big + gap;
    const skills: Rect[] = [];
    for (let i = 0; i < 4; i++) {
      skills.push(rect(x, baseY - tile, tile, tile));
      x += tile + gap;
    }
    x += sep - gap;
    const active = rect(x, baseY - tile, tile, tile);

    const coinW = Math.round(96 * u);
    const coinH = Math.round(26 * u);
    const coins = rect(w - m - coinW, baseY - coinH, coinW, coinH);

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

    const bossBar = rect(m, y, inner, Math.round(BOSS_BAR_H_NARROW * u));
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
    // 여섯 칸이 한 줄에 들어가게 칸을 줄인다
    const tile = Math.floor(Math.min(40 * u, (inner - 5 * gap - sep) / 6.15));
    const big = Math.round(tile * 1.15);
    let x = m;
    const weapon = rect(x, y, big, big);
    x += big + gap;
    const skills: Rect[] = [];
    for (let i = 0; i < 4; i++) {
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

    const level = rect(m, h - xpH - Math.round(18 * u), Math.round(36 * u), Math.round(18 * u));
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
