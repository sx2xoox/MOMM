/**
 * 가마솥 덧그림 — 제 발로 걸어 나온 무쇠솥(docs/plan/bosses.md 5장).
 *
 *  under  짧은 솥발 셋, 밑불(장작 두 개와 불꽃, 땅에 번진 불빛).
 *  over   허리를 두른 솥전, 등 위의 아가리 테와 국물 낯, 김 두 줄.
 *         crow 게이지만큼 국물이 차오르고 거품이 늘며, 다 차면 테 밖으로 넘친다.
 *         windup 국자를 든 팔이 국물에서 나온다 · attack(구르기) 솥이 옆으로 누워 구른다 · stun 김이 한꺼번에 빠진다.
 *  단계 1 옆구리에 붉은 금이 가고 국물이 검붉다.
 *  쓰러지면(엔진의 표시 'down') 밑불이 잦아들어 꺼지고, 앞으로 기운 아가리에서 국물이 쏟아져 땅에 고인다.
 *  불이 꺼지면 무쇠도 식는다: 몸의 불씨 결(charred)과 붉은 금 위로 재빛이 천천히 덮여 검게 가라앉는다.
 */
import { bossLookMark } from '@/sim/boss';
import { wingOutline } from '../chicken/parts';
import { P } from '../../palette';
import type { BossOverlayRig, G } from '../api';
import { kit as baseKit } from '../kit';
import type { DrawKit, Part } from '../kit';
import type { BodyFrame, OverlayReach } from './saebyeokjabi';
import { TAU, bodyFrame, flat, hullPathOf, lerp, onBody, onGround, phaseOf, smooth } from './saebyeokjabi';

const LAST_PHASE = 1;

const IRON = P.henBlack;
const IRON_LIT = P.ashDark;
const IRON_EDGE = P.ash;
const WOOD = baseKit.mix(P.henBrown, P.ink, 0.3);
const WOOD_LIT = P.henBrown;
/** 국물: 단계 0 누런 국물, 단계 1 검붉은 국물 */
const BROTH = [baseKit.mix(P.batter, P.henBrown, 0.35), baseKit.mix(P.cinnabar, P.ink, 0.42)] as const;
const BROTH_LIT = [P.batter, P.vermilion] as const;
const STEAM = P.paperLit;

interface Rim {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rot: number;
}

/**
 * 아가리: 등 위, 몸이 기운 만큼 같이 기운다. 다만 울 때(crow)는 몸을 젖혀도 아가리는 수평 그대로다.
 * 끓어 넘치는 국물 낯이 기울면 솥이 쏟아지는 것처럼 읽힌다. 젖힌 만큼 테 자리를 앞으로 돌려 등 꼭대기에 둔다
 */
function rimOf(f: BodyFrame): Rim {
  const b = f.bird;
  if (!b) {
    const a = f.a.body;
    return { x: a.x - 0.08, y: a.y - a.ry * 0.8, rx: 0.3, ry: 0.075, rot: 0 };
  }
  const back = f.p.anim === 'crow' ? Math.max(0, -f.p.pitch) : 0;
  const [x, y] = b.ell(102 - (back * 180) / Math.PI, 0.8);
  return { x, y, rx: 0.31, ry: 0.08, rot: -(b.tilt - back) };
}

function rimPt(r: Rim, u: number, v: number): [number, number] {
  const c = Math.cos(r.rot);
  const s = Math.sin(r.rot);
  return [r.x + u * r.rx * c - v * r.ry * s, r.y + u * r.rx * s + v * r.ry * c];
}

// ── 밑 ──────────────────────────────────────────────────────────

function potLegs(g: G, k: DrawKit, f: BodyFrame): void {
  const ink = f.tone(P.ink);
  const b = f.a.body;
  const legs: [number, number, boolean][] = [
    [b.x - 0.04, -0.035, true],
    [b.x - 0.36, 0, false],
    [b.x + 0.26, 0, false],
  ];
  for (const [x, y, far] of legs) {
    const path = k.poly([x - 0.045, y - 0.16, x + 0.045, y - 0.16, x + 0.032, y, x - 0.032, y]);
    k.group(g, [{ path, fill: f.tone(far ? baseKit.darken(IRON, 0.3) : IRON), shade: f.tone(IRON_LIT), shadeDx: -0.012, shadeDy: 0 }], f.w, ink);
  }
}

