/**
 * 닭의 부품: 머리(볏·부리·눈·멱), 꼬리, 다리, 날개, 흙.
 * 좌표 단위는 look.size = 1. 원점 = 발, -y 가 위.
 */
import type { TailStyle } from '../../look';
import { P } from '../../palette';
import { kit } from '../kit';
import type { Part } from '../kit';
import type { EyeState } from './pose';
import type { HeadGeo, Rc } from './rc';
import { TAU, clamp01, headPt, headPts, lerp } from './rc';

// ── 볏 ────────────────────────────────────────────────────────────

/** 볏을 세운다: 밑동(y = -0.5) 을 축으로 위로 늘인다 */
function erect(local: readonly number[], k: number, lean = 0): number[] {
  const out = local.slice();
  for (let i = 0; i < out.length; i += 2) {
    const up = -0.5 - out[i + 1]!;
    if (up > 0) {
      out[i + 1] = -0.5 - up * k;
      out[i] = out[i]! + lean * up;
    }
  }
  return out;
}

const COMB_SINGLE = [
  0.9, -0.3, 1.02, -0.96, 0.7, -0.88, 0.56, -1.52, 0.24, -1.08, 0.04, -1.7, -0.28, -1.12, -0.5, -1.54, -0.7, -1.0,
  -1.04, -1.06, -0.86, -0.3, 0, -0.15,
];
const COMB_ROSE = [
  0.94, -0.35, 0.96, -0.9, 0.62, -1.14, 0.34, -0.98, 0.06, -1.22, -0.24, -1.02, -0.5, -1.18, -0.82, -0.96, -1.42,
  -1.04, -0.9, -0.4, 0, -0.2,
];
const COMB_CROWN = [0.8, -0.4, 0.94, -1.5, 0.5, -1.02, 0.1, -1.82, -0.3, -1.02, -0.74, -1.5, -0.74, -0.4, 0, -0.2];
const COMB_SPIKE = [0.82, -0.4, 0.66, -1.95, 0.4, -0.92, 0.12, -2.2, -0.14, -0.92, -0.44, -1.86, -0.64, -0.86, -0.72, -0.4, 0, -0.2];
const COMB_DROOP = [-0.62, -0.45, -0.5, -1.16, 0.02, -1.42, 0.58, -1.32, 1.04, -0.92, 1.3, -0.24, 1.18, 0.3, 0.9, 0.06, 0.92, -0.42, 0.6, -0.72, 0.1, -0.62];
const COMB_TWIN_F = [0.78, -0.4, 1.2, -1.18, 1.04, -1.78, 0.62, -1.2, 0.32, -0.6];
const COMB_TWIN_B = [0.14, -0.62, -0.02, -1.36, -0.56, -1.82, -0.72, -1.14, -0.58, -0.5];

/** 머리 "뒤"에 그리는 볏. droop 은 머리 앞으로 넘어오므로 combFront 에서 그린다 */
export function combBack(rc: Rc, h: HeadGeo, scale = 1): void {
  const { g, r, col, w, pose } = rc;
  const k = pose.comb * scale;
  const hs: HeadGeo = { ...h, rot: h.rot * 0.85 };
  switch (r.comb) {
    case 'none':
    case 'droop':
      return;
    case 'single': {
      const path = kit.blob(headPts(hs, erect(COMB_SINGLE, k, -0.04 * (k - 1))), 0.42);
      kit.group(g, [{ path, fill: col.comb, shade: col.combShade, shadeDx: 0.05 * h.r, shadeDy: -0.2 * h.r }], w, col.outline);
      return;
    }
    case 'rose': {
      const path = kit.blob(headPts(hs, erect(COMB_ROSE, k)), 0.5);
      kit.group(g, [{ path, fill: col.comb, shade: col.combShade, shadeDx: 0.04 * h.r, shadeDy: -0.14 * h.r }], w, col.outline);
      return;
    }
    case 'crown': {
      const pts = headPts(hs, erect(COMB_CROWN, k));
      const parts: Part[] = [{ path: kit.poly(pts), fill: col.comb, shade: col.combShade, shadeDx: 0.06 * h.r, shadeDy: -0.2 * h.r }];
      // 끝마다 구슬 하나
      for (const i of [1, 3, 5]) parts.push({ path: kit.circle(pts[i * 2]!, pts[i * 2 + 1]!, 0.15 * h.r), fill: col.comb });
      kit.group(g, parts, w, col.outline);
      return;
    }
    case 'spike': {
      const path = kit.poly(headPts(hs, erect(COMB_SPIKE, k, 0.05)));
      kit.group(g, [{ path, fill: col.comb, shade: col.combShade, shadeDx: 0.1 * h.r, shadeDy: 0 }], w, col.outline);
      return;
    }
    case 'twin': {
      const f = kit.blob(headPts(hs, erect(COMB_TWIN_F, k, 0.08)), 0.4);
      const b = kit.blob(headPts(hs, erect(COMB_TWIN_B, k, -0.08)), 0.4);
      kit.group(
        g,
        [
          { path: b, fill: col.combShade },
          { path: f, fill: col.comb },
        ],
        w,
        col.outline,
      );
      return;
    }
    case 'flame': {
      // 혀 넷이 제각기 흔들린다
      const t = pose.t;
      const tongues: number[] = [0.86, -0.3];
      const xs = [0.74, 0.3, -0.16, -0.6];
      const hs2 = [1.35, 2.0, 1.75, 1.3];
      for (let i = 0; i < 4; i++) {
        const sway = Math.sin(t * 11 + i * 1.9) * 0.14 + Math.sin(t * 17 + i) * 0.06;
        const lift = 1 + 0.12 * Math.sin(t * 13 + i * 2.6);
        tongues.push(xs[i]! + 0.2, -0.82, xs[i]! - 0.12 + sway - 0.25, -0.5 - hs2[i]! * lift * 0.9);
      }
      tongues.push(-0.82, -0.86, -0.8, -0.3, 0, -0.15);
      const outer = kit.blob(headPts(hs, erect(tongues, k)), 0.38);
      kit.group(g, [{ path: outer, fill: col.comb }], w, col.outline);
      // 속불
      const inner: number[] = [0.5, -0.5];
      for (let i = 0; i < 3; i++) {
        const sway = Math.sin(t * 12 + i * 2.3 + 1) * 0.1;
        inner.push(xs[i]! - 0.02, -0.74, xs[i]! - 0.3 + sway, -0.5 - hs2[i + 1]! * 0.52);
      }
      inner.push(-0.5, -0.74, -0.45, -0.5);
      g.fillStyle = rc.tone(kit.mix(rc.look.palette.comb ?? P.comb, P.dawn, 0.72));
      g.fill(kit.blob(headPts(hs, erect(inner, k)), 0.38));
      return;
    }
  }
}

