/**
 * 무정란 덧그림 — 아무도 품지 않은 알(docs/plan/bosses.md 7장).
 *
 *  under  알을 받친 짚 똬리, 바닥으로 뻗은 금 그림자(단계마다 는다).
 *  over   알 낯의 금. 단계 0 실금 둘 · 단계 1 굵은 금이 허리를 한 바퀴 돈다 · 단계 2 금 사이로 빈 어둠(nightDeep)이 보인다.
 *         windup 금이 벌어지고 먼지가 샌다 · crow 게이지만큼 겹고리(소리)가 알 둘레에 선다 · stun 껍질 조각이 떨어진다.
 *  spawn  단계 2 에서만(쓰러질 때): 금이 2.5초 동안 번진 뒤 윗쪽이 뒤로 젖혀 열리고 빈 속이 보인다.
 *         단계 0 의 spawn 은 등장이므로 평소대로 그린다.
 */
import { P } from '../../palette';
import type { BossOverlayRig, G } from '../api';
import { kit as baseKit } from '../kit';
import type { DrawKit } from '../kit';
import type { BodyFrame, OverlayReach } from './saebyeokjabi';
import { TAU, bodyFrame, flat, hullPathOf, lerp, onBody, onGround, phaseOf, smooth } from './saebyeokjabi';

const LAST_PHASE = 2;
/** 쓰러질 때 금이 다 번지는 데 걸리는 시간(초). 이 뒤에 껍질이 열린다 */
export const SPLIT_AT = 2.5;

const VOID = P.nightDeep;
const STRAW = P.paperAged;
const STRAW_DARK = P.paperShade;
const DUST = P.paperShade;

/** 알 몸 좌표: 가운데 원점, u = 가로(오른쪽 +), v = 세로(아래 +). 리그의 drawEgg 와 같은 셈 */
interface EggFrame {
  cx: number;
  cy: number;
  rot: number;
  /** 반폭 */
  rx: number;
  at(u: number, v: number): [number, number];
  pts(local: readonly number[]): number[];
}

function eggOf(f: BodyFrame): EggFrame {
  const p = f.p;
  const cx = p.bodyX + p.headX * 0.35;
  const cy = -0.6 + p.bodyY + p.crouch * 0.085 + p.headY * 0.3;
  const rot = p.pitch * 0.9 + p.headRot * 0.28;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const at = (u: number, v: number): [number, number] => [cx + u * c - v * s, cy + u * s + v * c];
  return {
    cx,
    cy,
    rot,
    rx: 0.31 * (1 + p.puff * 0.1),
    at,
    pts(local) {
      const out: number[] = [];
      for (let i = 0; i < local.length; i += 2) out.push(...at(local[i]!, local[i + 1]!));
      return out;
    },
  };
}

/** 허리를 도는 금(알 좌표). 뒤에서 앞으로 */
const GIRDLE = [-0.36, 0.02, -0.25, -0.03, -0.16, 0.05, -0.06, -0.02, 0.04, 0.06, 0.13, -0.01, 0.22, 0.05, 0.36, 0.0];
/** 실금 둘(알 좌표) */
const HAIR_A = [0.02, -0.43, 0.06, -0.33, 0.0, -0.25, 0.07, -0.15, 0.04, -0.06];
const HAIR_B = [-0.2, -0.3, -0.15, -0.22, -0.19, -0.14, -0.12, -0.05];

function strokeCrack(g: G, k: DrawKit, f: BodyFrame, pts: number[], w: number, seed: number): void {
  k.stroke(g, pts, w, w * 0.4, { color: f.tone(P.ink), smooth: false, seed, wobble: 0.15 });
}

/** 앞쪽 u 까지만 자른 금(번지는 중) */
function partial(local: readonly number[], u: number): number[] {
  const n = local.length / 2;
  const upto = Math.max(1, Math.min(n - 1, u * (n - 1)));
  const out: number[] = [];
  const whole = Math.floor(upto);
  for (let i = 0; i <= whole; i++) out.push(local[i * 2]!, local[i * 2 + 1]!);
  const frac = upto - whole;
  if (frac > 0 && whole + 1 < n) {
    out.push(lerp(local[whole * 2]!, local[whole * 2 + 2]!, frac), lerp(local[whole * 2 + 1]!, local[whole * 2 + 3]!, frac));
  }
  return out;
}

