/**
 * 무정란 덧그림 — 아무도 품지 않은 알(docs/plan/bosses.md 7장).
 *
 *  under  알을 받친 짚 똬리, 바닥으로 뻗은 금 그림자(단계마다 는다).
 *  over   알 낯의 금. 단계 0 실금 둘 · 단계 1 굵은 금이 허리를 한 바퀴 돈다 · 단계 2 금 사이로 빈 어둠(nightDeep)이 보인다.
 *         windup 금이 벌어지고 먼지가 샌다 · crow 게이지만큼 겹고리(소리)가 알 둘레에 선다 · stun 껍질 조각이 떨어진다.
 *  spawn  단계 2 에서만(쓰러질 때): 금이 2.5초 동안 번진 뒤 윗쪽이 뒤로 젖혀 열리고 빈 속이 보인다.
 *         단계 0 의 spawn 은 등장이므로 평소대로 그린다.
 *  burrow 쓰러진 뒤(표시 down)에는 열린 두 쪽이 그대로 남은 채 땅에 잠기고, 짚 똬리와 바닥 금은 함께 옅어진다.
 */
import { P } from '../../palette';
import type { BossOverlayRig, G } from '../api';
import { eggGeo } from '../chicken/odd';
import { kit as baseKit } from '../kit';
import type { DrawKit } from '../kit';
import type { BodyFrame, OverlayReach } from './saebyeokjabi';
import { TAU, bodyFrame, downed, flat, hullPathOf, lerp, onBody, onGround, outside, phaseOf, sinkFade, smooth } from './saebyeokjabi';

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
  // chicken/odd.ts drawEgg 와 같은 셈
  const { cx, cy, rot } = eggGeo(p, f.look.gait ?? 0.5);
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
  // 알이 땅에 앉아 있으니 고리는 알 가운데보다 조금 위에 세운다(아랫단이 땅 밑으로 깊이 파고들지 않게)
  const cy = e.cy - 0.06;
  for (let i = 0; i < 2; i++) {
    const on = smooth((c - i * 0.45) / 0.3);
    if (on <= 0.01) continue;
    const pulse = (f.t * 2.2 + i * 0.5) % 1;
    const rx = e.rx + 0.12 + i * 0.1 + 0.04 * pulse;
    const ry = 0.44 + 0.12 + i * 0.1 + 0.04 * pulse;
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
      g.ellipse(e.cx, cy, rx, ry, e.rot, a0, a1);
      g.stroke();
      g.strokeStyle = f.tone(P.dawn);
      g.lineWidth = 0.014;
      g.beginPath();
      g.ellipse(e.cx, cy, rx, ry, e.rot, a0, a1);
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
  // 아랫쪽은 빈 잔이 된다: 앞 단(허리 금)과 위에서 내려다본 뒤 단 사이가 빈 어둠이다
  const back: number[] = [];
  for (let i = GIRDLE.length / 2 - 1; i >= 0; i--) {
    const u = GIRDLE[i * 2]!;
    const lift = 0.17 * Math.sqrt(Math.max(0, 1 - (u / 0.37) ** 2));
    back.push(u, GIRDLE[i * 2 + 1]! * 0.4 - lift);
  }
  // 윗쪽이 있던 자리는 빈 어둠으로 덮는다(몸이 칠한 윗쪽 껍질을 지운다). 잔 속은 그보다 한 겹 더 어둡다
  k.clipped(g, shell, () => {
    g.fillStyle = f.tone(VOID);
    g.fill(top);
    g.fillStyle = f.tone(baseKit.mix(VOID, P.ink, 0.5));
    g.fill(k.blob(e.pts([...GIRDLE, ...back]), 0.35));
    // 뒤 단의 껍질 두께
    k.stroke(g, e.pts(back), f.w * 2.2, f.w * 2.2, { color: f.tone(P.paperShade), smooth: true, seed: f.seed + 739, profile: 'even' });
    // 아랫쪽 껍질의 깨진 앞 단(두께)
    k.stroke(g, e.pts(GIRDLE), f.w * 2.4, f.w * 2.4, { color: f.tone(P.paperShade), smooth: false, seed: f.seed + 740, profile: 'even' });
    strokeCrack(g, k, f, e.pts(GIRDLE.map((v, i) => (i % 2 ? v + 0.018 : v))), f.w * 1.2, f.seed + 741);
  });
  // 젖혀진 윗쪽: 뒤 끝을 축으로 돈다
  const [hx, hy] = e.at(GIRDLE[0]!, GIRDLE[1]!);
  const ang = -0.72 * s;
  g.save();
  g.translate(hx, hy);
  g.rotate(ang);
  g.translate(-hx, -hy - 0.05 * s);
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

/**
 * 짚 똬리: 알이 구멍에 들어앉은 두툼한 고리. 리그의 알 몸은 다리를 달고 서므로, 앞 테(over)가 다리와 알 밑동을 덮어
 * "서 있는 알"이 아니라 "똬리에 얹힌 알"로 읽힌다. 뒤 테와 구멍은 under, 앞 테와 구멍의 어둠은 over 에서 그린다.
 */
const COIL = { cy: -0.14, rx: 0.47, ry: 0.235 } as const;
const COIL_HOLE = { cy: -0.265, rx: 0.26, ry: 0.07 } as const;

function coilOuter(k: DrawKit, f: BodyFrame): Path2D {
  return k.blob(k.jitter(k.ring(0, COIL.cy, COIL.rx, COIL.ry, 18, 0), 0.008, f.seed + 750), 0.5);
}

/** 감긴 새끼 결: 고리를 따라 비스듬한 획 */
function coilTwist(g: G, k: DrawKit, f: BodyFrame, front: boolean): void {
  const line = f.tone(P.henBrown);
  const n = 22;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const s = Math.sin(a);
    if (front !== s > -0.15) continue;
    const x = Math.cos(a) * (COIL.rx * 0.78);
    const y = COIL.cy + s * (COIL.ry * 0.62) + (front ? 0.05 : -0.04);
    const h = front ? 0.09 : 0.05;
    k.stroke(g, [x - 0.03, y - h, x + 0.03, y + h], f.w * 0.9, f.w * 0.5, { color: line, smooth: false, seed: f.seed + 751 + i });
  }
}

