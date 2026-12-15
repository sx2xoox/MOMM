/**
 * 반반 덧그림 — 바른 쪽(양념) 암탉(docs/plan/bosses.md 4장).
 *
 *  under  걷는 동안 발 뒤로 늘어지는 양념 자국 세 줄.
 *  over   배 밑으로 흘러내리는 양념 방울, 등의 깨, 가슴께에 쥔 양념 솔.
 *         windup 솔을 단지에 담근다 · attack 솔질(옷 입히기) · stun 솔을 떨어뜨린다.
 *         쓰러진 뒤(엔진의 표시 'down') 가라앉는 동안(burrow)도 몸의 것은 함께 잠기고, 떨군 솔은 옅어진다.
 *  단계 0 작은 단지를 허리에 찼다.
 *  단계 1 머리에 튀김 부스러기가 묻고, 단지를 등에 멨다.
 *  단계 2 양념이 벗겨져 맨살이 군데군데 보인다.
 */
import { P } from '../../palette';
import type { BossOverlayRig, G } from '../api';
import { kit as baseKit } from '../kit';
import type { DrawKit, Part } from '../kit';
import type { BodyFrame, OverlayReach } from './saebyeokjabi';
import { TAU, bodyFrame, downed, headPts, hullPathOf, lerp, onBody, onGround, phaseOf, sinkFade, smooth } from './saebyeokjabi';

const LAST_PHASE = 2;

/** 끈적한 양념(몸빛보다 짙다)과 그 윤 */
const SAUCE = baseKit.mix(P.glaze, P.ink, 0.32);
const SAUCE_LIT = P.persimmon;
/** 맨살 */
const SKIN = baseKit.mix(P.henCream, P.comb, 0.22);
/** 옹기 */
const CROCK = baseKit.mix(P.henBrown, P.ink, 0.5);
const CROCK_LIT = baseKit.mix(P.henBrown, P.ink, 0.25);
const WOOD = baseKit.mix(P.henBrown, P.ink, 0.2);
const BRISTLE = P.paperAged;
/** 멜빵 새끼줄: 몸 위를 가로지르므로 솔털보다 한 톤 죽인다 */
const ROPE = baseKit.mix(P.paperShade, P.henBrown, 0.45);

interface Jar {
  x: number;
  y: number;
  /** 아가리 반지름 */
  r: number;
  /** 몸통 높이 */
  h: number;
  rot: number;
}

/** 단지 자리: 단계 0 은 허리에 찬 작은 단지, 단계 1 부터 등에 멘 큰 단지 */
function jarOf(f: BodyFrame, ph: number): Jar {
  const b = f.a.body;
  if (ph < 1) return { x: b.x + 0.08, y: b.y + b.ry * 0.95, r: 0.06, h: 0.13, rot: 0.15 };
  const bk = f.a.back;
  return { x: bk.x - 0.02, y: bk.y - 0.1, r: 0.085, h: 0.2, rot: -0.35 };
}

/** 단지 몸통(아가리 아래). front = 아가리 앞 테만 */
function jarBody(g: G, k: DrawKit, f: BodyFrame, j: Jar, onBack: boolean): void {
  const ink = f.tone(P.ink);
  const c = Math.cos(j.rot);
  const s = Math.sin(j.rot);
  const at = (u: number, v: number): [number, number] => [j.x + u * c - v * s, j.y + u * s + v * c];
  const shape: number[] = [];
  for (const [u, v] of [[-1, 0], [-1.35, 0.35], [-1.25, 0.8], [-0.7, 1.02], [0.7, 1.02], [1.25, 0.8], [1.35, 0.35], [1, 0]] as const) {
    const [x, y] = at(u * j.r, v * j.h);
    shape.push(x, y);
  }
  const path = k.blob(shape, 0.45);
  if (onBack) {
    // 멜빵: 등에서 가슴으로 두른 새끼줄
    const [sx, sy] = at(0, j.h * 0.5);
    k.cased(g, [sx, sy, f.a.chest.x - 0.08, f.a.chest.y + 0.02], 0.014, f.tone(ROPE), f.w * 0.7, ink, false);
  }
  k.group(g, [{ path, fill: f.tone(CROCK), shade: f.tone(baseKit.darken(CROCK, 0.3)), shadeDx: 0.02, shadeDy: -0.02 }], f.w, ink);
  // 옹기 띠와 흘러내린 양념
  k.clipped(g, path, () => {
    const [a0, a1] = [at(-1.4 * j.r, 0.45 * j.h), at(1.4 * j.r, 0.45 * j.h)];
    k.stroke(g, [a0[0], a0[1], a1[0], a1[1]], f.w * 1.3, f.w * 1.3, { color: f.tone(CROCK_LIT), profile: 'even', smooth: false });
    const [d0x, d0y] = at(0.3 * j.r, 0);
    k.stroke(g, [d0x, d0y, d0x + 0.004, d0y + j.h * 0.55], j.r * 0.4, j.r * 0.22, { color: f.tone(SAUCE), profile: 'even', smooth: false });
  });
  // 아가리 속 양념
  const [mx, my] = at(0, 0);
  k.group(g, [{ path: k.ellipse(mx, my, j.r * 1.05, j.r * 0.38, j.rot), fill: f.tone(CROCK_LIT) }], f.w * 0.9, ink);
  g.fillStyle = f.tone(SAUCE);
  g.fill(k.ellipse(mx, my + j.r * 0.04, j.r * 0.8, j.r * 0.24, j.rot));
}

