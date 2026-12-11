/**
 * 오골 덧그림 — 사경, 말수가 적은 칼(docs/plan/bosses.md 9장).
 *
 *  under  벤 뒤(attack): 지나온 쪽으로 그어진 먹 한 획.
 *  over   단계 0–1 눈가리개: 흰 천이 눈을 덮고, 뒤통수 매듭에서 두 가닥이 나부낀다(검은 몸에서 가장 먼저 보인다).
 *         자세(windup) 때 두 가닥이 멎는다. 기절(stun) 때 칼깃 하나를 땅에 꽂고 기댄다.
 *         자세를 풀 때(hurt) 그 칼깃을 고쳐 쥔다: 아래로 꽂혀 있던 칼이 어깨 위로 돌아 올라간다.
 *  단계 1 눈가리개가 조금 흘러내렸고 한 가닥 끝이 해졌다(곧 푼다).
 *  단계 2 눈가리개가 없다. 붉은 눈이 보이고, 움직일 때 눈빛이 뒤로 끌린다.
 * under 에 자세의 먹 원은 그리지 않는다(장판으로 깐다. 모든 화면에 같이 보여야 한다).
 */
import { P } from '../../palette';
import type { BossOverlayRig, G } from '../api';
import { kit as baseKit } from '../kit';
import type { DrawKit, Part } from '../kit';
import { toGround } from './huindak';
import type { BodyFrame, OverlayReach } from './saebyeokjabi';
import { TAU, bodyFrame, headPt, headPts, lerp, onBody, onGround, phaseOf, smooth } from './saebyeokjabi';

const LAST_PHASE = 2;

const CLOTH = P.paperLit;
const CLOTH_SHADE = P.paperShade;
/** 칼깃: 리그의 칼날개(ash)와 같은 쇠 */
const STEEL = P.ash;
const STEEL_LIT = baseKit.mix(P.ash, P.white, 0.45);
const STEEL_DARK = baseKit.mix(P.ash, P.ashDark, 0.6);

/** 눈가리개 띠(머리 좌표, r = 1). 눈(0.3, -0.2)을 덮고 머리 둘레보다 조금 두껍게 감긴다 */
const BAND = [-1.1, -0.62, -0.2, -0.72, 0.6, -0.66, 1.1, -0.5, 1.12, 0.08, 0.55, 0.18, -0.25, 0.12, -1.08, 0.05];

