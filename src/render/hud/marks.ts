/**
 * HUD 의 작은 표식들. hud.ts 가 칸을 다 그린 뒤 불러 얹는다(캔버스만 쓴다).
 *
 *  눈금       Player.gauges — 연장 칸 위의 종이띠 한두 줄(최대 셋). 점(pips) 또는 막대(bar). 찼을 때 옥빛.
 *  달         달 패를 쥐었을 때 재주 줄 오른쪽의 작은 달. 길목 시간 24초에 한 번 찼다 기운다(cards.md §2).
 *  번쩍       모으는 연장의 고리가 다 찬 프레임에 연장 칸이 한 번 하얘진다.
 *  자물쇠     다 키운 연장·재주인데 각성 열쇠 패가 아직 잠겨 있으면 칸 귀퉁이에 걸린다.
 *  금줄       우두머리·정예의 기절 내성(Enemy.lockImmune)이 남아 있는 동안 머리 위에 걸린 새끼줄. 남은 만큼 짧아진다.
 *  머리 숫자  EnemyDef.headNumber 가 가리키는 e.data 값을 머리 위 주사 도장에.
 *
 * 색: 밤손님의 것(눈금·달)은 찬 색, 닭의 것(금줄·도장)은 더운 색. 자물쇠는 종이와 먹.
 * 아래의 순수 함수(dashSlots · moonPhaseAt · moonOf · gaugeRows · gaugeRects · lockedSlots · headNumberOf · ropeFrac)는
 * 그림 없이 셈만 하므로 시험에서 바로 부른다.
 */
import { clamp01, TAU } from '@/core/math';
import { Cards, Characters, Skills, Weapons } from '@/sim/registry';
import type { Enemy, Player, PlayerGauge, WorldView } from '@/sim/types';
import type { Camera } from '../camera';
import { FOOT } from '../layers/shared';
import { alpha as rgba, mix, P } from '../palette';
import type { HudLayout, Rect } from './layout';
import type { TextPainter, TextStyle } from './text';

type G = CanvasRenderingContext2D;

/** 잠긴 것인가를 묻는 함수 (게임 쪽이 모음집에서 답한다). 생략하면 아무것도 잠겨 있지 않다 */
export type LockedQuery = (kind: 'card', id: string) => boolean;

/** WeaponInstance · SkillInstance 의 단계 끝 (sim/build 의 MAX_LEVEL 과 같다) */
const TOP_LEVEL = 5;
/** 달이 한 번 찼다 기우는 시간(초) */
export const MOON_CYCLE = 24;
/** 늘 보름으로 만드는 패 */
export const STEADY_MOON_CARD = 'gongsanmyeongwol';
/** 한 번에 그리는 눈금 줄 수 */
export const MAX_GAUGE_ROWS = 3;
/** 이보다 많은 점은 막대로 그린다 */
const MAX_PIPS = 10;

const INK_COOL = mix(P.ink, P.indigo, 0.62);

// ── 셈 ──────────────────────────────────────────────────────────────────────

/**
 * 회피 깃 칸 수. 밤손님의 기본 칸 + 'dashCharges' 능력치가 0 이하면 0(회피 칸을 그리지 않는다).
 * 그 밖에는 시뮬레이션의 dashMax 를 6 까지.
 */
export function dashSlots(p: Pick<Player, 'charId' | 'dashMax' | 'stats'>): number {
  const ch = Characters.find(p.charId);
  const total = ch ? ch.dash.charges + Math.round(p.stats.get('dashCharges')) : p.dashMax;
  if (total <= 0 || p.dashMax <= 0) return 0;
  return Math.min(6, p.dashMax);
}

/** 달의 차오름 0..1. 길목 시간 0 에서 그믐, 12 에서 보름, 24 에서 다시 그믐. steady 면 늘 1 */
export function moonPhaseAt(time: number, steady: boolean): number {
  if (steady) return 1;
  const m = ((time % MOON_CYCLE) + MOON_CYCLE) % MOON_CYCLE;
  return 1 - Math.abs(m / (MOON_CYCLE / 2) - 1);
}

export interface MoonState {
  /** 차오름 0..1 */
  phase: number;
  /** 차오르는 중(오른쪽이 밝다). 기우는 중이면 왼쪽이 밝다 */
  waxing: boolean;
  /** 공산명월: 늘 보름 */
  steady: boolean;
}