/** 솔: grip 에서 tip 까지. 자루 · 쇠테 · 양념 묻은 솔털 */
function brush(g: G, k: DrawKit, f: BodyFrame, gx: number, gy: number, tx: number, ty: number, held: boolean): void {
  const ink = f.tone(P.ink);
  const dx = tx - gx;
  const dy = ty - gy;
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L;
  const uy = dy / L;
  // 자루는 손 뒤로 조금 더 나온다
  const hx0 = gx - ux * 0.06;
  const hy0 = gy - uy * 0.06;
  const fx = gx + ux * L * 0.62;
  const fy = gy + uy * L * 0.62;
  k.cased(g, [hx0, hy0, fx, fy], 0.032, f.tone(WOOD), f.w * 0.9, ink, false);
  // 솔털: 쇠테에서 부채꼴로 벌어져 끝이 양념에 젖었다
  const nx = -uy;
  const ny = ux;
  const w0 = 0.034;
  const w1 = 0.066;
  const bristle = k.blob([fx + nx * w0, fy + ny * w0, tx + nx * w1, ty + ny * w1, tx + ux * 0.02, ty + uy * 0.02, tx - nx * w1, ty - ny * w1, fx - nx * w0, fy - ny * w0], 0.3);
  k.group(g, [{ path: bristle, fill: f.tone(BRISTLE) }], f.w, ink);
  k.clipped(g, bristle, () => {
    g.fillStyle = f.tone(SAUCE);
    g.beginPath();
    g.ellipse(tx, ty, 0.07, 0.07, 0, 0, TAU);
    g.fill();
    k.stroke(g, [lerp(fx, tx, 0.2) + nx * 0.012, lerp(fy, ty, 0.2) + ny * 0.012, tx + nx * 0.02, ty + ny * 0.02], f.w * 0.6, f.w * 0.3, { color: ink, smooth: false });
    k.stroke(g, [lerp(fx, tx, 0.2) - nx * 0.012, lerp(fy, ty, 0.2) - ny * 0.012, tx - nx * 0.02, ty - ny * 0.02], f.w * 0.6, f.w * 0.3, { color: ink, smooth: false });
  });
  // 쇠테
  k.group(g, [{ path: k.poly([fx + nx * 0.03, fy + ny * 0.03, fx + ux * 0.03 + nx * 0.03, fy + uy * 0.03 + ny * 0.03, fx + ux * 0.03 - nx * 0.03, fy + uy * 0.03 - ny * 0.03, fx - nx * 0.03, fy - ny * 0.03]), fill: f.tone(P.ashDark) }], f.w * 0.8, ink);
  if (!held) return;
  // 쥔 손: 날개 끝 깃 셋이 자루를 감싼다
  const parts: Part[] = [];
  for (let i = 0; i < 3; i++) {
    const ox = gx + ux * (i - 1) * 0.028;
    const oy = gy + uy * (i - 1) * 0.028;
    parts.push({ path: k.feather(ox - nx * 0.035, oy - ny * 0.035, 0.075, 0.034, Math.atan2(ny, nx), 0.3), fill: f.tone(P.cinnabar) });
  }
  k.group(g, parts, f.w * 0.85, ink);
}

/** 이번 장면의 솔 자리. 반환: [grip, tip], 또는 null(떨어뜨렸다) */
function brushPose(f: BodyFrame, j: Jar): [number, number, number, number] | null {
  const anim = f.p.anim;
  if (anim === 'stun' || anim === 'burrow' || anim === 'spawn') return null;
  const ch = f.a.chest;
  const L = 0.46;
  let gx = ch.x - 0.02;
  let gy = ch.y + 0.08;
  let ang = -1.15 + Math.sin(f.t * 2.2) * 0.06;
  if (anim === 'walk') ang += Math.sin(f.p.walk * TAU) * 0.18;
  if (anim === 'windup') {
    // 솔을 단지에 담갔다 뺐다 한다
    const d = smooth(f.t / 0.22);
    const bob = Math.sin(f.t * 13) * 0.02 * d;
    const tx = j.x;
    const ty = j.y + j.h * 0.25 + bob;
    const dir = Math.atan2(ty - gy, tx - gx);
    const ux = Math.cos(dir);
    const uy = Math.sin(dir);
    const dgx = tx - ux * L;
    const dgy = ty - uy * L;
    gx = lerp(gx, dgx, d);
    gy = lerp(gy, dgy, d);
    const idleTx = gx + Math.cos(ang) * L;
    const idleTy = gy + Math.sin(ang) * L;
    return [gx, gy, lerp(idleTx, tx, d), lerp(idleTy, ty, d)];
  }
  if (anim === 'attack') {
    // 위에서 앞아래로 크게 쓸어내린다
    const u = smooth(((f.t % 0.5) / 0.32));
    ang = lerp(-1.7, 0.75, u);
    gx += 0.05 * u;
  }
  return [gx, gy, gx + Math.cos(ang) * L, gy + Math.sin(ang) * L];
}