/** 눈가리개와 두 가닥 */
function blindfold(g: G, k: DrawKit, f: BodyFrame, ph: number): void {
  const h = f.a.head;
  const anim = f.p.anim;
  const t = f.t;
  const ink = f.tone(P.ink);
  // 단계 1: 띠가 앞으로 흘러내렸다
  const slip = ph >= 1 ? 0.14 : 0;
  const local = BAND.map((v, i) => (i % 2 ? v + slip * (BAND[i - 1]! > 0 ? 1 : 0.3) : v));
  const band = k.blob(headPts(h, local), 0.35);
  // 가닥: 뒤통수 매듭에서 뒤로. 자세 때 멎고, 벨 때 곧게 끌리고, 기절 때 늘어진다
  const [kx, ky] = headPt(h, -1.02, -0.22 + slip * 0.5);
  const still = anim === 'windup';
  const dash = anim === 'attack';
  const limp = anim === 'stun';
  const tails: Part[] = [];
  for (let s = 0; s < 2; s++) {
    const torn = ph >= 1 && s === 1;
    const L = (dash ? 0.62 : 0.46) * (s === 0 ? 1 : 0.82) * (torn ? 0.7 : 1);
    const steps = 9;
    let x = kx;
    let y = ky + 0.01 * s;
    const line = [x, y];
    const a0 = limp ? 2.0 : dash ? Math.PI + 0.05 * s : Math.PI - 0.35 + 0.35 * s;
    const a1 = limp ? 1.65 : dash ? Math.PI - 0.02 : Math.PI + 0.12 + 0.28 * s;
    for (let j = 1; j <= steps; j++) {
      const u = j / steps;
      const amp = still ? 0.03 : limp ? 0.05 : dash ? 0.1 : 0.3 * u;
      const ang = lerp(a0, a1, u) + Math.sin(u * 4.6 - t * (dash ? 18 : 7) + s * 2.2) * amp;
      x += Math.cos(ang) * (L / steps);
      y += Math.sin(ang) * (L / steps);
      line.push(x, y);
    }
    tails.push({
      path: k.ribbon(line, 0.05, torn ? 0.03 : 0.022, { profile: 'even', seed: f.seed + 20 + s, wobble: torn ? 0.6 : 0.15 }),
      fill: f.tone(s ? CLOTH_SHADE : CLOTH),
    });
    // 해진 끝: 올이 풀린 실 몇 가닥
    if (torn) {
      const ex = line[line.length - 2]!;
      const ey = line[line.length - 1]!;
      for (let j = 0; j < 3; j++) {
        k.stroke(g, [ex, ey, ex - 0.05 - 0.02 * j, ey + 0.01 + 0.015 * (j - 1)], f.w * 0.6, f.w * 0.2, { color: f.tone(CLOTH), smooth: false, seed: f.seed + 30 + j });
      }
    }
  }
  const knot = k.blob([kx - 0.035, ky - 0.03, kx + 0.03, ky - 0.035, kx + 0.035, ky + 0.03, kx - 0.03, ky + 0.035], 0.6);
  k.group(g, [...tails, { path: band, fill: f.tone(CLOTH), shade: f.tone(CLOTH_SHADE), shadeDx: 0, shadeDy: -0.025 }, { path: knot, fill: f.tone(CLOTH) }], f.w, ink);
  // 천의 주름 두 줄
  k.stroke(g, headPts(h, [-0.7, -0.38 + slip * 0.5, 0.2, -0.42 + slip, 0.9, -0.3 + slip]), f.w * 0.7, f.w * 0.25, { color: f.tone(CLOTH_SHADE), seed: f.seed + 25 });
  k.stroke(g, headPts(h, [-0.6, -0.05 + slip * 0.5, 0.3, -0.08 + slip, 0.95, -0.1 + slip]), f.w * 0.6, f.w * 0.2, { color: f.tone(CLOTH_SHADE), seed: f.seed + 26 });
}

/** 단계 2: 붉은 눈. 움직이는 동안 눈빛이 뒤로 끌린다 */
function redEye(g: G, k: DrawKit, f: BodyFrame): void {
  const h = f.a.head;
  const anim = f.p.anim;
  const [cx, cy] = headPt(h, 0.3, -0.2);
  const R = h.r;
  const hot = f.tone(P.vermilion);
  const moving = anim === 'walk' || anim === 'attack' || anim === 'windup';
  if (moving) {
    const len = anim === 'attack' ? 0.5 : anim === 'windup' ? 0.16 : 0.24;
    const path = k.ribbon([cx, cy, cx - len * 0.5, cy - 0.006, cx - len, cy + 0.01], R * 0.42, R * 0.02, { profile: 'press', seed: f.seed + 40, wobble: 0.1 });
    g.save();
    g.globalAlpha = 0.75;
    g.fillStyle = hot;
    g.fill(path);
    g.restore();
  }
  const narrow = anim === 'windup' || anim === 'attack';
  g.fillStyle = baseKit.alpha(hot, 0.35);
  g.beginPath();
  g.arc(cx, cy, 0.7 * R, 0, TAU);
  g.fill();
  g.fillStyle = f.tone(P.ink);
  g.beginPath();
  g.ellipse(cx, cy, 0.44 * R, (narrow ? 0.28 : 0.42) * R, h.rot, 0, TAU);
  g.fill();
  g.fillStyle = hot;
  g.beginPath();
  g.ellipse(cx, cy, 0.35 * R, (narrow ? 0.19 : 0.33) * R, h.rot, 0, TAU);
  g.fill();
  // 세로로 선 눈동자
  g.fillStyle = f.tone(P.dawnHot);
  g.beginPath();
  g.ellipse(cx + 0.04 * R, cy, 0.07 * R, (narrow ? 0.14 : 0.25) * R, h.rot, 0, TAU);
  g.fill();
}