/** heat 1 = 한창 타는 밑불, 0 = 꺼진 장작(쓰러질 때 잦아든다) */
function fire(g: G, k: DrawKit, f: BodyFrame, heat = 1): void {
  const ink = f.tone(P.ink);
  const b = f.a.body;
  const t = f.t;
  // 땅에 번진 불빛(평평한 반투명 두 겹)
  flat(g, k.ellipse(b.x - 0.04, 0.0, 0.78, 0.14, 0), f.tone(P.persimmon), (0.16 + 0.04 * Math.sin(t * 9)) * heat);
  flat(g, k.ellipse(b.x - 0.04, 0.0, 0.48, 0.08, 0), f.tone(P.dawn), (0.14 + 0.04 * Math.sin(t * 13 + 1)) * heat);
  // 불꽃: 몸 밑에서 옆으로 혀를 날름거린다
  const tongues = heat > 0.04 ? [-0.5, -0.32, -0.14, 0.06, 0.24, 0.4] : [];
  tongues.forEach((dx, i) => {
    const h = heat * (0.16 + 0.1 * Math.abs(Math.sin(t * (7 + i) + i * 1.7)) + (i === 0 || i === tongues.length - 1 ? 0.06 : 0));
    const x = b.x + dx;
    const sway = Math.sin(t * 11 + i * 2.3) * 0.03;
    const outer = k.blob([x - 0.07, 0.0, x - 0.05, -h * 0.45, x + sway, -h, x + 0.05, -h * 0.45, x + 0.07, 0.0], 0.45);
    const inner = k.blob([x - 0.035, 0.0, x - 0.025, -h * 0.35, x + sway * 0.6, -h * 0.62, x + 0.025, -h * 0.35, x + 0.035, 0.0], 0.45);
    k.group(g, [{ path: outer, fill: f.tone(P.vermilion) }, { path: inner, fill: f.tone(P.dawn) }], f.w * 0.8, f.tone(P.cinnabar));
  });
  // 장작 두 개가 엇갈렸다
  const logs: Part[] = [];
  for (const [x0, y0, x1, y1] of [
    [b.x - 0.45, 0.03, b.x + 0.25, -0.01],
    [b.x - 0.3, -0.01, b.x + 0.38, 0.035],
  ] as const) {
    logs.push({ path: k.limb(x0, y0, 0.036, x1, y1, 0.032), fill: f.tone(WOOD), shade: f.tone(WOOD_LIT), shadeDx: 0, shadeDy: 0.02 });
  }
  k.group(g, logs, f.w, ink);
  // 장작 끝의 나이테와 숯불(꺼지면 재)
  g.fillStyle = f.tone(heat > 0.3 ? P.persimmon : P.ash);
  g.beginPath();
  g.arc(b.x + 0.38, 0.035, 0.018, 0, TAU);
  g.arc(b.x - 0.45, 0.03, 0.018, 0, TAU);
  g.fill();
}

/** 꺼진 밑불에서 오르는 가는 연기 두 줄 */
function smoke(g: G, k: DrawKit, f: BodyFrame, a: number): void {
  if (a <= 0.02) return;
  const b = f.a.body;
  for (let i = 0; i < 2; i++) {
    const x0 = b.x - 0.3 + i * 0.5;
    const pts: number[] = [];
    for (let j = 0; j <= 6; j++) {
      const u = j / 6;
      pts.push(x0 + Math.sin(u * 4 - f.t * 2 + i * 2) * 0.03 * u - 0.05 * u, -0.02 - 0.3 * u);
    }
    g.save();
    g.globalAlpha *= 0.5 * a;
    k.stroke(g, pts, 0.03, 0.008, { color: P.ash, smooth: true, seed: f.seed + 70 + i, wobble: 0.1 });
    g.restore();
  }
}