/** 솔질 자국: 솔끝이 지나간 자리에 남는 양념 띠 */
function smear(g: G, k: DrawKit, f: BodyFrame, gx: number, gy: number): void {
  const u = smooth(((f.t % 0.5) / 0.32));
  if (u <= 0.05) return;
  const pts: number[] = [];
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const a = lerp(-1.7, lerp(-1.7, 0.75, u), i / steps);
    pts.push(gx + 0.05 * u * (i / steps) + Math.cos(a) * 0.48, gy + Math.sin(a) * 0.48);
  }
  k.stroke(g, pts, 0.02, 0.07, { color: f.tone(SAUCE), seed: f.seed + 400, profile: 'swell' });
  k.stroke(g, pts, 0.006, 0.02, { color: f.tone(SAUCE_LIT), seed: f.seed + 401, profile: 'swell' });
}

/** 기절: 땅에 떨어진 솔과 양념 웅덩이 */
function droppedBrush(g: G, k: DrawKit, f: BodyFrame): void {
  const x = 0.2;
  g.fillStyle = f.tone(SAUCE);
  g.fill(k.blob(k.jitter(k.ring(x + 0.42, 0.01, 0.1, 0.032, 9, 0), 0.01, f.seed + 410), 0.5));
  brush(g, k, f, x, -0.01, x + 0.46, 0.0, false);
}

/** 배 밑으로 흘러내리는 양념 방울 셋. 길어졌다가 떨어진다 */
function drips(g: G, k: DrawKit, f: BodyFrame): void {
  if (!f.bird) return;
  const ink = f.tone(P.ink);
  for (let i = 0; i < 3; i++) {
    const [x, y] = f.bird.ell(196 + i * 17, 0.95);
    const cyc = (f.t * 0.7 + i * 0.37) % 1;
    const len = 0.012 + 0.035 * smooth(cyc / 0.8);
    const r = 0.018 + 0.004 * i;
    const drop = k.blob([x - r * 0.9, y - 0.01, x + r * 0.9, y - 0.01, x + r, y + len, x, y + len + r * 1.2, x - r, y + len], 0.5);
    k.group(g, [{ path: drop, fill: f.tone(P.glaze) }], f.w * 0.8, ink);
    g.fillStyle = f.tone(SAUCE_LIT);
    g.beginPath();
    g.ellipse(x - r * 0.35, y + len, r * 0.3, r * 0.45, 0, 0, TAU);
    g.fill();
    // 떨어진 방울
    if (cyc > 0.8) {
      const fall = (cyc - 0.8) / 0.2;
      k.group(g, [{ path: k.circle(x - fall * 0.02, y + len + 0.04 + fall * 0.16, r * 0.7), fill: f.tone(P.glaze) }], f.w * 0.7, ink);
    }
  }
}

/** 등의 깨 */
function sesame(g: G, k: DrawKit, f: BodyFrame): void {
  if (!f.bird) return;
  const hull = hullPathOf(k, f);
  k.clipped(g, hull, () => {
    for (let i = 0; i < 9; i++) {
      const h1 = k.hash2(i, f.seed + 420);
      const h2 = k.hash2(i, f.seed + 421);
      const [x, y] = f.bird!.ell(70 + h1 * 90, 0.62 + h2 * 0.3);
      g.fillStyle = f.tone(P.paperLit);
      g.fill(k.ellipse(x, y, 0.014, 0.007, h1 * 3));
    }
  });
}

/** 단계 1: 머리에 묻은 튀김 부스러기 */
function crumbs(g: G, k: DrawKit, f: BodyFrame): void {
  const h = f.a.head;
  const spots = [-0.55, -0.78, 0.05, -0.98, -0.3, -1.0, 0.35, -0.85, -0.92, -0.4];
  const parts: Part[] = [];
  for (let i = 0; i < spots.length; i += 2) {
    const [x, y] = headPts(h, [spots[i]!, spots[i + 1]!]) as [number, number];
    const r = h.r * (0.2 + 0.1 * k.hash2(i, f.seed + 430));
    parts.push({ path: k.blob(k.jitter(k.ring(x, y, r, r * 0.8, 6, i), r * 0.25, f.seed + 431 + i), 0.4), fill: f.tone(P.batter), shade: f.tone(baseKit.darken(P.batter, 0.25)), shadeDx: r * 0.2, shadeDy: -r * 0.3 });
  }
  k.group(g, parts, f.w * 0.7, f.tone(P.ink));
}

