/**
 * 달걀귀신 덧그림 — 얼굴을 두고 온 이(docs/plan/bosses.md 6장).
 *
 *  over   민얼굴 위의 금 하나(inkSoft). 단계마다 가늘고 짧아진다: 굵기 2.2 · 1.6 · 1.2(월드 단위),
 *         길이 얼굴 높이의 0.5 · 0.4 · 0.3. 헛것과 다르게 보이면 안 되므로 금 말고는 아무것도 그리지 않는다.
 *  stun   (들켰다) 금이 벌어지고 두 소매로 얼굴을 가린다. 금 윗머리는 소매 위로 보인다.
 *  burrow 아무것도 그리지 않는다. 쓰러진 뒤(엔진의 표시 'down')만은 갈라진 얼굴 껍데기 두 쪽이 땅에 누워 있다.
 *  쓰러질 때(down, stun) 금이 얼굴 끝까지 뻗는다. 소매로 가리지 않는다.
 */
import { bossLookMark } from '@/sim/boss';
import { P } from '../../palette';
import type { BossOverlayRig, G } from '../api';
import type { HeadGeo } from '../chicken/rc';
import type { DrawKit, Part } from '../kit';
import type { BodyFrame, OverlayReach } from './saebyeokjabi';
import { bodyFrame, headPathOf, headPt, headPts, onBody, onGround, outside, phaseOf, smooth } from './saebyeokjabi';

const LAST_PHASE = 2;

/** 금 굵기(월드 단위)와 길이(얼굴 높이에 대한 비) */
const WIDTH = [2.2, 1.6, 1.2] as const;
const LENGTH = [0.5, 0.4, 0.3] as const;

/** 금이 지나는 자리(머리 좌표, 위에서 아래로). 길이 1 = 얼굴 높이 */
const ZIG = [0.04, -0.5, -0.05, -0.28, 0.07, -0.06, -0.04, 0.16, 0.05, 0.36, -0.01, 0.5];

function crackPts(h: HeadGeo, len: number): number[] {
  // 얼굴은 머리 원의 앞쪽 반. 금은 그 가운데를 위에서 아래로 지난다
  const local: number[] = [];
  for (let i = 0; i < ZIG.length; i += 2) local.push(0.42 + ZIG[i]! * 1.6, ZIG[i + 1]! * len * 2);
  return headPts(h, local);
}

/** run 0..1: 쓰러질 때 금이 얼굴 끝(길이 1.1)까지 뻗고 굵어진다 */
function crack(g: G, k: DrawKit, f: BodyFrame, ph: number, open: number, run = 0): void {
  const h = f.a.head;
  const size = f.look.size > 0 ? f.look.size : 1;
  const w = (WIDTH[ph]! * (1 + run)) / size;
  const len = LENGTH[ph]! * (1 + 0.15 * open);
  const pts = crackPts(h, len + (1.1 - len) * run);
  const color = f.tone(P.inkSoft);
  if (open <= 0.01) {
    k.stroke(g, pts, w, w, { color, smooth: false, profile: 'even', seed: f.seed + 600, wobble: 0 });
    return;
  }
  // 벌어진 금: 가운데가 넓은 틈
  const n = pts.length / 2;
  const left: number[] = [];
  const right: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = pts[i * 2]!;
    const y = pts[i * 2 + 1]!;
    const u = i / (n - 1);
    const gap = (w * 0.5 + 0.022 * open * Math.sin(u * Math.PI)) * (0.85 + 0.15 * Math.sin(f.t * 40 + i));
    left.push(x - gap, y);
    right.push(x + gap, y);
  }
  const poly: number[] = [...left];
  for (let i = n - 1; i >= 0; i--) poly.push(right[i * 2]!, right[i * 2 + 1]!);
  g.fillStyle = color;
  g.fill(k.poly(poly));
}

/** 들켰다: 두 소매로 얼굴 아래쪽을 가린다. 떨린다 */
function sleeves(g: G, k: DrawKit, f: BodyFrame, up: number): void {
  const h = f.a.head;
  const ink = f.tone(P.ink);
  const cloth = f.tone(P.paper);
  const shade = f.tone(P.ash);
  const tremble = Math.sin(f.t * 34) * 0.006;
  const parts: Part[] = [];
  for (let s = 0; s < 2; s++) {
    // 소매 끝(얼굴 앞)과 팔 뿌리(가슴)
    const [ex, ey] = headPt(h, 0.5 + s * 0.4, 0.95 + s * 0.12);
    const root = f.a.chest;
    const cx = root.x - 0.06 + s * 0.05;
    const cy = root.y + 0.04;
    const tx = cx + (ex - cx) * up + tremble * (s ? -1 : 1);
    const ty = cy + (ey - cy) * up;
    const line = [cx, cy, (cx + tx) / 2 + 0.07, (cy + ty) / 2 + 0.02, tx, ty];
    parts.push({ path: k.ribbon(line, 0.09, 0.13, { profile: 'even', seed: f.seed + 610 + s, wobble: 0.15 }), fill: s ? cloth : f.tone(P.paperShade), shade, shadeDx: 0.01, shadeDy: -0.02 });
    // 소맷부리: 넓게 벌어진 천
    const cuff = k.blob([tx - 0.07, ty - 0.08, tx + 0.04, ty - 0.1, tx + 0.11, ty - 0.02, tx + 0.08, ty + 0.08, tx - 0.04, ty + 0.06], 0.45);
    parts.push({ path: cuff, fill: s ? cloth : f.tone(P.paperShade), shade, shadeDx: -0.01, shadeDy: -0.02 });
  }
  k.group(g, parts.slice(0, 2), f.w, ink);
  k.group(g, parts.slice(2), f.w, ink);
}