/**
 * 쓰러진 솥(엔진의 표시 'down'): 밑불이 잦아들어 꺼지고, 앞으로 기운 아가리에서 국물이 쏟아져 앞쪽 땅에 고인다.
 * spill 0..1 = 고인 국물이 번진 정도
 */
function spilt(g: G, k: DrawKit, f: BodyFrame, ph: number, spill: number): void {
  if (spill <= 0.01) return;
  const b = f.a.body;
  const cx = b.x + 0.42 + 0.16 * spill;
  const rx = 0.12 + 0.42 * spill;
  const ry = 0.035 + 0.09 * spill;
  const pool = k.blob(
    [cx - rx, 0.01, cx - rx * 0.4, -ry, cx + rx * 0.5, -ry * 0.8, cx + rx, 0.0, cx + rx * 0.3, ry * 0.9, cx - rx * 0.6, ry * 0.7],
    0.5,
  );
  k.group(g, [{ path: pool, fill: f.tone(BROTH[ph]!), shade: f.tone(BROTH_LIT[ph]!), shadeDx: -0.02, shadeDy: -0.015 }], f.w * 0.8, f.tone(P.ink));
  // 쏟아지는 줄기: 다 쏟으면 끊긴다
  const pour = 1 - smooth((spill - 0.75) / 0.25);
  if (pour > 0.02) {
    const r = rimOf(f);
    const [x0, y0] = rimPt(r, 0.95, 0);
    const line = [x0, y0, x0 + 0.08, (y0 + 0.0) * 0.5, cx - rx * 0.5, 0.0];
    k.stroke(g, line, 0.05 * pour, 0.03 * pour, { color: f.tone(BROTH[ph]!), smooth: true, seed: f.seed + 77, wobble: 0.08 });
  }
}

// ── 몸 ──────────────────────────────────────────────────────────

/** 솥전: 허리를 두른 넓은 테. 가마솥 꼴은 이것으로 읽힌다 */
function flange(g: G, k: DrawKit, f: BodyFrame): void {
  if (!f.bird) return;
  const b = f.bird;
  const ink = f.tone(P.ink);
  const [lx, ly] = b.ell(186, 1.13);
  const [rx, ry] = b.ell(-6, 1.13);
  const [mx, my] = b.ell(270, 0.32);
  const band = k.ribbon([lx, ly, lerp(lx, mx, 0.5), lerp(ly, my, 0.55) + 0.02, mx, my + 0.02, lerp(mx, rx, 0.5), lerp(my, ry, 0.45) + 0.02, rx, ry], 0.06, 0.06, { profile: 'even', seed: f.seed + 500, wobble: 0.05 });
  k.group(g, [{ path: band, fill: f.tone(IRON_LIT), shade: f.tone(IRON), shadeDx: 0, shadeDy: -0.025 }], f.w, ink);
  // 윗단에 비친 불빛
  k.stroke(g, [lx + 0.03, ly - 0.022, lerp(lx, mx, 0.5), lerp(ly, my, 0.55) - 0.002, mx, my - 0.002, lerp(mx, rx, 0.5), lerp(my, ry, 0.45) - 0.002, rx - 0.03, ry - 0.022], f.w * 1.1, f.w * 1.1, { color: f.tone(IRON_EDGE), seed: f.seed + 501, profile: 'even' });
}