/** 달 패를 하나도 쥐지 않았으면 null */
export function moonOf(p: Pick<Player, 'cards'>, time: number, out: MoonState = { phase: 0, waxing: true, steady: false }): MoonState | null {
  let moon = false;
  let steady = false;
  for (let i = 0; i < p.cards.length; i++) {
    const c = p.cards[i]!;
    if (c.stacks <= 0) continue;
    if (c.defId === STEADY_MOON_CARD) steady = true;
    if (Cards.find(c.defId)?.suit === 'moon') moon = true;
  }
  if (!moon && !steady) return null;
  const m = ((time % MOON_CYCLE) + MOON_CYCLE) % MOON_CYCLE;
  out.phase = moonPhaseAt(time, steady);
  out.waxing = steady || m < MOON_CYCLE / 2;
  out.steady = steady;
  return out;
}

/**
 * 눈금의 앞뒤: 연장의 것(weapon:…) → 밤손님의 것(char:…) → 나머지(재주 · 패 · 족보 …).
 * 패 · 족보의 눈금이 늘어도 연장 칸 바로 위의 연장 눈금은 밀려나지 않는다
 */
function gaugeRank(key: string): number {
  if (key.startsWith('weapon:')) return 0;
  if (key.startsWith('char:')) return 1;
  return 2;
}