/** 뒤 테와 구멍(알보다 먼저) */
function coilBack(g: G, k: DrawKit, f: BodyFrame): void {
  const ink = f.tone(P.ink);
  const outer = coilOuter(k, f);
  k.group(g, [{ path: outer, fill: f.tone(STRAW), shade: f.tone(STRAW_DARK), shadeDx: 0, shadeDy: 0.05 }], f.w * 1.1, ink);
  k.clipped(g, outer, () => coilTwist(g, k, f, false));
  const hole = k.ellipse(0, COIL_HOLE.cy, COIL_HOLE.rx, COIL_HOLE.ry, 0);
  k.group(g, [{ path: hole, fill: f.tone(baseKit.mix(STRAW_DARK, P.ink, 0.55)) }], f.w * 0.8, ink);
}

/** 몸 테두리를 땅 좌표로: onBody 와 같은 변환(늘임 → 기울기 → 들림 → 묻힘 → 흔들림)을 점마다 손으로 건다 */
function hullOnGround(k: DrawKit, f: BodyFrame): Path2D {
  const p = f.p;
  const c = Math.cos(p.rot);
  const s = Math.sin(p.rot);
  const dy = p.rootY + (p.sink > 0.002 ? p.sink * 1.12 : 0);
  const pts: number[] = [];
  for (let i = 0; i < f.hull.length; i += 2) {
    const x = f.hull[i]! * p.sx;
    const y = f.hull[i + 1]! * p.sy;
    pts.push(x * c - y * s + p.shake, x * s + y * c + dy);
  }
  return k.blob(pts, 0.5);
}

/** 앞 테(알 뒤에): 구멍 아래쪽 고리 몸과, 알 밑으로 보이는 구멍의 어둠. 리그가 그린 다리는 여기서 가려진다 */
function coilFront(g: G, k: DrawKit, f: BodyFrame): void {
  const ink = f.tone(P.ink);
  const outer = coilOuter(k, f);
  const hole = k.ellipse(0, COIL_HOLE.cy, COIL_HOLE.rx, COIL_HOLE.ry, 0);
  // 구멍 속 어둠: 알 껍질 밖만
  outside(g, hullOnGround(k, f), () => {
    k.clipped(g, hole, () => {
      g.fillStyle = f.tone(baseKit.mix(STRAW_DARK, P.ink, 0.55));
      g.fillRect(-1, COIL_HOLE.cy - 0.2, 2, 0.4);
    });
    g.strokeStyle = ink;
    g.lineWidth = f.w * 0.8;
    g.stroke(hole);
  });
  // 고리 몸 가운데 줄보다 앞쪽(아래) 반: 구멍은 뚫어 둔다
  const front = new Path2D();
  front.rect(-1, COIL_HOLE.cy, 2, 1);
  g.save();
  g.clip(front);
  outside(g, hole, () => {
    k.group(g, [{ path: outer, fill: f.tone(STRAW), shade: f.tone(STRAW_DARK), shadeDx: 0, shadeDy: 0.05 }], f.w * 1.1, ink);
    k.clipped(g, outer, () => coilTwist(g, k, f, true));
  });
  g.restore();
  // 구멍의 앞 가장자리 먹선(앞 테의 윗단)
  k.clipped(g, front, () => {
    g.strokeStyle = ink;
    g.lineWidth = f.w * 0.9;
    g.stroke(hole);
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
    const f = bodyFrame(look, pose);
    const sunk = pose.anim === 'burrow' && downed(f);
    if (pose.anim === 'burrow' && !sunk) return;
    const ph = phaseOf(phase, LAST_PHASE);
    const a = sinkFade(f);
    if (a <= 0.01) return;
    onGround(g, f, () => {
      if (a < 1) g.globalAlpha *= a;
      groundCracks(g, k, f, GROUND_CRACKS[ph]!);
      coilBack(g, k, f);
    });
  },
  over(g, look, pose, k, phase) {
    const f = bodyFrame(look, pose);
    const ph = phaseOf(phase, LAST_PHASE);
    const e = eggOf(f);
    if (pose.anim === 'burrow') {
      if (!downed(f)) return;
      // 쓰러진 뒤: 열린 두 쪽이 그대로 남은 채(몸과 함께 땅금에서 잘리며) 잠기고, 똬리는 함께 옅어진다
      onBody(g, f, () => split(g, k, f, e, 1));
      const a = sinkFade(f);
      if (a > 0.01) {
        onGround(g, f, () => {
          if (a < 1) g.globalAlpha *= a;
          coilFront(g, k, f);
        });
      }
      return;
    }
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
    });
    onGround(g, f, () => coilFront(g, k, f));
    if (dying) return;
    onBody(g, f, () => {
      // 떨어지는 껍질 조각과 울림 고리는 똬리 앞에 온다
      if (pose.anim === 'stun') chips(g, k, f, e);
      if (pose.anim === 'crow' && f.charge > 0) rings(g, k, f, e);
    });
  },
};

export default rig;

/** 동작마다의 몸 둘레 밖으로 더 쓰는 자리: 바닥으로 뻗은 금 그림자와 짚 똬리 */
export const reach: OverlayReach = [0.55, 0.5, 0, 0.1];