/** 금 한 토막(from..to 점)을 따라 벌어진 틈. 가운데가 넓고 양 끝이 뾰족하다. 속은 빈 어둠 */
function slit(g: G, k: DrawKit, f: BodyFrame, e: EggFrame, line: readonly number[], from: number, to: number, width: number): void {
  const n = to - from;
  const top: number[] = [];
  const bot: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = line[(from + i) * 2]!;
    const v = line[(from + i) * 2 + 1]!;
    const w = width * Math.sin((i / n) * Math.PI) * (0.8 + 0.4 * k.hash2(i, f.seed + 700));
    top.push(u, v - w * 0.6);
    bot.unshift(u, v + w * 0.4);
  }
  const path = k.poly(e.pts([...top, ...bot]));
  k.group(g, [{ path, fill: f.tone(VOID) }], f.w * 0.9, f.tone(P.ink));
  // 깨진 단의 껍질 두께(위쪽 가장자리)
  k.stroke(g, e.pts(top), f.w * 0.9, f.w * 0.9, { color: f.tone(P.paperLit), smooth: false, profile: 'even', seed: f.seed + 705 });
}

/** 알 낯의 금. open = 벌어진 정도(전조), spread = 번진 정도(쓰러질 때) */
function cracks(g: G, k: DrawKit, f: BodyFrame, e: EggFrame, ph: number, open: number, spread: number): void {
  const w = f.w;
  const shell = hullPathOf(k, f);
  k.clipped(g, shell, () => {
    if (ph >= 2) {
      // 금 사이로 보이는 빈 어둠: 금을 따라 길게 벌어진 틈
      const gw = 0.016 + 0.02 * open + 0.03 * spread;
      slit(g, k, f, e, GIRDLE, 1, 6, gw);
      slit(g, k, f, e, HAIR_A, 0, 3, gw * 0.7);
    }
    // 실금 둘
    strokeCrack(g, k, f, e.pts(HAIR_A), w * (1.1 + open * 0.8), f.seed + 710);
    strokeCrack(g, k, f, e.pts(HAIR_B), w * (0.9 + open * 0.6), f.seed + 711);
    if (ph >= 1 || spread > 0) {
      const girdle = spread > 0 && ph < 1 ? partial(GIRDLE, spread) : GIRDLE;
      const pts = e.pts(girdle);
      strokeCrack(g, k, f, pts, w * (2.2 + open * 1.6), f.seed + 712);
      // 곁가지
      for (let i = 2; i < girdle.length / 2 - 1; i += 2) {
        const [bx, by] = [girdle[i * 2]!, girdle[i * 2 + 1]!];
        const dir = i % 4 === 0 ? -1 : 1;
        strokeCrack(g, k, f, e.pts([bx, by, bx + 0.03, by + dir * 0.07, bx + 0.01, by + dir * 0.12]), w * 1.1, f.seed + 713 + i);
      }
    }
    if (spread > 0) {
      // 쓰러질 때 번지는 금: 꼭대기와 바닥으로 뻗는다
      for (let i = 0; i < 5; i++) {
        const u0 = -0.25 + i * 0.12;
        const len = spread * (0.18 + 0.1 * k.hash2(i, f.seed + 720));
        const dir = i % 2 ? -1 : 1;
        strokeCrack(g, k, f, e.pts([u0, 0.03, u0 + 0.04, 0.03 + dir * len * 0.5, u0 - 0.01, 0.03 + dir * len]), w * 1.2, f.seed + 721 + i);
      }
    }
  });
}

/** 전조: 금에서 먼지가 샌다 */
function dust(g: G, k: DrawKit, f: BodyFrame, e: EggFrame, amount: number): void {
  for (let i = 0; i < 7; i++) {
    const life = (f.t * 1.4 + i / 7) % 1;
    const src = (i % 4) * 2;
    const [sx, sy] = e.at(GIRDLE[src * 2 % GIRDLE.length]!, GIRDLE[(src * 2 + 1) % GIRDLE.length]!);
    const dir = k.hash2(i, f.seed + 730) * TAU;
    const x = sx + Math.cos(dir) * 0.14 * life;
    const y = sy - 0.1 * life + Math.sin(dir) * 0.05 * life;
    flat(g, k.circle(x, y, (0.02 + 0.03 * life) * amount), f.tone(DUST), 0.7 * (1 - life) * amount);
  }
}