/** 무리 안에서는 이름 순: 눈금이 생기고 지는 차례와 상관없이 줄이 제자리에 있다 */
function byGaugeOrder(a: string, b: string): number {
  const d = gaugeRank(a) - gaugeRank(b);
  if (d !== 0) return d;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** 그릴 눈금 줄(최대 셋: 연장 → 밤손님 → 나머지, 같은 무리는 이름 순). max 가 0 이하인 것은 뺀다. 돌려주는 값 = 줄 수 */
export function gaugeRows(gauges: Readonly<Record<string, PlayerGauge>> | undefined, keys: string[], rows: PlayerGauge[]): number {
  keys.length = 0;
  rows.length = 0;
  if (!gauges) return 0;
  for (const k in gauges) {
    const v = gauges[k];
    if (v && v.max > 0 && Number.isFinite(v.value)) keys.push(k);
  }
  if (keys.length === 0) return 0;
  keys.sort(byGaugeOrder);
  if (keys.length > MAX_GAUGE_ROWS) keys.length = MAX_GAUGE_ROWS;
  for (let i = 0; i < keys.length; i++) rows.push(gauges[keys[i]!]!);
  return rows.length;
}

/** 점으로 그릴 것인가 (점이 너무 많으면 막대) */
export const asPips = (gauge: PlayerGauge): boolean => gauge.style === 'pips' && gauge.max <= MAX_PIPS;

/** 찼는가 */
export const gaugeFull = (gauge: PlayerGauge): boolean => gauge.value >= gauge.max - 1e-6;

/**
 * 눈금 줄의 자리(CSS 픽셀). 넓은 화면에서는 연장 칸 위로 쌓아 올리고, 좁은 화면에서는 칸 아래로 내려 쌓는다.
 * 첫 줄이 칸에 가장 가깝다.
 */
export function gaugeRects(lay: Pick<HudLayout, 'mode' | 'u' | 'weapon'>, rows: readonly PlayerGauge[], out: Rect[] = []): Rect[] {
  out.length = 0;
  const u = lay.u;
  const W = lay.weapon;
  const rowH = Math.round(10 * u);
  const gap = Math.max(2, Math.round(3 * u));
  const pip = Math.round(8 * u);
  const pipGap = Math.max(1, Math.round(2 * u));
  for (let i = 0; i < rows.length; i++) {
    const g = rows[i]!;
    const pad = Math.max(2, Math.round(2 * u));
    const w = asPips(g) ? pad * 2 + Math.ceil(g.max) * pip + (Math.ceil(g.max) - 1) * pipGap : W.w;
    const y = lay.mode === 'wide' ? W.y - Math.round(5 * u) - (i + 1) * rowH - i * gap : W.y + W.h + Math.round(5 * u) + i * (rowH + gap);
    out.push({ x: W.x, y, w: Math.max(rowH * 2, w), h: rowH });
  }
  return out;
}

/** 칸 번호(0 = 연장, 1.. = 든 재주 차례대로)마다 자물쇠를 걸까. 다 키웠고, 깨지 않았고, 열쇠 패가 잠긴 것만 */
export function lockedSlots(p: Pick<Player, 'weapon' | 'skills'>, locked: LockedQuery | undefined, out: boolean[] = []): boolean[] {
  out.length = 1 + p.skills.length;
  out.fill(false);
  if (!locked) return out;
  const w = p.weapon;
  const wd = Weapons.find(w.defId);
  if (wd?.awaken && !w.awakened && w.level >= TOP_LEVEL && locked('card', wd.awaken.requires)) out[0] = true;
  for (let i = 0; i < p.skills.length; i++) {
    const s = p.skills[i];
    if (!s || s.awakened || s.level < TOP_LEVEL) continue;
    const sd = Skills.find(s.defId);
    if (sd?.awaken && locked('card', sd.awaken.requires)) out[1 + i] = true;
  }
  return out;
}

/** 머리 위에 적을 수 (내림). 0 이면 그리지 않는다 */
export function headNumberOf(e: Pick<Enemy, 'def' | 'data'>): number {
  const key = e.def.headNumber;
  if (!key) return 0;
  const v = e.data[key];
  if (v === undefined || !Number.isFinite(v)) return 0;
  return Math.max(0, Math.floor(v));
}

/** 금줄의 남은 길이 0..1 (내성은 2초) */
export const ropeFrac = (lockImmune: number): number => clamp01(lockImmune / 2);

/**
 * 머리 위 표식이 놓일 높이(월드 y). markers 층이 쌓는 체력 눈금 · 울음 게이지 · 대장 표식 위로 올린다.
 */
export function headTop(e: Pick<Enemy, 'def' | 'scale' | 'flying' | 'boss' | 'elite' | 'leader' | 'hp' | 'maxHp' | 'crow'>, fy: number): number {
  const size = e.def.look.size * e.scale;
  // 우두머리는 머리 위에 따로 쌓인 것이 없고, 큰 몸은 볏 끝이 몸 크기의 1.2 배쯤에 온다
  if (e.boss) return fy - size * (e.flying ? 1.6 : 1.2) - 4;
  let top = fy - size * 1.36 - 5;
  if (e.flying) top -= size * 0.42;
  if ((e.elite || e.leader) && e.hp < e.maxHp && e.hp > 0) top -= 7;
  if (e.crow > 0.01) top -= 22;
  if (e.leader) top -= 20;
  return top;
}

// ── 그림 (gallery 도 쓴다) ─────────────────────────────────────────────────

/** 눈금 한 줄: 누런 종이띠 위에 쪽빛 점·막대. 찼으면 옥빛. pop 0..1 = 막 찼을 때 벌어지는 흰 테 */
export function drawGaugeRow(g: G, R: Rect, gauge: PlayerGauge, u: number, pop = 0): void {
  const full = gaugeFull(gauge);
  const b = Math.max(1, Math.round(u));
  g.fillStyle = P.ink;
  g.fillRect(R.x - b, R.y - b, R.w + b * 2, R.h + b * 2);
  g.fillStyle = P.paperAged;
  g.fillRect(R.x, R.y, R.w, R.h);
  const on = full ? P.jade : INK_COOL;
  const pad = Math.max(2, Math.round(2 * u));
  if (asPips(gauge)) {
    const n = Math.ceil(gauge.max);
    const pip = Math.round(8 * u);
    const pipGap = Math.max(1, Math.round(2 * u));
    const ph = R.h - pad * 2;
    const val = Math.max(0, Math.min(n, gauge.value));
    for (let i = 0; i < n; i++) {
      const x = R.x + pad + i * (pip + pipGap);
      g.fillStyle = P.paperShade;
      g.fillRect(x, R.y + pad, pip, ph);
      const f = clamp01(val - i);
      if (f > 0) {
        g.fillStyle = on;
        // 반쯤 찬 점은 아래에서부터 찬다
        const h = Math.max(1, Math.round(ph * f));
        g.fillRect(x, R.y + pad + ph - h, pip, h);
      }
    }
  } else {
    const iw = R.w - pad * 2;
    const ih = R.h - pad * 2;
    g.fillStyle = P.paperShade;
    g.fillRect(R.x + pad, R.y + pad, iw, ih);
    const f = clamp01(gauge.value / gauge.max);
    if (f > 0) {
      g.fillStyle = on;
      g.fillRect(R.x + pad, R.y + pad, Math.max(1, Math.round(iw * f)), ih);
    }
  }
  if (pop > 0) {
    const grow = (1 - pop) * 5 * u;
    g.strokeStyle = P.white;
    g.globalAlpha = pop;
    g.lineWidth = Math.max(1, 2 * u * pop);
    g.strokeRect(R.x - b - grow, R.y - b - grow, R.w + (b + grow) * 2, R.h + (b + grow) * 2);
    g.globalAlpha = 1;
  }
}

/**
 * 작은 달. (cx, cy) 가운데, r 반지름(CSS 픽셀). 어두운 쪽은 쪽빛, 밝은 쪽은 달빛.
 * halo 0..1 = 보름 둘레의 옅은 테, pop 0..1 = 막 보름이 됐을 때 벌어지는 테.
 */
export function drawMoon(g: G, cx: number, cy: number, r: number, phase: number, waxing: boolean, halo = 0, pop = 0): void {
  const f = clamp01(phase);
  const ring = Math.max(1.2, r * 0.16);
  if (halo > 0) {
    g.globalAlpha = 0.28 * halo;
    g.fillStyle = P.moon;
    g.beginPath();
    g.arc(cx, cy, r + ring + r * 0.38, 0, TAU);
    g.fill();
    g.globalAlpha = 1;
  }
  g.fillStyle = P.black;
  g.beginPath();
  g.arc(cx, cy, r + ring, 0, TAU);
  g.fill();
  g.fillStyle = P.indigo;
  g.beginPath();
  g.arc(cx, cy, r, 0, TAU);
  g.fill();
  if (f > 0.01) {
    g.save();
    g.translate(cx, cy);
    if (!waxing) g.scale(-1, 1);
    g.fillStyle = P.moon;
    g.beginPath();
    // 밝은 쪽 반원(오른쪽) + 경계 타원
    g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    const rx = Math.max(0.001, r * Math.abs(1 - 2 * f));
    if (f < 0.5) g.ellipse(0, 0, rx, r, 0, Math.PI / 2, -Math.PI / 2, true);
    else g.ellipse(0, 0, rx, r, 0, Math.PI / 2, (3 * Math.PI) / 2, false);
    g.closePath();
    g.fill();
    // 달 얼룩 둘: 밝은 쪽에만 보인다
    g.clip();
    g.fillStyle = mix(P.moon, P.indigoLit, 0.22);
    g.beginPath();
    g.arc(r * 0.28, -r * 0.22, r * 0.2, 0, TAU);
    g.moveTo(r * 0.02 + r * 0.14, r * 0.4);
    g.arc(r * 0.02, r * 0.4, r * 0.14, 0, TAU);
    g.fill();
    g.restore();
  } else {
    // 그믐: 자리만 보이게 달빛 테 한 줄
    g.strokeStyle = rgba(P.moon, 0.5);
    g.lineWidth = Math.max(1, r * 0.1);
    g.beginPath();
    g.arc(cx, cy, r - g.lineWidth / 2, 0, TAU);
    g.stroke();
  }
  if (pop > 0) {
    g.globalAlpha = pop * 0.9;
    g.strokeStyle = P.white;
    g.lineWidth = Math.max(1, ring * pop * 1.4);
    g.beginPath();
    g.arc(cx, cy, r + ring + (1 - pop) * r * 0.8, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
  }
}

/**
 * 자물쇠: 쇠통에 둥근 고리. 작게 그려도 자물쇠로 읽히도록 고리는 둥글고 몸통 너비의 절반을 넘게 잡는다
 * (각진 낮은 고리는 가방 손잡이로 읽힌다). 무쇠빛과 먹만 쓴다. (x, y) = 몸통 가운데, s = 몸통 너비(CSS 픽셀).
 */
export function drawLock(g: G, x: number, y: number, s: number): void {
  const w = s;
  const h = s * LOCK_BODY;
  const ra = s * LOCK_ARCH;
  const o = Math.max(1, s * 0.075);
  const top = y - h / 2;
  g.lineJoin = 'round';
  g.lineCap = 'butt';
  // 고리: 몸통 위로 솟은 반달
  g.beginPath();
  g.moveTo(x - ra, top + h * 0.2);
  g.arc(x, top, ra, Math.PI, 0);
  g.lineTo(x + ra, top + h * 0.2);
  g.strokeStyle = P.black;
  g.lineWidth = o * 3.6;
  g.stroke();
  g.strokeStyle = P.ash;
  g.lineWidth = o * 1.6;
  g.stroke();
  // 몸통: 귀를 조금 죽인 무쇠 네모
  const c = Math.min(h * 0.22, w * 0.12);
  const body = (): void => {
    g.beginPath();
    g.moveTo(x - w / 2 + c, top);
    g.lineTo(x + w / 2 - c, top);
    g.lineTo(x + w / 2, top + c);
    g.lineTo(x + w / 2, top + h - c);
    g.lineTo(x + w / 2 - c, top + h);
    g.lineTo(x - w / 2 + c, top + h);
    g.lineTo(x - w / 2, top + h - c);
    g.lineTo(x - w / 2, top + c);
    g.closePath();
  };
  body();
  g.strokeStyle = P.black;
  g.lineWidth = o * 2.2;
  g.stroke();
  g.fillStyle = P.ashDark;
  g.fill();
  g.save();
  g.clip();
  // 그림자 면 하나: 아랫단. 윗단에 쇠빛 한 줄
  g.fillStyle = P.inkSoft;
  g.fillRect(x - w / 2, y + h * 0.18, w, h);
  g.fillStyle = P.ash;
  g.fillRect(x - w / 2, top, w, Math.max(1, h * 0.2));
  g.restore();
  // 열쇠 구멍
  g.fillStyle = P.black;
  g.beginPath();
  g.arc(x, y - h * 0.06, Math.max(0.9, h * 0.15), 0, TAU);
  g.fill();
  g.fillRect(x - Math.max(0.5, h * 0.06), y - h * 0.06, Math.max(1, h * 0.12), h * 0.3);
}

/** 자물쇠 몸통 높이 · 고리 반지름 (몸통 너비에 대한 비) */
const LOCK_BODY = 0.62;
const LOCK_ARCH = 0.29;

/** 자물쇠를 칸에 거는 자리: 오른쪽 위 귀퉁이 안쪽. 칸 밖으로 나가지 않아 칸 위의 눈금과 겹치지 않는다 */
export function lockSpot(R: Rect, out: { x: number; y: number; s: number } = { x: 0, y: 0, s: 0 }): { x: number; y: number; s: number } {
  const s = Math.round(R.w * 0.34);
  const inset = Math.max(3, R.w * 0.08);
  out.s = s;
  out.x = R.x + R.w - inset - s / 2;
  out.y = R.y + inset + s * LOCK_ARCH + (s * LOCK_BODY) / 2 + 1;
  return out;
}

/**
 * 금줄: 짚을 왼새끼로 꼰 줄에 붉은 고추 하나와 숯 하나. (cx, cy) = 줄 가운데, s = 크기 배율(1 = 월드 1 단위가 CSS 1 픽셀),
 * frac 0..1 = 남은 길이. 닭의 것이라 짚빛·주홍·먹.
 */
export function drawRope(g: G, cx: number, cy: number, s: number, frac: number, t = 0): void {
  const k = clamp01(frac);
  if (k <= 0) return;
  const half = (6 + 10 * k) * s;
  const sag = 2.2 * s;
  const sway = Math.sin(t * 2.4) * 0.6 * s;
  const x0 = cx - half;
  const x1 = cx + half;
  const at = (q: number): number => cy + sag * 4 * q * (1 - q);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const path = (): void => {
    g.beginPath();
    g.moveTo(x0, cy);
    g.quadraticCurveTo(cx, cy + sag * 2, x1, cy);
  };
  path();
  g.strokeStyle = P.black;
  g.lineWidth = 5 * s;
  g.stroke();
  g.strokeStyle = P.henCream;
  g.lineWidth = 3 * s;
  g.stroke();
  // 꼰 자국: 비스듬한 먹 금
  g.strokeStyle = P.henBrown;
  g.lineWidth = Math.max(0.8, 0.9 * s);
  g.beginPath();
  const n = Math.max(2, Math.round((half * 2) / (3 * s)));
  for (let i = 1; i < n; i++) {
    const q = i / n;
    const x = x0 + (x1 - x0) * q;
    const y = at(q);
    g.moveTo(x - 0.9 * s, y + 1.2 * s);
    g.lineTo(x + 0.9 * s, y - 1.2 * s);
  }
  g.stroke();
  // 양 끝 짚 꼬리
  g.strokeStyle = P.henCream;
  g.lineWidth = Math.max(0.8, 1 * s);
  g.beginPath();
  for (const [x, d] of [
    [x0, -1],
    [x1, 1],
  ] as const) {
    g.moveTo(x, cy);
    g.lineTo(x + d * 2.6 * s, cy - 1.6 * s);
    g.moveTo(x, cy);
    g.lineTo(x + d * 3 * s, cy + 0.6 * s);
  }
  g.stroke();
  // 매단 것: 왼쪽에 고추, 오른쪽에 숯 (줄이 짧아지면 숯부터 빠진다)
  const hang = (q: number, draw: (x: number, y: number) => void): void => {
    const x = x0 + (x1 - x0) * q + sway;
    const y = at(q);
    g.strokeStyle = P.black;
    g.lineWidth = Math.max(0.8, 0.8 * s);
    g.beginPath();
    g.moveTo(x0 + (x1 - x0) * q, y);
    g.lineTo(x, y + 2.4 * s);
    g.stroke();
    draw(x, y + 2.4 * s);
  };
  hang(k > 0.45 ? 0.32 : 0.5, (x, y) => {
    // 고추: 아래로 처진 가는 눈물 꼴
    g.beginPath();
    g.moveTo(x - 1.5 * s, y);
    g.quadraticCurveTo(x - 1.8 * s, y + 4 * s, x + 0.4 * s, y + 6.6 * s);
    g.quadraticCurveTo(x + 1.8 * s, y + 3 * s, x + 1.4 * s, y);
    g.closePath();
    g.fillStyle = P.black;
    g.lineWidth = 1.6 * s;
    g.strokeStyle = P.black;
    g.stroke();
    g.fillStyle = P.vermilion;
    g.fill();
    // 꼭지
    g.fillStyle = mix(P.henBrown, P.ink, 0.35);
    g.fillRect(x - 1.2 * s, y - 0.6 * s, 2.4 * s, 1.2 * s);
  });
  if (k > 0.45) {
    hang(0.68, (x, y) => {
      // 숯: 모난 덩이
      g.beginPath();
      g.moveTo(x - 2 * s, y + 0.4 * s);
      g.lineTo(x + 1.6 * s, y);
      g.lineTo(x + 2.2 * s, y + 2.6 * s);
      g.lineTo(x - 0.2 * s, y + 3.6 * s);
      g.lineTo(x - 2.4 * s, y + 2.4 * s);
      g.closePath();
      g.strokeStyle = P.black;
      g.lineWidth = 1.4 * s;
      g.stroke();
      g.fillStyle = P.henBlack;
      g.fill();
    });
  }
}

/** 머리 숫자 도장의 너비: 글 너비 tw 에 여백을 더하되 정사각보다 좁지 않게 */
export const sealWidth = (h: number, tw: number): number => Math.max(h, tw + h * 0.5);

/** 머리 숫자 도장의 바탕: 먹 테를 두른 주사 네모. (cx, cy) 가운데, w·h 크기(CSS 픽셀). 숫자는 부르는 쪽이 얹는다 */
export function drawSealPlate(g: G, cx: number, cy: number, w: number, h: number): void {
  const o = Math.max(1, h * 0.1);
  g.fillStyle = P.black;
  g.fillRect(cx - w / 2 - o, cy - h / 2 - o, w + o * 2, h + o * 2);
  g.fillStyle = P.cinnabar;
  g.fillRect(cx - w / 2, cy - h / 2, w, h);
  // 닳은 귀퉁이
  g.fillStyle = P.black;
  g.fillRect(cx + w / 2 - o * 1.4, cy - h / 2, o * 1.4, o * 1.4);
}

/** 도장 숫자의 글 모양 (기기 픽셀 크기 px) */
export const sealText = (px: number): TextStyle => ({ role: 'num', size: px, weight: 700, color: P.paperLit });

// ── 묶음 ────────────────────────────────────────────────────────────────────

export interface MarkEnv {
  /** HUD 단위 하나의 CSS 픽셀 수 */
  u: number;
  /** 기기 픽셀 / CSS 픽셀 */
  D: number;
  dt: number;
  /** HUD 가 흘린 시간(초) — 까딱임에만 쓴다 */
  clock: number;
  painter: TextPainter;
  /** 이 높이(CSS 픽셀)보다 위로는 머리 표식을 올리지 않는다 (우두머리 체력바 밑). 0 = 없음 */
  clearTop: number;
}

export interface HudMarks {
  /** 닭 머리 위 표식(금줄 · 머리 숫자). g 는 CSS 픽셀 변환(setTransform(D…))이 걸린 화면 층 */
  world(g: G, world: WorldView, cam: Camera, alpha: number, env: MarkEnv): void;
  /** 칸 둘레 표식(눈금 · 달 · 번쩍 · 자물쇠). 칸을 다 그린 뒤 부른다 */
  panel(g: G, p: Player, world: WorldView, lay: HudLayout, env: MarkEnv): void;
  /** 싸움터가 바뀔 때 */
  reset(): void;
}

export interface HudMarksOpts {
  locked?: LockedQuery;
}

export function createHudMarks(opts: HudMarksOpts = {}): HudMarks {
  const keys: string[] = [];
  const rows: PlayerGauge[] = [];
  const rects: Rect[] = [];
  const locks: boolean[] = [];
  const spot = { x: 0, y: 0, s: 0 };
  const moon: MoonState = { phase: 0, waxing: true, steady: false };
  /** 줄 이름마다 직전에 찼었는가, 막 찬 테 */
  const wasFull = new Map<string, boolean>();
  const pops = new Map<string, number>();
  let lastCharge = 0;
  let flash = 0;
  let flashFresh = false;
  let moonWasFull = false;
  let moonPop = 0;
  let fresh = true;
  const sealStyles = new Map<number, TextStyle>();

  function sealStyle(px: number): TextStyle {
    let st = sealStyles.get(px);
    if (!st) {
      if (sealStyles.size > 16) sealStyles.clear();
      st = sealText(px);
      sealStyles.set(px, st);
    }
    return st;
  }

  function gauges(g: G, p: Player, lay: HudLayout, env: MarkEnv): void {
    const n = gaugeRows(p.gauges, keys, rows);
    if (n === 0) {
      if (wasFull.size > 0) {
        wasFull.clear();
        pops.clear();
      }
      return;
    }
    gaugeRects(lay, rows, rects);
    for (let i = 0; i < n; i++) {
      const k = keys[i]!;
      const gv = rows[i]!;
      const full = gaugeFull(gv);
      if (full && wasFull.get(k) === false && !fresh) pops.set(k, 1);
      wasFull.set(k, full);
      const pop = pops.get(k) ?? 0;
      drawGaugeRow(g, rects[i]!, gv, lay.u, pop);
      if (pop > 0) pops.set(k, Math.max(0, pop - env.dt * 3.6));
    }
  }

  function moonMark(g: G, p: Player, world: WorldView, lay: HudLayout, env: MarkEnv): void {
    const m = moonOf(p, world.combat.time, moon);
    if (!m) {
      moonWasFull = false;
      moonPop = 0;
      return;
    }
    const full = m.phase >= 0.985;
    if (full && !moonWasFull && !fresh && !m.steady) moonPop = 1;
    moonWasFull = full;
    const A = lay.active;
    const u = lay.u;
    let r: number;
    let cx: number;
    let cy: number;
    if (lay.mode === 'wide') {
      r = Math.round(11 * u);
      cx = A.x + A.w + Math.round(10 * u) + r;
      cy = A.y + A.h / 2;
    } else {
      // 좁은 화면: 칸 줄 오른쪽에 틈이 없어 고유 재주 칸 오른쪽 위 귀퉁이에 건다
      r = Math.round(A.w * 0.21);
      cx = A.x + A.w - r * 0.35;
      cy = A.y + r * 0.35;
    }
    const halo = clamp01((m.phase - 0.9) / 0.1);
    drawMoon(g, cx, cy, r, m.phase, m.waxing, halo, moonPop);
    if (moonPop > 0) moonPop = Math.max(0, moonPop - env.dt * 2.4);
  }

  function chargeFlash(g: G, p: Player, lay: HudLayout, env: MarkEnv): void {
    const c = p.weapon.charge;
    if (c >= 0.999 && lastCharge < 0.999 && !fresh) {
      flash = 1;
      flashFresh = true;
    }
    lastCharge = c;
    if (flash <= 0) return;
    const R = lay.weapon;
    const u = lay.u;
    const b = Math.max(1.5, 2 * u);
    if (flashFresh) {
      // 다 찬 그 프레임: 칸 안이 한 번 하얘진다
      g.globalAlpha = 0.85;
      g.fillStyle = P.white;
      g.fillRect(R.x + b, R.y + b, R.w - b * 2, R.h - b * 2);
      flashFresh = false;
    }
    const grow = (1 - flash) * 8 * u;
    g.globalAlpha = flash;
    g.strokeStyle = P.celadon;
    g.lineWidth = Math.max(1, 3 * u * flash);
    g.strokeRect(R.x - grow, R.y - grow, R.w + grow * 2, R.h + grow * 2);
    g.globalAlpha = 1;
    flash = Math.max(0, flash - env.dt * 5);
  }

  function lockMarks(g: G, p: Player, lay: HudLayout): void {
    if (!opts.locked) return;
    lockedSlots(p, opts.locked, locks);
    for (let i = 0; i < locks.length; i++) {
      if (!locks[i]) continue;
      // 그려진 칸이 없는 재주(칸 수 상한 너머)는 건너뛴다
      const R = i === 0 ? lay.weapon : lay.skills[i - 1];
      if (!R) continue;
      lockSpot(R, spot);
      drawLock(g, spot.x, spot.y, spot.s);
    }
  }

  return {
    world(g, world, cam, alpha, env) {
      const es = world.enemies;
      const D = env.D;
      const z = cam.scale / D;
      for (let i = 0; i < es.length; i++) {
        const e = es[i]!;
        if (e.dead || e.spawnT > 0) continue;
        const num = headNumberOf(e);
        const rope = (e.boss !== null || e.elite) && e.lockImmune > 0 ? ropeFrac(e.lockImmune) : 0;
        if (num <= 0 && rope <= 0) continue;
        const x = e.px + (e.x - e.px) * alpha;
        const y = e.py + (e.y - e.py) * alpha;
        if (!cam.sees(x, y, e.radius + 40)) continue;
        const fy = y + e.radius * FOOT;
        let top = headTop(e, fy);
        const sx = (x * cam.scale + cam.tx) / D;
        if (num > 0) {
          const h = Math.max(11, 13 * z);
          // 도장 높이 h 는 CSS 픽셀, top 은 월드 단위
          const hw = h / z;
          const sy = Math.max(env.clearTop + h / 2 + 2, ((top - hw / 2 - 2) * cam.scale + cam.ty) / D);
          const label = String(num);
          const st = sealStyle(Math.round(Math.max(9, h * 0.78) * D));
          drawSealPlate(g, sx, sy, sealWidth(h, env.painter.width(label, st) / D), h);
          g.setTransform(1, 0, 0, 1, 0, 0);
          env.painter.draw(g, label, sx * D, sy * D, st, 0.5);
          g.setTransform(D, 0, 0, D, 0, 0);
          top -= hw + 4;
        }
        if (rope > 0) {
          // 매단 고추·숯이 줄 아래로 9 쯤 늘어지므로 그만큼 띄운다
          const sy = Math.max(env.clearTop + 4 * z, ((top - (e.boss ? 18 : 11)) * cam.scale + cam.ty) / D);
          // 우두머리는 머리 위 표식이 따로 없고 몸이 커서, 몸 가운데보다 머리 쪽(앞)에 걸어야 제 것으로 읽힌다
          const rx = e.boss ? sx + (e.facing * e.def.look.size * e.scale * 0.3 * cam.scale) / D : sx;
          drawRope(g, rx, sy, Math.max(0.9, z) * (e.boss ? 1.75 : 1), rope, env.clock + e.id);
        }
      }
    },
    panel(g, p, world, lay, env) {
      gauges(g, p, lay, env);
      chargeFlash(g, p, lay, env);
      lockMarks(g, p, lay);
      moonMark(g, p, world, lay, env);
      fresh = false;
    },
    reset() {
      fresh = true;
      wasFull.clear();
      pops.clear();
      lastCharge = 0;
      flash = 0;
      flashFresh = false;
      moonWasFull = false;
      moonPop = 0;
    },
  };
}