/** 아가리 테와 국물. level 0..1, 거품 수는 끓는 정도 */
function mouth(g: G, k: DrawKit, f: BodyFrame, ph: number): void {
  const r = rimOf(f);
  const ink = f.tone(P.ink);
  const boil = f.p.anim === 'crow' ? f.charge : 0;
  const level = 0.62 + 0.38 * boil;
  const outer = k.ellipse(r.x, r.y, r.rx, r.ry, r.rot);
  const inner = k.ellipse(r.x, r.y + 0.006, r.rx * 0.8, r.ry * 0.62, r.rot);
  k.group(g, [{ path: outer, fill: f.tone(IRON_LIT) }], f.w, ink);
  g.fillStyle = f.tone(baseKit.darken(IRON, 0.4));
  g.fill(inner);
  // 국물 낯: 차오를수록 넓어져 테에 닿는다
  const broth = k.ellipse(r.x, r.y + 0.012 * (1 - level), r.rx * 0.8 * level, r.ry * 0.62 * level, r.rot);
  k.clipped(g, inner, () => {
    g.fillStyle = f.tone(BROTH[ph]!);
    g.fill(broth);
    // 거품
    const n = 2 + Math.floor(boil * 7);
    for (let i = 0; i < n; i++) {
      const h1 = k.hash2(i, f.seed + 510);
      const life = (f.t * (1.2 + boil * 2.5) + h1) % 1;
      const [bx, by] = rimPt(r, (k.hash2(i, f.seed + 511) - 0.5) * 1.3 * level, (k.hash2(i, f.seed + 512) - 0.5) * 0.9 * level);
      const rad = (0.012 + 0.016 * h1) * Math.sin(life * Math.PI);
      if (rad <= 0.002) continue;
      g.fillStyle = f.tone(BROTH_LIT[ph]!);
      g.beginPath();
      g.ellipse(bx, by - rad * 0.3, rad, rad * 0.7, 0, 0, TAU);
      g.fill();
      g.strokeStyle = ink;
      g.lineWidth = f.w * 0.5;
      g.stroke();
    }
  });
  // 테 앞쪽 윗단
  const [ax, ay] = rimPt(r, -1, 0);
  const [cx, cy] = rimPt(r, 0, 1);
  const [bx, by] = rimPt(r, 1, 0);
  k.stroke(g, [ax, ay, lerp(ax, cx, 0.5), lerp(ay, cy, 0.8), cx, cy, lerp(cx, bx, 0.5), lerp(cy, by, 0.2), bx, by], f.w * 1.2, f.w * 1.2, { color: f.tone(IRON_EDGE), seed: f.seed + 513, profile: 'even' });
  // 다 차면 테 밖으로 넘친다
  if (boil > 0.8) {
    const over = smooth((boil - 0.8) / 0.2);
    for (let i = 0; i < 3; i++) {
      const [sx, sy] = rimPt(r, -0.6 + i * 0.55, 0.9);
      const len = (0.03 + 0.04 * k.hash2(i, f.seed + 515)) * over;
      const drip = k.blob([sx - 0.02, sy - 0.012, sx + 0.02, sy - 0.012, sx + 0.014, sy + len, sx, sy + len + 0.016, sx - 0.014, sy + len], 0.5);
      k.group(g, [{ path: drip, fill: f.tone(BROTH[ph]!) }], f.w * 0.8, ink);
    }
  }
}

/** 김: 아가리에서 오르는 두 줄. 끓을수록 굵고 높다. burst = 한꺼번에 빠지는 김(기절) */
function steam(g: G, k: DrawKit, f: BodyFrame, burst: boolean): void {
  const r = rimOf(f);
  const boil = f.p.anim === 'crow' ? f.charge : 0;
  const color = f.tone(STEAM);
  const lines = burst ? 4 : 2;
  for (let i = 0; i < lines; i++) {
    const [x0, y0] = rimPt(r, -0.45 + (0.9 * i) / Math.max(1, lines - 1), -0.2);
    const height = burst ? 0.42 : 0.3 + 0.18 * boil;
    const lean = burst ? (i - (lines - 1) / 2) * 0.22 : -0.06;
    const pts: number[] = [];
    for (let j = 0; j <= 6; j++) {
      const u = j / 6;
      pts.push(x0 + lean * u + Math.sin(u * 5 - f.t * 3.2 + i * 2.1) * 0.035 * u, y0 - height * u);
    }
    g.save();
    g.globalAlpha = burst ? 0.62 : 0.42 + 0.2 * boil;
    k.stroke(g, pts, 0.03 + 0.03 * boil + (burst ? 0.03 : 0), 0.07 + (burst ? 0.05 : 0), { color, seed: f.seed + 520 + i, profile: 'swell', wobble: 0.15 });
    g.restore();
  }
  if (!burst) return;
  // 김 덩이: 피어올라 흩어진다
  for (let i = 0; i < 3; i++) {
    const u = (f.t * 0.9 + i / 3) % 1;
    const [x, y] = rimPt(r, (i - 1) * 0.8, -1);
    flat(g, k.blob(k.jitter(k.ring(x + (i - 1) * 0.2 * u, y - 0.08 - 0.3 * u, 0.06 + 0.07 * u, 0.045 + 0.05 * u, 8, i), 0.01, f.seed + 530 + i), 0.5), color, 0.6 * (1 - u));
  }
}