/** 머리 "앞"으로 넘어온 볏 */
export function combFront(rc: Rc, h: HeadGeo, scale = 1): void {
  if (rc.r.comb !== 'droop') return;
  const { g, col, w, pose } = rc;
  const k = 0.75 + 0.25 * pose.comb * scale;
  // 걸을 때 덜렁거린다
  const flop = 0.06 * Math.sin(pose.t * 9) * (pose.walk >= 0 ? 1 : 0.3);
  const pts = COMB_DROOP.map((v, i) => (i % 2 === 0 ? v * (0.9 + 0.1 * k) : v * k + (COMB_DROOP[i - 1]! > 0.8 ? flop : 0)));
  const path = kit.blob(headPts(h, pts), 0.5);
  kit.group(g, [{ path, fill: col.comb, shade: col.combShade, shadeDx: -0.1 * h.r, shadeDy: -0.12 * h.r }], w * 0.85, col.outline);
}

// ── 부리 ──────────────────────────────────────────────────────────
const HINGE: readonly [number, number] = [0.74, 0.12];

function hinge(local: readonly number[], ang: number): number[] {
  const out = local.slice();
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  for (let i = 0; i < out.length; i += 2) {
    const x = out[i]! - HINGE[0];
    const y = out[i + 1]! - HINGE[1];
    out[i] = HINGE[0] + x * c - y * s;
    out[i + 1] = HINGE[1] + x * s + y * c;
  }
  return out;
}

const BEAKS = {
  short: { up: [0.66, -0.36, 1.66, 0.1, 0.66, 0.16], lo: [0.66, 0.08, 1.4, 0.17, 0.66, 0.46], smooth: false },
  hook: { up: [0.64, -0.46, 1.22, -0.4, 1.72, -0.02, 1.74, 0.54, 1.44, 0.2, 0.64, 0.18], lo: [0.66, 0.1, 1.36, 0.25, 0.66, 0.5], smooth: true },
  long: { up: [0.64, -0.32, 2.8, 0.08, 0.64, 0.16], lo: [0.64, 0.08, 2.5, 0.15, 0.64, 0.42], smooth: false },
  broken: { up: [0.66, -0.36, 1.22, -0.14, 1.06, -0.02, 1.32, 0.05, 1.1, 0.16, 0.66, 0.16], lo: [0.66, 0.08, 1.5, 0.2, 0.66, 0.46], smooth: false },
  saw: {
    up: [0.64, -0.32, 2.5, -0.02, 2.36, 0.24, 2.14, 0.04, 1.94, 0.26, 1.72, 0.06, 1.52, 0.27, 1.3, 0.07, 1.1, 0.27, 0.9, 0.09, 0.64, 0.16],
    lo: [0.64, 0.12, 2.2, 0.2, 0.64, 0.44],
    smooth: false,
  },
} as const;