/** 칼깃 하나: 깃대가 선 쇠 깃. (x0, y0) = 자루 끝, (x1, y1) = 칼끝. 자루에 주사 끈을 감았다 */
function bladeQuill(g: G, k: DrawKit, f: BodyFrame, x0: number, y0: number, x1: number, y1: number): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L;
  const uy = dy / L;
  const nx = -uy;
  const ny = ux;
  const at = (u: number, side: number): [number, number] => [x0 + dx * u + nx * side, y0 + dy * u + ny * side];
  const ink = f.tone(P.ink);
  const W = 0.045;
  // 날: 자루 쪽은 깃처럼 넓고 끝으로 갈수록 곧게 좁아진다
  const blade = k.poly([...at(0.2, W * 0.55), ...at(0.45, W), ...at(0.86, W * 0.7), x1, y1, ...at(0.86, -W * 0.45), ...at(0.45, -W * 0.7), ...at(0.2, -W * 0.5)]);
  const grip = k.poly([...at(0, 0.02), ...at(0.2, 0.024), ...at(0.2, -0.024), ...at(0, -0.02)]);
  const guard = k.ellipse(...at(0.2, 0), 0.016, 0.05, Math.atan2(dy, dx));
  k.group(
    g,
    [
      { path: blade, fill: f.tone(STEEL), shade: f.tone(STEEL_DARK), shadeDx: -nx * 0.02, shadeDy: -ny * 0.02 },
      { path: grip, fill: f.tone(P.cinnabar) },
      { path: guard, fill: f.tone(P.henBlack) },
    ],
    f.w * 0.9,
    ink,
  );
  // 깃대 같은 등줄과 날빛
  k.stroke(g, [...at(0.22, 0.004), ...at(0.95, 0.002)], f.w * 0.7, f.w * 0.2, { color: ink, smooth: false, seed: f.seed + 50 });
  k.stroke(g, [...at(0.3, W * 0.55), ...at(0.8, W * 0.45)], f.w * 0.9, f.w * 0.3, { color: f.tone(STEEL_LIT), smooth: false, seed: f.seed + 51 });
  // 자루에 감은 끈
  for (let i = 0; i < 3; i++) {
    const u = 0.04 + i * 0.055;
    k.stroke(g, [...at(u, 0.024), ...at(u + 0.03, -0.024)], f.w * 0.6, f.w * 0.6, { color: ink, smooth: false, seed: f.seed + 52 + i });
  }
}

/** 기절: 칼깃을 앞쪽 땅에 꽂고 가슴으로 기댄다. 칼은 땅에 박혀 몸이 흔들려도 그 자리다 */
function plantedBlade(g: G, k: DrawKit, f: BodyFrame): void {
  const c = f.a.chest;
  const [hx, hy] = toGround(f, c.x + 0.02, c.y + 0.02);
  const tipX = 0.36;
  const tipY = 0.02;
  onGround(g, f, () => {
    const ink = f.tone(P.ink);
    // 꽂힌 자리의 갈라진 흙
    for (let i = 0; i < 4; i++) {
      const a = Math.PI + 0.5 + i * 0.7;
      k.stroke(g, [tipX, tipY - 0.01, tipX + Math.cos(a) * 0.09, tipY + Math.sin(a) * 0.025], f.w * 0.9, f.w * 0.2, { color: ink, smooth: false, seed: f.seed + 60 + i });
    }
    bladeQuill(g, k, f, hx, hy, tipX, tipY);
    // 칼자루를 감싼 날개 끝(검은 깃 셋)
    const parts: Part[] = [];
    for (let i = 0; i < 3; i++) {
      parts.push({ path: k.feather(hx - 0.05, hy - 0.03 + i * 0.02, 0.12, 0.045, 0.6 + i * 0.35, 0.2), fill: f.tone(i % 2 ? P.henBlack : P.black) });
    }
    k.group(g, parts, f.w * 0.8, f.tone(P.ash));
  });
}