/** 전조: 국자를 든 팔이 국물에서 솟는다 */
function ladleArm(g: G, k: DrawKit, f: BodyFrame, ph: number): void {
  const r = rimOf(f);
  const rise = smooth((f.t - 0.03) / 0.3);
  if (rise <= 0) return;
  const ink = f.tone(P.ink);
  const [sx, sy] = rimPt(r, -0.25, 0);
  const ex = sx - 0.12 * rise;
  const ey = sy - 0.22 * rise;
  const hx = sx + 0.04 * rise;
  const hy = sy - 0.4 * rise;
  // 국자: 자루는 손에서 뒤로, 바가지는 머리 위에
  const shake = Math.sin(f.t * 30) * 0.006 * rise;
  const bx = hx - 0.2 * rise + shake;
  const by = hy - 0.12 * rise;
  k.cased(g, [hx + 0.06, hy + 0.04, bx, by], 0.022, f.tone(WOOD_LIT), f.w * 0.9, ink, false);
  const bowl = k.blob([bx - 0.085, by - 0.01, bx - 0.06, by + 0.06, bx, by + 0.08, bx + 0.06, by + 0.06, bx + 0.085, by - 0.01], 0.5);
  k.group(g, [{ path: bowl, fill: f.tone(IRON_LIT), shade: f.tone(IRON), shadeDx: 0.015, shadeDy: -0.02 }], f.w, ink);
  k.group(g, [{ path: k.ellipse(bx, by - 0.008, 0.085, 0.022, 0), fill: f.tone(BROTH[ph]!) }], f.w * 0.8, ink);
  // 팔: 국물에 젖은 검은 팔
  const arm = k.ribbon([sx, sy + 0.01, ex, ey, hx, hy], 0.075, 0.05, { profile: 'even', seed: f.seed + 540, wobble: 0.1 });
  k.group(g, [{ path: arm, fill: f.tone(IRON), shade: f.tone(IRON_LIT), shadeDx: -0.015, shadeDy: 0.01 }], f.w, ink);
  // 쥔 손
  k.group(g, [{ path: k.circle(hx, hy, 0.04), fill: f.tone(IRON) }], f.w, ink);
  // 팔에서 떨어지는 국물
  g.fillStyle = f.tone(BROTH[ph]!);
  for (let i = 0; i < 2; i++) {
    const u = (f.t * 1.6 + i * 0.5) % 1;
    g.beginPath();
    g.arc(lerp(ex, sx, 0.4) + i * 0.03, lerp(ey, sy, 0.4) + u * 0.12, 0.012, 0, TAU);
    g.fill();
  }
}