/** 부리. 머리보다 먼저 그려서 뿌리가 머리에 묻힌다 */
export function beak(rc: Rc, h: HeadGeo, far = false): void {
  const { g, r, col, w, pose } = rc;
  if (r.beak === 'none') return;
  const spec = BEAKS[r.beak];
  const open = clamp01(pose.beak);
  const up = headPts(h, hinge(spec.up, -0.26 * open));
  const lo = headPts(h, hinge(spec.lo, 0.62 * open));
  if (open > 0.12) {
    // 입속: 두 부리 사이의 어두운 붉은 쐐기
    const reach = r.beak === 'long' || r.beak === 'saw' ? 1.7 : 1.15;
    const a = headPt(h, 0.6, -0.05);
    const b = headPts(h, hinge([reach, 0.06], -0.26 * open));
    const c = headPts(h, hinge([reach, 0.2], 0.62 * open));
    const d = headPt(h, 0.6, 0.36);
    g.fillStyle = col.mouth;
    g.fill(kit.poly([a[0], a[1], b[0]!, b[1]!, c[0]!, c[1]!, d[0], d[1]]));
  }
  const mk = (pts: number[]): Path2D => (spec.smooth ? kit.blob(pts, 0.4) : kit.poly(pts));
  kit.group(
    g,
    [
      { path: kit.poly(lo), fill: far ? col.beakShade : col.beakShade },
      { path: mk(up), fill: far ? col.beakShade : col.beak },
    ],
    w * 0.9,
    col.outline,
  );
}

// ── 머리 ──────────────────────────────────────────────────────────

/** 머리 원. 손으로 오린 듯 살짝 찌그러졌다 */
export function headPath(rc: Rc, h: HeadGeo): Path2D {
  return kit.blob(kit.jitter(kit.ring(h.x, h.y, h.r, h.r, 10, h.rot), h.r * 0.035, rc.seed + 3), 0.55);
}

/** 멱(턱볏). 머리 뒤에 그린다 */
export function wattle(rc: Rc, h: HeadGeo): void {
  const { g, r, col, w, pose } = rc;
  if (!r.wattle) return;
  const s = pose.wattle;
  // 턱 밑에서 중력 방향으로 늘어진다. 머리가 움직이면 반 박자 늦게 따라온다
  const [cx, cy] = headPt(h, 0.56, 0.68);
  const sway = -h.rot * 0.35 + 0.1 * Math.sin(pose.t * 7 + 1) * (pose.walk >= 0 || pose.cry > 0 ? 1 : 0.2);
  const len = 0.92 * h.r * (0.75 + 0.25 * s);
  const wid = 0.4 * h.r * (0.6 + 0.4 * s);
  const drop = (dx: number, k: number): Path2D => {
    const local = [0, -0.18 * len, wid * 0.55, 0.12 * len, wid * k, 0.62 * len, 0.04 * wid, len, -wid * k, 0.66 * len, -wid * 0.5, 0.14 * len];
    return kit.blob(kit.place(local, cx + dx, cy, sway), 0.5);
  };
  kit.group(
    g,
    [
      { path: drop(-0.22 * h.r, 0.78), fill: col.combShade },
      { path: drop(0.06 * h.r, 1), fill: col.comb },
    ],
    w * 0.9,
    col.outline,
  );
}

// ── 눈 ────────────────────────────────────────────────────────────
const EYE: readonly [number, number] = [0.3, -0.2];

function eyeLine(rc: Rc, h: HeadGeo, local: readonly number[], width: number, color: string): void {
  kit.stroke(rc.g, headPts(h, local), width * h.r, width * h.r * 0.55, {
    color,
    seed: rc.seed + 21,
    smooth: local.length > 4,
    profile: 'even',
  });
}