/**
 * 리그가 머리 앞에 그린 넋의 두 팔(chicken/odd.ts drawGhost 의 arm 과 같은 셈).
 * 전조 때 팔을 들어 얼굴을 가리므로, 금은 이 팔 뒤로 숨어야 한다.
 */
function ghostArms(k: DrawKit, f: BodyFrame): Path2D[] {
  const b = f.bird;
  if (!b) return [];
  const p = f.p;
  const out: Path2D[] = [];
  for (const isFar of [true, false]) {
    const [ox, oy] = b.ell(24, 0.62);
    const sx = ox + (isFar ? 0.05 : 0);
    const sy = oy + (isFar ? -0.02 : 0);
    const lift = -p.wing * 1.25 + (isFar ? -0.12 : 0);
    const droop = p.wing < 0 ? 1 : 0;
    const dir = 0.32 + lift + droop * 0.9;
    const ex = sx + Math.cos(dir) * 0.17;
    const ey = sy + Math.sin(dir) * 0.17;
    const wx = ex + Math.cos(dir - 0.3) * 0.1;
    const wy = ey + Math.sin(dir - 0.3) * 0.1;
    const sway = Math.sin(p.t * 3.1 + (isFar ? 1.4 : 0)) * 0.05;
    out.push(k.ribbon([sx, sy, ex, ey, wx, wy, wx + 0.025 + sway, wy + 0.17], 0.13, 0.03, { profile: 'press', seed: f.seed + (isFar ? 61 : 60), wobble: 0.12 }));
  }
  return out;
}

/** 갈라진 껍데기 반쪽의 바깥 둘레(반지름 1, 오목한 쪽이 위). 아래 반원 → 위의 깨진 날 */
const HALF_RIM = [1, 0, 0.92, 0.36, 0.7, 0.68, 0.38, 0.88, 0, 0.94, -0.38, 0.88, -0.7, 0.68, -0.92, 0.36, -1, 0];
const HALF_EDGE = [-0.74, -0.16, -0.5, 0.04, -0.22, -0.2, 0.06, 0.02, 0.3, -0.18, 0.56, 0.05, 0.8, -0.12];

/**
 * 쓰러진 뒤(엔진의 표시 'down', burrow): 얼굴 껍데기가 둘로 갈라져 양쪽으로 누웠다. 속은 비어 있다.
 * 넋의 몸은 리그가 땅으로 가라앉힌다
 */
function emptyHalves(g: G, k: DrawKit, f: BodyFrame): void {
  const r = f.a.head.r * 1.15;
  const fall = smooth(f.t / 0.3);
  const ink = f.tone(P.ink);
  const shell = f.tone(P.henWhite);
  const shade = f.tone(P.paperShade);
  const hollow = f.tone(P.inkSoft);
  for (const s of [-1, 1]) {
    const x = s * (0.05 + 0.2 * fall);
    const y = -r * (0.62 - 0.2 * fall);
    const rot = s * (0.15 + 1.05 * fall);
    const rim = k.place([...HALF_RIM, ...HALF_EDGE], x, y, rot, r, r * 0.9);
    const mouth = k.place([-0.82, -0.04, -0.3, -0.16, 0.3, -0.14, 0.82, -0.04, 0.3, 0.12, -0.3, 0.12], x, y, rot, r, r * 0.9);
    k.group(g, [{ path: k.blob(rim, 0.3), fill: s < 0 ? shade : shell, shade, shadeDx: 0.02 * s, shadeDy: -0.03 }], f.w, ink);
    k.group(g, [{ path: k.blob(mouth, 0.5), fill: hollow }], f.w * 0.6, ink);
  }
}

const rig: BossOverlayRig = {
  over(g, look, pose, k, phase) {
    const down = bossLookMark(look) === 'down';
    if (pose.anim === 'burrow') {
      if (down) {
        const f = bodyFrame(look, pose);
        onGround(g, f, () => emptyHalves(g, k, f));
      }
      return;
    }
    const f = bodyFrame(look, pose);
    const ph = phaseOf(phase, LAST_PHASE);
    const stun = pose.anim === 'stun';
    // 쓰러질 때: 금이 얼굴 끝까지 간다(소매로 가리지 않는다)
    const run = down && stun ? smooth(f.t / 0.9) : 0;
    const open = stun ? smooth(f.t / 0.12) : 0;
    onBody(g, f, () => {
      // 금은 머리 안에만, 머리 앞으로 든 팔 뒤에
      const [farArm, nearArm] = ghostArms(k, f);
      const draw = (): void => k.clipped(g, headPathOf(k, f), () => crack(g, k, f, ph, open, run));
      if (farArm && nearArm) outside(g, farArm, () => outside(g, nearArm, draw));
      else draw();
      if (stun && !down) sleeves(g, k, f, smooth(f.t / 0.18));
    });
  },
};

export default rig;

/** 동작마다의 몸 둘레 밖으로 더 쓰는 자리: 없다 */
export const reach: OverlayReach = [0, 0, 0, 0];