/** 단계 1: 옆구리의 붉은 금. 속불이 비친다 */
function redCrack(g: G, k: DrawKit, f: BodyFrame): void {
  if (!f.bird) return;
  const b = f.bird;
  const pts: number[] = [];
  const [x0, y0] = b.ell(150, 0.92);
  const [x1, y1] = b.ell(222, 0.42);
  for (let i = 0; i <= 5; i++) {
    const u = i / 5;
    const zig = (i % 2 ? 1 : -1) * 0.035 * (i > 0 && i < 5 ? 1 : 0);
    pts.push(lerp(x0, x1, u) + zig, lerp(y0, y1, u) + zig * 0.4);
  }
  k.clipped(g, hullPathOf(k, f), () => {
    k.stroke(g, pts, f.w * 3.2, f.w * 1.2, { color: f.tone(P.ink), smooth: false, seed: f.seed + 550, wobble: 0.1 });
    k.stroke(g, pts, f.w * 1.6, f.w * 0.5, { color: f.tone(P.vermilion), smooth: false, seed: f.seed + 550, wobble: 0.1 });
    // 곁금
    const [mx, my] = [pts[4]!, pts[5]!];
    k.stroke(g, [mx, my, mx + 0.07, my + 0.02, mx + 0.1, my + 0.07], f.w * 2.2, f.w * 0.6, { color: f.tone(P.ink), smooth: false, seed: f.seed + 551 });
    k.stroke(g, [mx, my, mx + 0.07, my + 0.02, mx + 0.1, my + 0.07], f.w * 1.0, f.w * 0.3, { color: f.tone(P.persimmon), smooth: false, seed: f.seed + 551 });
  });
}

/** 식은 무쇠의 재빛이 몸을 덮는 진하기(쓰러진 뒤). 밑불이 잦아든 뒤 1.6초에 걸쳐 차오른다 */
const COOL_MAX = 0.55;
function coolness(f: BodyFrame): number {
  if (f.p.anim === 'burrow') return COOL_MAX;
  return COOL_MAX * smooth((f.t - 0.4) / 1.6);
}

/** 식은 무쇠: 몸과 처진 날개 안을 재빛으로 옅게 덮는다(불씨 결 · 붉은 금 · 국물이 함께 어두워진다) */
function cooled(g: G, k: DrawKit, f: BodyFrame, a: number): void {
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha *= a;
  g.fillStyle = f.tone(P.ashDark);
  g.fill(hullPathOf(k, f));
  if (f.bird) g.fill(k.blob(wingOutline(f.bird.wing, f.p.wing), 0.5));
  g.restore();
}

/** 구르기: 솥이 옆으로 누워 아가리가 이쪽을 본다. 다리 셋과 솥전이 돌아간다 */
function rolling(g: G, k: DrawKit, f: BodyFrame, ph: number): void {
  const ink = f.tone(P.ink);
  const cx = f.bird ? f.bird.cx + 0.07 : 0;
  const cy = -0.62;
  const R = 0.66;
  const spin = f.t * 9;
  // 구르는 자취
  for (let i = 0; i < 3; i++) {
    const y = cy - 0.3 + i * 0.3;
    k.stroke(g, [cx - R - 0.08, y, cx - R - 0.3 - i * 0.04, y + 0.01], f.w * 1.4, f.w * 0.3, { color: f.tone(P.paperLit), smooth: false, seed: f.seed + 560 + i });
  }
  // 솥발 셋(돌아간다)
  const legs: Part[] = [];
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * TAU) / 3;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const x0 = cx + c * R * 0.92;
    const y0 = cy + s * R * 0.92;
    const x1 = cx + c * (R + 0.11);
    const y1 = cy + s * (R + 0.11);
    legs.push({ path: k.limb(x0, y0, 0.045, x1, y1, 0.035), fill: f.tone(IRON) });
  }
  k.group(g, legs, f.w, ink);
  // 솥전(바깥 테) → 솥 몸 → 아가리 테 → 빈 속
  const parts: Part[] = [
    { path: k.circle(cx, cy, R), fill: f.tone(IRON_LIT), shade: f.tone(IRON), shadeDx: 0.03, shadeDy: -0.04 },
    { path: k.circle(cx, cy, R * 0.82), fill: f.tone(IRON) },
    { path: k.circle(cx, cy, R * 0.6), fill: f.tone(IRON_LIT) },
  ];
  k.group(g, parts, f.w * 1.1, ink);
  const hole = k.circle(cx, cy, R * 0.48);
  k.group(g, [{ path: hole, fill: f.tone(baseKit.darken(IRON, 0.5)) }], f.w, ink);
  // 쏟아지는 국물(늘 아래쪽으로 고인다)
  k.clipped(g, hole, () => {
    g.fillStyle = f.tone(BROTH[ph]!);
    g.beginPath();
    g.ellipse(cx, cy + R * 0.38, R * 0.48, R * 0.2, 0, 0, TAU);
    g.fill();
  });
  // 속에서 빛나는 두 눈
  for (const dx of [-0.08, 0.08]) {
    g.fillStyle = f.tone(P.persimmon);
    g.beginPath();
    g.ellipse(cx + dx + 0.04, cy - 0.06, 0.04, 0.03, 0, 0, TAU);
    g.fill();
    g.fillStyle = f.tone(P.dawnHot);
    g.beginPath();
    g.ellipse(cx + dx + 0.045, cy - 0.065, 0.018, 0.013, 0, 0, TAU);
    g.fill();
  }
  // 솥전 위의 못(돌아간다)
  g.fillStyle = f.tone(IRON_EDGE);
  for (let i = 0; i < 6; i++) {
    const a = spin + (i * TAU) / 6 + 0.5;
    g.beginPath();
    g.arc(cx + Math.cos(a) * R * 0.91, cy + Math.sin(a) * R * 0.91, 0.016, 0, TAU);
    g.fill();
  }
  // 튀는 국물
  for (let i = 0; i < 4; i++) {
    const u = (f.t * 2 + i / 4) % 1;
    const x = cx - R * 0.6 - u * 0.25;
    const y = cy + R * 0.7 - Math.sin(u * Math.PI) * 0.2;
    k.group(g, [{ path: k.circle(x, y, 0.024 * (1 - u * 0.5)), fill: f.tone(BROTH[ph]!) }], f.w * 0.7, ink);
  }
}