/** 단계 2: 양념이 벗겨져 맨살이 드러난 자리 */
function peeled(g: G, k: DrawKit, f: BodyFrame): void {
  if (!f.bird) return;
  const hull = hullPathOf(k, f);
  const rim = f.tone(SAUCE);
  k.clipped(g, hull, () => {
    const at = [
      [120, 0.55, 0.11],
      [200, 0.7, 0.09],
      [300, 0.55, 0.1],
      [35, 0.6, 0.075],
    ] as const;
    at.forEach(([deg, kk, r], i) => {
      const [x, y] = f.bird!.ell(deg, kk);
      const pts = k.jitter(k.ring(x, y, r, r * 0.7, 9, i * 0.7), r * 0.22, f.seed + 440 + i);
      const path = k.blob(pts, 0.35);
      k.group(g, [{ path, fill: f.tone(SKIN), shade: f.tone(baseKit.darken(SKIN, 0.15)), shadeDx: 0.01, shadeDy: -0.015 }], f.w * 0.9, rim);
      // 닭살 돋은 점
      g.fillStyle = f.tone(baseKit.darken(SKIN, 0.22));
      for (let d = 0; d < 4; d++) {
        g.beginPath();
        g.arc(x + (k.hash2(d, i + 450) - 0.5) * r, y + (k.hash2(d, i + 460) - 0.5) * r * 0.6, 0.006, 0, TAU);
        g.fill();
      }
    });
  });
}

/** 걷는 동안 발 뒤로 늘어지는 양념 자국 */
function trails(g: G, k: DrawKit, f: BodyFrame): void {
  for (let i = 0; i < 3; i++) {
    const y = -0.02 + i * 0.035;
    const x0 = -0.02 - i * 0.05;
    const len = 0.5 + 0.12 * i + Math.sin(f.t * 3 + i) * 0.04;
    const pts = [x0, y, x0 - len * 0.4, y + 0.008, x0 - len * 0.75, y - 0.004, x0 - len, y + 0.004];
    k.stroke(g, pts, 0.034 - i * 0.006, 0.006, { color: f.tone(SAUCE), seed: f.seed + 470 + i, profile: 'press' });
    k.stroke(g, [x0 - 0.02, y - 0.006, x0 - len * 0.45, y + 0.001], 0.008, 0.002, { color: f.tone(SAUCE_LIT), seed: f.seed + 474 + i, smooth: false });
  }
}

const rig: BossOverlayRig = {
  under(g, look, pose, k) {
    if (pose.anim !== 'walk') return;
    const f = bodyFrame(look, pose);
    onGround(g, f, () => trails(g, k, f));
  },
  over(g, look, pose, k, phase) {
    const f = bodyFrame(look, pose);
    const down = downed(f);
    // 땅을 파고 들 때는 그리지 않는다. 쓰러져 가라앉을 때(down)는 단지와 깨도 몸과 함께 잠긴다
    if (pose.anim === 'burrow' && !down) return;
    const ph = phaseOf(phase, LAST_PHASE);
    const j = jarOf(f, ph);
    const bp = brushPose(f, j);
    onBody(g, f, () => {
      if (ph >= 2) peeled(g, k, f);
      sesame(g, k, f);
      drips(g, k, f);
      if (ph >= 1) crumbs(g, k, f);
      // 단지는 솔보다 뒤에 두되, 솔을 담글 때는 솔끝이 단지 속으로 들어가게 앞에 그린다
      const dipping = pose.anim === 'windup';
      if (ph >= 1 && !dipping) jarBody(g, k, f, j, true);
      if (bp) {
        if (pose.anim === 'attack') smear(g, k, f, bp[0], bp[1]);
        brush(g, k, f, bp[0], bp[1], bp[2], bp[3], true);
      }
      if (ph < 1 || dipping) jarBody(g, k, f, j, ph >= 1);
    });
    if (pose.anim === 'stun' || (pose.anim === 'burrow' && down)) {
      const a = sinkFade(f);
      onGround(g, f, () => {
        if (a < 1) g.globalAlpha *= a;
        droppedBrush(g, k, f);
      });
    }
  },
};

export default rig;

/** 동작마다의 몸 둘레 밖으로 더 쓰는 자리: 없다(양념 자국과 솔은 몸 둘레 안에 든다) */
export const reach: OverlayReach = [0, 0, 0, 0];