/** 눈. 자세가 요구하는 표정(깜박임·찡그림·눈 돌아감)이 생김새보다 먼저다 */
export function eye(rc: Rc, h: HeadGeo, at: readonly [number, number] = EYE, mirror = false): void {
  const { g, r, col, pose } = rc;
  const style = r.eye;
  if (style === 'none') return;
  const state: EyeState = pose.eye;
  const [ex, ey] = at;
  // 어두운 머리 위의 검은 선은 보이지 않는다
  const line = col.dark ? col.outline : rc.tone(P.ink);
  const pupil = col.dark && kit.lum(col.eye) < 0.05 ? rc.tone(P.ink) : col.eye;
  const [cx, cy] = headPt(h, ex, ey);
  const R = h.r;

  // 눈테: 작게 그려도 사라지지 않게 먹선 굵기를 따라간다
  const rim = Math.max(0.075, (rc.w * 0.55) / R);
  const white = (rx: number, ry: number, ring = rim): void => {
    g.fillStyle = line;
    g.beginPath();
    g.ellipse(cx, cy, (rx + ring) * R, (ry + ring) * R, h.rot, 0, TAU);
    g.fill();
    g.fillStyle = col.eyeWhite;
    g.beginPath();
    g.ellipse(cx, cy, rx * R, ry * R, h.rot, 0, TAU);
    g.fill();
  };
  const dot = (lx: number, ly: number, rad: number, color: string): void => {
    const [px, py] = headPt(h, ex + lx, ey + ly);
    g.fillStyle = color;
    g.beginPath();
    g.arc(px, py, rad * R, 0, TAU);
    g.fill();
  };
  /** 눈 위를 덮는 눈꺼풀: 머리 색 면 + 굵은 선 */
  const lid = (y0: number, y1: number, weight = 0.15): void => {
    const pts = headPts(h, [ex - 0.62, ey + y0 - 0.02, ex + 0.62, ey + y1 - 0.02, ex + 0.7, ey - 0.75, ex - 0.7, ey - 0.75]);
    g.fillStyle = col.body;
    g.fill(kit.poly(pts));
    eyeLine(rc, h, [ex - 0.6, ey + y0, ex + 0.6, ey + y1], weight, line);
  };

  if (state === 'wince' && style !== 'hollow') {
    eyeLine(rc, h, [ex - 0.3, ey - 0.3, ex + 0.26, ey], 0.15, line);
    eyeLine(rc, h, [ex - 0.3, ey + 0.3, ex + 0.26, ey], 0.15, line);
    return;
  }
  if (state === 'blink' && style !== 'hollow' && style !== 'cross') {
    eyeLine(rc, h, [ex - 0.34, ey - 0.04, ex, ey + 0.12, ex + 0.34, ey - 0.04], 0.14, style === 'glow' ? col.eye : line);
    return;
  }
  if (state === 'cross' && style !== 'hollow') {
    // 눈이 돌아갔다: 흰자 위의 X
    white(0.4, 0.4);
    eyeLine(rc, h, [ex - 0.24, ey - 0.24, ex + 0.24, ey + 0.24], 0.13, rc.tone(P.ink));
    eyeLine(rc, h, [ex - 0.24, ey + 0.24, ex + 0.24, ey - 0.24], 0.13, rc.tone(P.ink));
    return;
  }
  const wide = state === 'wide' ? 1.22 : 1;
  const narrow = state === 'narrow';

  switch (style) {
    case 'dot': {
      // 닭의 눈: 둥근 흰자 한가운데 작은 눈동자. 어디를 보는지 알 수 없다
      white(0.31 * wide, 0.31 * wide);
      dot(0, 0, narrow ? 0.14 : 0.12, pupil);
      if (narrow) lid(-0.34, -0.02);
      break;
    }
    case 'angry': {
      white(0.38 * wide, 0.34 * wide);
      dot(0.1, 0.04, 0.16, pupil);
      lid(narrow ? -0.36 : -0.42, narrow ? 0.08 : -0.02, 0.17);
      break;
    }
    case 'crazed': {
      // 너무 큰 흰자, 너무 작은 눈동자. 눈동자가 가만있지 않는다
      const step = Math.floor(pose.t * 7) + (mirror ? 5 : 0);
      const jx = (kit.hash2(step, rc.seed) - 0.5) * 0.3;
      const jy = (kit.hash2(step, rc.seed + 9) - 0.5) * 0.3;
      white(0.46 * wide, 0.46 * wide);
      g.strokeStyle = col.comb;
      g.lineWidth = 0.05 * R;
      g.beginPath();
      g.arc(cx, cy, 0.37 * R * wide, 0, TAU);
      g.stroke();
      dot(jx, jy, 0.1, pupil);
      if (narrow) lid(-0.4, -0.06, 0.16);
      break;
    }
    case 'hollow': {
      // 빈 눈구멍
      g.fillStyle = col.dark ? col.outline : rc.tone(P.ink);
      g.beginPath();
      g.ellipse(cx, cy, 0.38 * R, 0.43 * R, h.rot - 0.2, 0, TAU);
      g.fill();
      if (col.dark) {
        g.fillStyle = rc.tone(P.black);
        g.beginPath();
        g.ellipse(cx, cy, 0.29 * R, 0.34 * R, h.rot - 0.2, 0, TAU);
        g.fill();
      }
      break;
    }
    case 'closed': {
      eyeLine(rc, h, [ex - 0.36, ey - 0.06, ex, ey + 0.12, ex + 0.36, ey - 0.02], 0.13, line);
      break;
    }
    case 'cross': {
      eyeLine(rc, h, [ex - 0.3, ey - 0.3, ex + 0.3, ey + 0.3], 0.15, line);
      eyeLine(rc, h, [ex - 0.3, ey + 0.3, ex + 0.3, ey - 0.3], 0.15, line);
      break;
    }
    case 'glow': {
      const glow = rc.tone(rc.look.palette.eye ?? P.dawn);
      g.fillStyle = kit.alpha(glow, 0.3);
      g.beginPath();
      g.arc(cx, cy, 0.62 * R, 0, TAU);
      g.fill();
      g.fillStyle = rc.tone(P.ink);
      g.beginPath();
      g.ellipse(cx, cy, 0.42 * R, (narrow ? 0.26 : 0.4) * R, h.rot, 0, TAU);
      g.fill();
      g.fillStyle = glow;
      g.beginPath();
      g.ellipse(cx, cy, 0.33 * R, (narrow ? 0.17 : 0.31) * R, h.rot, 0, TAU);
      g.fill();
      break;
    }
    case 'sleepy': {
      white(0.38, 0.36);
      dot(0.04, 0.14, 0.15, pupil);
      lid(narrow ? -0.16 : 0.0, narrow ? 0.12 : 0.04, 0.16);
      break;
    }
  }
}

// ── 꼬리 ──────────────────────────────────────────────────────────