const rig: BossOverlayRig = {
  under(g, look, pose, k, phase) {
    const down = bossLookMark(look) === 'down';
    if (pose.anim === 'attack' || (pose.anim === 'burrow' && !down)) return;
    const f = bodyFrame(look, pose);
    onGround(g, f, () => {
      if (!down) {
        fire(g, k, f);
        potLegs(g, k, f);
        return;
      }
      // 쓰러지는 동안(stun) 밑불이 0.7초에 잦아들고, 가라앉는 동안(burrow)은 꺼진 장작과 고인 국물만 남는다
      const sinking = pose.anim === 'burrow';
      const heat = sinking ? 0 : 1 - smooth(f.t / 0.7);
      fire(g, k, f, heat);
      smoke(g, k, f, sinking ? 1 : smooth((f.t - 0.4) / 0.6));
      spilt(g, k, f, phaseOf(phase, LAST_PHASE), sinking ? 1 : smooth((f.t - 0.45) / 1.4));
      if (!sinking) potLegs(g, k, f);
    });
  },
  over(g, look, pose, k, phase) {
    // 쓰러진 솥이 가라앉는 동안(down, burrow)은 솥전과 아가리도 함께 땅에 잠긴다(onBody 가 땅금에서 자른다)
    if (pose.anim === 'burrow' && bossLookMark(look) !== 'down') return;
    const f = bodyFrame(look, pose);
    const ph = phaseOf(phase, LAST_PHASE);
    if (pose.anim === 'attack') {
      onBody(g, f, () => rolling(g, k, f, ph));
      return;
    }
    onBody(g, f, () => {
      if (ph >= 1) redCrack(g, k, f);
      flange(g, k, f);
      mouth(g, k, f, ph);
      if (pose.anim === 'windup') ladleArm(g, k, f, ph);
      const down = bossLookMark(look) === 'down';
      if (down) cooled(g, k, f, coolness(f));
      steam(g, k, f, pose.anim === 'stun' && !down);
    });
  },
};

export default rig;

/** 동작마다의 몸 둘레 밖으로 더 쓰는 자리: 구르는 솥의 다리가 발밑으로 내려간다 */
export const reach: OverlayReach = [0, 0, 0, 0.15];