/** 울림: 알 둘레의 겹고리. 게이지만큼 는다 */
function rings(g: G, k: DrawKit, f: BodyFrame, e: EggFrame): void {
  const c = f.charge;
  for (let i = 0; i < 2; i++) {
    const on = smooth((c - i * 0.45) / 0.3);
    if (on <= 0.01) continue;
    const pulse = (f.t * 2.2 + i * 0.5) % 1;
    const rx = e.rx + 0.12 + i * 0.1 + 0.04 * pulse;
    const ry = 0.48 + 0.12 + i * 0.1 + 0.04 * pulse;
    g.save();
    g.globalAlpha = on * (0.9 - 0.5 * pulse);
    g.lineCap = 'round';
    // 고리를 몇 토막으로 끊어 소리처럼
    for (let s = 0; s < 6; s++) {
      const a0 = (s / 6) * TAU + i * 0.3 + f.t * 0.6;
      const a1 = a0 + TAU / 6 - 0.28;
      g.strokeStyle = f.tone(P.cinnabar);
      g.lineWidth = f.w * 2.6 + 0.014;
      g.beginPath();
      g.ellipse(e.cx, e.cy, rx, ry, e.rot, a0, a1);
      g.stroke();
      g.strokeStyle = f.tone(P.dawn);
      g.lineWidth = 0.014;
      g.beginPath();
      g.ellipse(e.cx, e.cy, rx, ry, e.rot, a0, a1);
      g.stroke();
    }
    g.restore();
  }
}

/** 기절: 껍질 조각이 떨어진다 */
function chips(g: G, k: DrawKit, f: BodyFrame, e: EggFrame): void {
  for (let i = 0; i < 2; i++) {
    const u = (f.t * 0.8 + i * 0.5) % 1;
    const [sx, sy] = e.at(-0.2 + i * 0.4, 0.04);
    const x = sx + (i ? 1 : -1) * 0.08 * u;
    const y = sy + 0.5 * u * u;
    const piece = k.poly([x - 0.03, y - 0.02, x + 0.03, y - 0.025, x + 0.02, y + 0.02, x - 0.025, y + 0.015]);
    k.group(g, [{ path: piece, fill: f.tone(P.bone) }], f.w * 0.8, f.tone(P.ink));
  }
}

/** 쓰러짐: 윗쪽 껍질이 뒤를 축으로 젖혀 열린다. 열린 자리는 빈 어둠이다 */
function split(g: G, k: DrawKit, f: BodyFrame, e: EggFrame, s: number): void {
  const shell = hullPathOf(k, f);
  const ink = f.tone(P.ink);
  // 윗쪽 자리: 허리 금에서 꼭대기 너머까지
  const top = k.poly(e.pts([...GIRDLE, 0.6, 0.02, 0.6, -0.8, -0.6, -0.8, -0.6, 0.02]));
  // 원래 윗쪽 자리를 빈 속으로 칠한다
  k.clipped(g, shell, () => {
    g.fillStyle = f.tone(VOID);
    g.fill(top);
    // 아랫쪽 껍질의 깨진 단(두께)
    k.stroke(g, e.pts(GIRDLE), f.w * 2.4, f.w * 2.4, { color: f.tone(P.paperShade), smooth: false, seed: f.seed + 740, profile: 'even' });
    strokeCrack(g, k, f, e.pts(GIRDLE.map((v, i) => (i % 2 ? v + 0.018 : v))), f.w * 1.2, f.seed + 741);
  });
  // 젖혀진 윗쪽: 뒤 끝을 축으로 돈다
  const [hx, hy] = e.at(GIRDLE[0]!, GIRDLE[1]!);
  const ang = -0.35 * s;
  g.save();
  g.translate(hx, hy);
  g.rotate(ang);
  g.translate(-hx, -hy - 0.02 * s);
  g.save();
  g.clip(top);
  k.group(g, [{ path: shell, fill: f.tone(P.bone), shade: f.tone(P.paperShade), shadeDx: 0.06, shadeDy: -0.085 }], f.w, ink);
  k.speckles(g, shell, [e.cx - 0.36, e.cy - 0.46, e.cx + 0.36, e.cy + 0.1], { color: f.tone(P.ash), seed: f.seed + 745, gap: 0.07, width: 0.022 });
  strokeCrack(g, k, f, e.pts(HAIR_A), f.w * 1.1, f.seed + 710);
  g.restore();
  // 껍질 속살(안쪽 면)이 깨진 단을 따라 보인다
  k.stroke(g, e.pts(GIRDLE), f.w * 2.4, f.w * 2.4, { color: f.tone(P.paperShade), smooth: false, seed: f.seed + 742, profile: 'even' });
  strokeCrack(g, k, f, e.pts(GIRDLE), f.w * 1.3, f.seed + 743);
  g.restore();
}