/** 자세를 풀 때: 칼깃을 고쳐 쥔다. 0.35초 동안 아래로 꽂혀 있던 칼이 어깨 위로 돌아 올라간다 */
function regrip(g: G, k: DrawKit, f: BodyFrame): void {
  const wa = f.a.wing;
  const u = smooth(f.t / 0.35);
  const ang = lerp(1.25, -2.15, u);
  const L = 0.62;
  const x0 = wa.x + 0.08;
  const y0 = wa.y + 0.02;
  // 돌아가는 동안 날이 지나간 자리에 옅은 호
  if (u > 0.02 && u < 0.98) {
    const arc: number[] = [];
    for (let i = 0; i <= 10; i++) {
      const a = lerp(1.25, ang, i / 10);
      arc.push(x0 + Math.cos(a) * L * 0.92, y0 + Math.sin(a) * L * 0.92);
    }
    k.dry(g, arc, f.w * 2.2, { color: f.tone(baseKit.mix(P.ash, P.white, 0.3)), seed: f.seed + 70, wobble: 0.15 });
  }
  bladeQuill(g, k, f, x0, y0, x0 + Math.cos(ang) * L, y0 + Math.sin(ang) * L);
}

/** 벤 뒤: 지나온 쪽으로 그어진 먹 한 획. 눌러 시작해 길게 끌다가 마른 붓으로 빠진다. 밤 바탕에서도 보이게 재빛 테를 두른다 */
function inkSlash(g: G, k: DrawKit, f: BodyFrame): void {
  const t = f.t;
  const grow = smooth(t / 0.07);
  const dry = smooth((t - 0.25) / 0.6);
  const len = 1.75 * grow;
  if (len < 0.05) return;
  const x0 = -0.08;
  const y0 = -0.44;
  const line = [x0, y0, x0 - len * 0.3, y0 - 0.05, x0 - len * 0.65, y0 - 0.075, x0 - len, y0 - 0.06];
  const w0 = 0.2 * (1 - 0.5 * dry);
  const path = k.ribbon(line, w0, 0.01, { profile: 'press', seed: f.seed + 80, wobble: 0.55 });
  k.group(g, [{ path, fill: f.tone(P.ink) }], f.w * 0.8, f.tone(P.ashDark));
  // 붓털 결: 먹이 덜 묻은 자리
  k.clipped(g, path, () => {
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * w0 * 0.28;
      const from = 0.2 + 0.15 * i;
      k.dry(g, [x0 - len * from, y0 - 0.03 + off, x0 - len * 0.6, y0 - 0.075 + off * 0.7, x0 - len * 0.98, y0 - 0.06 + off * 0.3], f.w * 0.9, { color: f.tone(P.ashDark), seed: f.seed + 81 + i, wobble: 0.3 });
    }
  });
  // 처음 누른 자리에서 튄 먹 방울
  if (grow > 0.9) {
    for (let i = 0; i < 4; i++) {
      const h = k.hash2(i, f.seed + 82);
      const px = x0 - 0.04 - h * 0.25;
      const py = y0 + 0.08 + (k.hash2(i + 9, f.seed) - 0.5) * 0.1;
      k.group(g, [{ path: k.circle(px, py, 0.01 + 0.012 * h), fill: f.tone(P.ink) }], f.w * 0.6, f.tone(P.ashDark));
    }
  }
}

const rig: BossOverlayRig = {
  under(g, look, pose, k) {
    if (pose.anim !== 'attack') return;
    const f = bodyFrame(look, pose);
    onGround(g, f, () => inkSlash(g, k, f));
  },
  over(g, look, pose, k, phase) {
    const f = bodyFrame(look, pose);
    const ph = phaseOf(phase, LAST_PHASE);
    const anim = pose.anim;
    if (anim === 'stun') plantedBlade(g, k, f);
    onBody(g, f, () => {
      if (anim === 'hurt') regrip(g, k, f);
      if (anim === 'burrow') return;
      if (ph <= 1) blindfold(g, k, f, ph);
      else redEye(g, k, f);
    });
  },
};

export default rig;

/** 닭 몸 둘레(chickenBounds) 밖으로 더 쓰는 자리: 벤 뒤의 먹 한 획만 뒤로 몸 둘레를 넘는다(가짜 캔버스로 잰 0.57 + 여유) */
export const reach: OverlayReach = [0.62, 0, 0, 0];