/** 호를 그리며 휘는 가운데 선 */
function arcLine(x: number, y: number, a0: number, turn: number, len: number, n = 8): number[] {
  const out = [x, y];
  let px = x;
  let py = y;
  for (let k = 0; k < n; k++) {
    const a = a0 + turn * ((k + 0.5) / n) ** 1.15;
    px += (len / n) * Math.cos(a);
    py += (len / n) * Math.sin(a);
    out.push(px, py);
  }
  return out;
}

/**
 * 꼬리. (x, y) = 꽁지, ang = 꼬리가 뻗는 방향(화면 각도, 왼쪽 위가 보통), s = 크기 배율.
 * 몸보다 먼저 그려서 뿌리가 몸에 묻힌다.
 */
export function tail(rc: Rc, x: number, y: number, ang: number, s: number, style: TailStyle = rc.r.tail): void {
  const { g, col, w, pose } = rc;
  const a = ang + pose.tail;
  switch (style) {
    case 'none':
      return;
    case 'stub': {
      const parts: Part[] = [];
      for (let i = 0; i < 3; i++) {
        const fa = a + (i - 1) * 0.42;
        parts.push({ path: kit.feather(x, y, 0.17 * s * (i === 1 ? 1.15 : 1), 0.085 * s, fa, 0), fill: i === 1 ? col.tail : col.tailShade });
      }
      kit.group(g, parts, w, col.outline);
      return;
    }
    case 'fan': {
      const parts: Part[] = [];
      const order = [0, 4, 1, 3, 2];
      for (const i of order) {
        const fa = a + (i - 2) * 0.3;
        const len = 0.35 * s * (1 - 0.1 * Math.abs(i - 2));
        parts.push({ path: kit.feather(x, y, len, 0.1 * s, fa, (i - 2) * -0.12), fill: i % 2 ? col.tailShade : col.tail });
      }
      kit.group(g, parts, w, col.outline);
      return;
    }
    case 'sickle': {
      // 낫처럼 휘어 넘어가는 긴 깃 넷 + 밑동을 덮는 짧은 깃 둘
      const parts: Part[] = [];
      for (let i = 3; i >= 0; i--) {
        const line = arcLine(x, y, a + 0.5 - i * 0.3, -(1.45 + i * 0.4), 0.78 * s * (1 - 0.12 * i));
        parts.push({
          path: kit.ribbon(line, 0.15 * s, 0.05 * s, { profile: 'swell', seed: rc.seed + i * 7, wobble: 0.14 }),
          fill: i % 2 ? col.tailShade : col.tail,
        });
      }
      parts.push({ path: kit.feather(x, y, 0.24 * s, 0.12 * s, a - 0.75, 0.2), fill: col.tailShade });
      parts.push({ path: kit.feather(x, y, 0.2 * s, 0.11 * s, a - 1.15, 0.2), fill: col.tail });
      kit.group(g, parts, w, col.outline);
      return;
    }
    case 'long': {
      // 땅에 끌리는 긴꼬리. 물결친다
      const parts: Part[] = [];
      for (let i = 2; i >= 0; i--) {
        const len = (1.05 - i * 0.16) * s;
        const line: number[] = [];
        const fall = -y - 0.035 - i * 0.03;
        for (let k = 0; k <= 10; k++) {
          const u = k / 10;
          const rise = Math.sin(Math.min(1, u * 3.2) * Math.PI) * 0.1 * s * Math.sin(-a);
          const wave = Math.sin(u * 7.5 - pose.t * 5 + i * 1.3) * 0.03 * s * u;
          line.push(x - len * u * (0.85 + 0.15 * u), y - rise + fall * (u < 0.45 ? (u / 0.45) ** 1.6 : 1) + wave);
        }
        parts.push({
          path: kit.ribbon(line, 0.1 * s, 0.025 * s, { profile: 'swell', seed: rc.seed + i * 5, wobble: 0.15 }),
          fill: i === 1 ? col.tailShade : col.tail,
        });
      }
      kit.group(g, parts, w, col.outline);
      return;
    }
    case 'flame': {
      const parts: Part[] = [];
      const hot = rc.tone(kit.mix(rc.look.palette.tail ?? P.persimmon, P.dawnHot, 0.6));
      for (let i = 0; i < 4; i++) {
        const fa = a + (i - 1.5) * 0.36;
        const len = 0.42 * s * (i === 1 || i === 2 ? 1.2 : 0.85) * (1 + 0.1 * Math.sin(pose.t * 12 + i * 2.1));
        const line: number[] = [];
        for (let k = 0; k <= 6; k++) {
          const u = k / 6;
          const wave = Math.sin(pose.t * 11 + i * 1.7 + u * 4) * 0.05 * s * u;
          line.push(x + Math.cos(fa) * len * u - Math.sin(fa) * wave, y + Math.sin(fa) * len * u + Math.cos(fa) * wave);
        }
        parts.push({ path: kit.ribbon(line, 0.15 * s, 0.01 * s, { profile: 'press', seed: rc.seed + i, wobble: 0.1 }), fill: col.tail });
      }
      kit.group(g, parts, w * 0.9, col.outline);
      // 속불: 가운데 두 혀만 밝게
      for (let i = 1; i < 3; i++) {
        const fa = a + (i - 1.5) * 0.36;
        const len = 0.27 * s * (1 + 0.12 * Math.sin(pose.t * 13 + i * 2.4));
        const line = [x, y, x + Math.cos(fa) * len * 0.5, y + Math.sin(fa) * len * 0.5, x + Math.cos(fa) * len, y + Math.sin(fa) * len];
        g.fillStyle = hot;
        g.fill(kit.ribbon(line, 0.08 * s, 0.005 * s, { profile: 'press', seed: rc.seed + 40 + i, wobble: 0.1 }));
      }
      return;
    }
    case 'bone': {
      // 꼬리뼈 마디 넷
      const bone = rc.tone(rc.look.palette.tail ?? P.bone);
      const line = arcLine(x, y, a, -0.5, 0.34 * s, 4);
      kit.cased(g, line, 0.035 * s, bone, w * 0.8, col.outline, true);
      const parts: Part[] = [];
      for (let k = 1; k <= 4; k++) {
        const px = line[k * 2]!;
        const py = line[k * 2 + 1]!;
        const size = (0.052 - k * 0.007) * s;
        parts.push({ path: kit.circle(px, py, size), fill: bone });
        // 가시 돌기
        const na = a - 0.5 * (k / 4) - Math.PI / 2;
        parts.push({
          path: kit.poly([px - size * 0.6, py, px + Math.cos(na) * size * 2.6, py + Math.sin(na) * size * 2.6, px + size * 0.6, py]),
          fill: bone,
        });
      }
      kit.group(g, parts, w * 0.8, col.outline);
      return;
    }
  }
}