// ── 바닥 ────────────────────────────────────────────────────────

function coil(g: G, k: DrawKit, f: BodyFrame): void {
  const ink = f.tone(P.ink);
  const outer = k.blob(k.jitter(k.ring(0, -0.03, 0.46, 0.11, 16, 0), 0.01, f.seed + 750), 0.5);
  const hole = k.ellipse(0, -0.045, 0.26, 0.055, 0);
  k.group(g, [{ path: outer, fill: f.tone(STRAW), shade: f.tone(STRAW_DARK), shadeDx: 0, shadeDy: -0.03 }], f.w, ink);
  k.group(g, [{ path: hole, fill: f.tone(baseKit.mix(STRAW_DARK, P.ink, 0.35)) }], f.w * 0.8, ink);
  // 감긴 결
  k.clipped(g, outer, () => {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      const x = Math.cos(a) * 0.37;
      const y = -0.03 + Math.sin(a) * 0.085;
      k.stroke(g, [x - 0.02, y - 0.03, x + 0.02, y + 0.03], f.w * 0.8, f.w * 0.5, { color: f.tone(P.henBrown), smooth: false, seed: f.seed + 751 + i });
    }
  });
}

/** 바닥으로 뻗은 금 그림자. 단계마다 는다 */
function groundCracks(g: G, k: DrawKit, f: BodyFrame, n: number): void {
  const color = f.tone(VOID);
  for (let i = 0; i < n; i++) {
    const h = k.hash2(i, f.seed + 760);
    const side = i % 2 ? 1 : -1;
    const a = (side > 0 ? 0 : Math.PI) + (h - 0.5) * 0.9 + (i >> 1) * 0.25 * side;
    const len = 0.35 + 0.3 * k.hash2(i, f.seed + 761);
    const pts: number[] = [];
    let x = Math.cos(a) * 0.4;
    let y = -0.03 + Math.sin(a) * 0.1;
    pts.push(x, y);
    for (let j = 1; j <= 4; j++) {
      x += Math.cos(a) * (len / 4);
      y += Math.sin(a) * (len / 4) * 0.3 + (j % 2 ? 0.015 : -0.015);
      pts.push(x, y);
    }
    // 갈라진 땅: 빛 받은 윗단 아래로 검은 골
    k.stroke(g, pts.map((v, j) => (j % 2 ? v - 0.012 : v)), 0.026, 0.006, { color: f.tone(P.ashDark), smooth: false, seed: f.seed + 762 + i, wobble: 0.2 });
    k.stroke(g, pts, 0.03, 0.006, { color, smooth: false, seed: f.seed + 762 + i, wobble: 0.2 });
  }
}

const GROUND_CRACKS = [2, 4, 7] as const;

const rig: BossOverlayRig = {
  under(g, look, pose, k, phase) {
    if (pose.anim === 'burrow') return;
    const f = bodyFrame(look, pose);
    const ph = phaseOf(phase, LAST_PHASE);
    onGround(g, f, () => {
      groundCracks(g, k, f, GROUND_CRACKS[ph]!);
      coil(g, k, f);
    });
  },
  over(g, look, pose, k, phase) {
    if (pose.anim === 'burrow') return;
    const f = bodyFrame(look, pose);
    const ph = phaseOf(phase, LAST_PHASE);
    const e = eggOf(f);
    const dying = pose.anim === 'spawn' && ph >= 2;
    onBody(g, f, () => {
      if (dying) {
        const spread = smooth(f.t / SPLIT_AT);
        const s = smooth((f.t - SPLIT_AT) / 0.45);
        if (s > 0) split(g, k, f, e, s);
        else cracks(g, k, f, e, ph, 0.5 * spread, spread);
        return;
      }
      const open = pose.anim === 'windup' ? smooth(f.t / 0.2) : 0;
      cracks(g, k, f, e, ph, open, 0);
      if (open > 0) dust(g, k, f, e, open);
      if (pose.anim === 'stun') chips(g, k, f, e);
      if (pose.anim === 'crow' && f.charge > 0) rings(g, k, f, e);
    });
  },
};

export default rig;

/** 동작마다의 몸 둘레 밖으로 더 쓰는 자리: 바닥으로 뻗은 금 그림자와 짚 똬리 */
export const reach: OverlayReach = [0.55, 0.5, 0, 0.1];