// ── 다리 ──────────────────────────────────────────────────────────
export interface LegSpec {
  /** 엉덩이 관절 자리(서 있을 때) */
  hipX: number;
  hipY: number;
  /** 허벅지·정강이 길이 */
  l1: number;
  l2: number;
  thick: number;
  /** 발가락 길이 */
  toe: number;
  /** 보폭(반) */
  stride: number;
  /** 발 드는 높이 */
  lift: number;
  /** 허벅지 살(0 = 깃에 묻혀 안 보임) */
  thigh: number;
}

export interface LegPose {
  hipX: number;
  hipY: number;
  ankleX: number;
  ankleY: number;
  footX: number;
  footY: number;
  /** 발이 뜬 정도 0..1 (발가락이 처진다) */
  air: number;
}

/** 걸음 위상 q 에서 발의 자리. [x, y(위가 음수), 뜬 정도] */
function footAt(q: number, stride: number, lift: number): [number, number, number] {
  const u = q - Math.floor(q);
  if (u < 0.55) return [stride * (1 - (2 * u) / 0.55), 0, 0];
  const s = (u - 0.55) / 0.45;
  const e = s * s * (3 - 2 * s);
  const air = Math.sin(s * Math.PI);
  return [stride * (-1 + 2 * e), -lift * air, air];
}

/**
 * 두 다리의 자세를 푼다. which 0 = 가까운 다리, 1 = 먼 다리.
 * (hx, hy) = 지금 엉덩이 관절 자리(몸이 움직인 만큼 옮겨진 값).
 */
export function solveLeg(rc: Rc, spec: LegSpec, which: 0 | 1, hx: number, hy: number): LegPose {
  const { pose } = rc;
  const side = which === 0 ? 1 : -1;
  const baseX = spec.hipX + side * (0.04 + pose.splay * 0.09) + (which === 1 ? -0.012 : 0);
  let fx = baseX;
  let fy = 0;
  let air = 0;
  if (pose.walk >= 0) {
    const [dx, dy, lifted] = footAt(pose.walk + (which === 0 ? 0 : 0.5), spec.stride * pose.stride, spec.lift);
    fx = spec.hipX + side * 0.012 + dx;
    fy = dy;
    air = lifted;
  }
  if (pose.tuck > 0) {
    // 접어 올린 다리: 엉덩이 뒤 아래로 모은다
    const tx = hx - 0.07 - side * 0.02;
    const ty = hy + (spec.l1 + spec.l2) * 0.52;
    fx = lerp(fx, tx, pose.tuck);
    fy = lerp(fy, ty, pose.tuck);
    air = Math.max(air, pose.tuck);
  }
  // 무릎(뒤로 꺾이는 발목 관절)을 푼다
  let dx = fx - hx;
  let dy = fy - hy;
  let d = Math.hypot(dx, dy);
  const max = (spec.l1 + spec.l2) * 0.995;
  const min = Math.abs(spec.l1 - spec.l2) + 0.01;
  if (d > max) {
    // 닿지 않으면 발이 들린다
    fx = hx + (dx / d) * max;
    fy = hy + (dy / d) * max;
    dx = fx - hx;
    dy = fy - hy;
    d = max;
  } else if (d < min) {
    d = min;
  }
  const ux = dx / (d || 1);
  const uy = dy / (d || 1);
  const along = (spec.l1 * spec.l1 - spec.l2 * spec.l2 + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, spec.l1 * spec.l1 - along * along));
  return {
    hipX: hx,
    hipY: hy,
    ankleX: hx + ux * along - uy * off,
    ankleY: hy + uy * along + ux * off,
    footX: fx,
    footY: fy,
    air,
  };
}

/** 발가락까지의 다리 한 짝. far = 먼 쪽(어둡게) */
export function leg(rc: Rc, spec: LegSpec, lp: LegPose, far: boolean, thighFill?: string): void {
  const { g, col, w } = rc;
  const color = far ? col.legFar : col.leg;
  const shank = new Path2D();
  shank.moveTo(lp.hipX, lp.hipY);
  shank.lineTo(lp.ankleX, lp.ankleY);
  shank.lineTo(lp.footX, lp.footY);
  // 발가락: 앞으로 셋, 뒤로 하나. 끝이 뾰족하다. 발이 뜨면 아래로 처진다
  const droop = lp.air * 0.75;
  const spread: [number, number][] = [
    [-0.42 + droop, 0.82],
    [0.05 + droop, 1.12],
    [0.5 + droop, 0.8],
    [Math.PI - 0.3 - droop * 0.4, 0.5],
  ];
  const toes: Path2D[] = [];
  for (const [a, k] of spread) {
    const len = spec.toe * k;
    toes.push(kit.limb(lp.footX, lp.footY, spec.thick * 0.5, lp.footX + Math.cos(a) * len, lp.footY + Math.sin(a) * len, spec.thick * 0.17));
  }
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  // 먹을 먼저 한꺼번에 깔아야 발목에 금이 생기지 않는다
  g.strokeStyle = col.outline;
  g.lineWidth = spec.thick + w * 1.5;
  g.stroke(shank);
  g.lineWidth = w * 1.5;
  for (const toe of toes) g.stroke(toe);
  g.fillStyle = color;
  for (const toe of toes) g.fill(toe);
  g.strokeStyle = color;
  g.lineWidth = spec.thick;
  g.stroke(shank);
  g.restore();
  if (spec.thigh > 0 && thighFill) {
    // 허벅지: 몸에 묻힌 엉덩이에서 발목으로 가늘어지는 살
    const r0 = (0.055 + 0.045 * spec.thigh) * Math.sqrt(spec.l1 / 0.16);
    const kx = lerp(lp.hipX, lp.ankleX, 0.86);
    const ky = lerp(lp.hipY, lp.ankleY, 0.86);
    const path = kit.limb(lp.hipX, lp.hipY - r0 * 0.45, r0, kx, ky, spec.thick * 0.62);
    kit.group(g, [{ path, fill: thighFill, shade: far ? undefined : col.shade, shadeDx: 0.022, shadeDy: -0.03 }], w, col.outline);
  }
}

// ── 날개 ──────────────────────────────────────────────────────────
const WING_FOLDED = [-0.1, 0.02, 0.1, -0.46, 0.5, -0.52, 0.84, -0.3, 1.02, 0.08, 0.76, 0.42, 0.4, 0.56, 0.08, 0.42];
const WING_SPREAD = [
  -0.08, -0.2, 0.36, -0.5, 0.78, -0.42, 1.08, -0.12, 0.92, 0.14, 1.0, 0.56, 0.72, 0.4, 0.76, 0.86, 0.5, 0.58, 0.46, 1.0,
  0.24, 0.62, 0.0, 0.5,
];

export interface WingGeo {
  x: number;
  y: number;
  /** 접었을 때 날개 끝이 향하는 방향(화면 각도. 보통 왼쪽 = π) */
  ang: number;
  len: number;
  wid: number;
}

/** 가까운 날개의 테두리 점들(덧그림이 날개까지 덮을 때). wingNear 와 같은 모양이다 */
export function wingOutline(wg: WingGeo, raise: number): number[] {
  const a = wingAngle(wg, raise);
  if (raise >= 0.3) return kit.place(WING_SPREAD, wg.x, wg.y, a, wg.len * (1 + 0.5 * raise), -wg.wid * 1.4);
  const lenK = raise < 0 ? 1 + 0.1 * -raise : 1 + 0.5 * raise;
  return kit.place(WING_FOLDED, wg.x, wg.y, a, wg.len * lenK, -wg.wid);
}

/** 날개를 든 만큼 돌아간 각도 */
export function wingAngle(wg: { ang: number }, raise: number): number {
  return raise >= 0 ? wg.ang + raise * 1.75 : wg.ang + raise * 0.9;
}

/** 편 날개(먼 쪽). 몸보다 먼저 그린다 */
export function wingFar(rc: Rc, wg: WingGeo): void {
  const { g, col, w, pose } = rc;
  if (pose.wing < 0.3) return;
  const raise = pose.wing;
  const a = wingAngle(wg, raise) + 0.28;
  const len = wg.len * (1 + 0.5 * raise) * 0.92;
  const pts = kit.place(WING_SPREAD, wg.x + 0.03, wg.y - 0.01, a, len, -wg.wid * 1.3);
  kit.group(g, [{ path: kit.blob(pts, 0.32), fill: col.wingShade }], w, col.outline);
}

/** 가까운 날개. 몸 위에 그린다 */
export function wingNear(rc: Rc, wg: WingGeo, pattern?: (path: Path2D) => void): void {
  const { g, col, w, pose } = rc;
  const raise = pose.wing;
  const a = wingAngle(wg, raise);
  if (raise >= 0.3) {
    const len = wg.len * (1 + 0.5 * raise);
    // 접힌 날개와 달리 아래(뒤)쪽으로 깃끝이 갈라진다
    const pts = kit.place(WING_SPREAD, wg.x, wg.y, a, len, -wg.wid * 1.4);
    const path = kit.blob(pts, 0.32);
    kit.group(g, [{ path, fill: col.wing, shade: col.wingShade, shadeDx: -0.03, shadeDy: -0.03 }], w, col.outline);
    pattern?.(path);
    return;
  }
  // 접은 날개: 테두리를 다 두르지 않고 아래 가장자리만 먹으로 긋는다
  const lenK = raise < 0 ? 1 + 0.1 * -raise : 1 + 0.5 * raise;
  const pts = kit.place(WING_FOLDED, wg.x, wg.y, a, wg.len * lenK, -wg.wid);
  const path = kit.blob(pts, 0.5);
  g.fillStyle = col.wing;
  g.fill(path);
  pattern?.(path);
  const edge = kit.place([0.02, 0.36, 0.4, 0.58, 0.78, 0.44, 1.03, 0.06, 0.86, -0.26], wg.x, wg.y, a, wg.len * lenK, -wg.wid);
  kit.stroke(g, edge, w * 1.35, w * 0.4, { color: col.outline, seed: rc.seed + 31, profile: 'press' });
  // 깃 금 두 줄
  const t1 = kit.place([0.5, 0.18, 0.8, 0.22], wg.x, wg.y, a, wg.len * lenK, -wg.wid);
  const t2 = kit.place([0.42, -0.06, 0.74, -0.04], wg.x, wg.y, a, wg.len * lenK, -wg.wid);
  kit.stroke(g, t1, w * 0.8, w * 0.25, { color: col.outline, seed: rc.seed + 32, smooth: false });
  kit.stroke(g, t2, w * 0.7, w * 0.2, { color: col.outline, seed: rc.seed + 33, smooth: false });
}

// ── 흙 ────────────────────────────────────────────────────────────

/** 땅을 뚫고 나오거나 파고들 때의 흙무더기와 튀는 흙덩이. 발 자리(원점)에 그린다 */
export function dirt(rc: Rc, amount: number, width: number): void {
  if (amount <= 0.01) return;
  const { g, w, pose } = rc;
  const earth = rc.tone('#6b4a2c');
  const earthLit = rc.tone('#94683a');
  const k = clamp01(amount);
  const half = width * (0.55 + 0.25 * k);
  // 무더기: 낮은 덩어리 셋
  const parts: Part[] = [];
  const lumps: [number, number, number][] = [
    [-half * 0.55, half * 0.42, 0.07 + 0.05 * k],
    [half * 0.5, half * 0.46, 0.06 + 0.06 * k],
    [0, half * 0.62, 0.05 + 0.04 * k],
  ];
  for (const [lx, lw, lh] of lumps) {
    parts.push({
      path: kit.blob([lx - lw, 0.02, lx - lw * 0.6, -lh * 0.8, lx, -lh, lx + lw * 0.62, -lh * 0.72, lx + lw, 0.02, lx, 0.045], 0.5),
      fill: earth,
      shade: earthLit,
      shadeDx: 0.012,
      shadeDy: 0.022,
    });
  }
  kit.group(g, parts, w * 0.9, rc.tone(P.ink));
  // 튀는 흙덩이: 시간에 따라 포물선
  const n = 7;
  const fly = pose.anim === 'spawn' ? clamp01(pose.t / 0.42) : (pose.t * 2.6) % 1;
  for (let i = 0; i < n; i++) {
    const dir = (kit.hash2(i, rc.seed + 77) - 0.5) * 2;
    const speed = 0.5 + kit.hash2(i, rc.seed + 78) * 0.6;
    const delay = pose.anim === 'spawn' ? 0 : kit.hash2(i, rc.seed + 79) * 0.6;
    const u = pose.anim === 'spawn' ? fly : (fly + delay) % 1;
    if (pose.anim === 'spawn' && u >= 1) continue;
    const px = dir * half * (0.4 + 1.3 * u);
    const py = -(speed * 0.9 * u - 1.25 * u * u) * (0.4 + 0.5 * k);
    if (py > 0.02) continue;
    const size = (0.022 + 0.022 * kit.hash2(i, rc.seed + 80)) * (0.6 + 0.4 * k);
    g.fillStyle = rc.tone(P.ink);
    g.beginPath();
    g.arc(px, py, size + w * 0.6, 0, TAU);
    g.fill();
    g.fillStyle = i % 2 ? earth : earthLit;
    g.beginPath();
    g.arc(px, py, size, 0, TAU);
    g.fill();
  }
}
