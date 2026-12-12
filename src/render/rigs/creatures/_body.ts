/**
 * 밤손님 리그가 함께 쓰는 것: 자세 풀이(Mo), 통·다리·눈·끈.
 *
 * 좌표는 월드 단위 그대로다(닭 리그처럼 size = 1 로 줄이지 않는다) — 밤손님은 키가 24~34 로 비슷하다.
 * 몸은 "몸 좌표"에서 그린다: enter() 가 피격 찌그러짐·회피 늘어짐·쓰러짐을 한 번에 건다.
 * 연장을 쥔 손만은 렌더러가 아는 자리(rig.hand)에 있어야 하므로 handIn() 으로 그 자리를 몸 좌표로 되돌려 받는다.
 */
import type { CreaturePose } from '../../look';
import { P } from '../../palette';
import type { G } from '../api';
import type { DrawKit, Part, Pts } from '../kit';

export const TAU = Math.PI * 2;
/** 키 30 안팎인 몸의 먹선 굵기 */
export const INK_W = 1.65;

export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export type EyeMood = 'open' | 'blink' | 'wince' | 'out';

/** 쓰러지는 법. flip = 배를 드러내고 뒤집힌다(네발짐승), topple = 뒤로 벌렁 눕는다(서 있는 몸) */
export type Lie = { kind: 'flip'; top: number } | { kind: 'topple'; h: number; back: number };

export interface MotionSpec {
  /** 달리기 한 바퀴/초 (move = 1 일 때) */
  freq: number;
  lie: Lie;
  hand: { x: number; y: number };
  /** 눈 깜빡임이 서로 어긋나게 */
  seed?: number;
  /** 찌그러짐·늘어짐 배율(묵직한 몸은 덜 찌그러진다). 기본 1 */
  soft?: number;
}

/** 한 프레임의 자세를 푼 것 */
export interface Mo {
  t: number;
  /** 달리기 세기 0..1 */
  run: number;
  /** 달리기 위상(rad) */
  ph: number;
  /** 숨 -1..1 */
  breath: number;
  /** 회피 늘어짐 0..1 (회피 한가운데서 가장 크다) */
  dash: number;
  /** 피격 0..1 */
  hurt: number;
  recoil: number;
  downed: boolean;
  /** 조준이 위(-1)·아래(+1)로 기운 정도 */
  tilt: number;
  mood: EyeMood;
  // 몸 좌표 → 리그 좌표
  sx: number;
  sy: number;
  rot: number;
  tx: number;
  ty: number;
  hand: { x: number; y: number };
}

export function motion(pose: CreaturePose, spec: MotionSpec): Mo {
  const t = pose.t;
  const downed = pose.downed;
  const soft = spec.soft ?? 1;
  const run = downed ? 0 : clamp01(pose.move);
  const dp = clamp01(pose.dash);
  // 시작하자마자 늘어나고 끝에서 스르르 돌아온다
  const dash = downed || dp <= 0 ? 0 : Math.sin(Math.PI * Math.pow(dp, 0.6));
  const h = clamp01(pose.hurt);
  const hurt = downed ? 0 : h * h * (3 - 2 * h);
  const recoil = downed ? 0 : clamp01(pose.recoil);
  const breath = Math.sin(t * 2.3 + (spec.seed ?? 0));
  const bt = (t * 0.31 + (spec.seed ?? 0) * 0.173) % 1;
  const blink = bt < 0.035 || (bt > 0.09 && bt < 0.12);

  let sx = 1;
  let sy = 1;
  let rot = 0;
  let tx = 0;
  let ty = 0;
  if (downed) {
    const sigh = 1 + 0.025 * Math.sin(t * 1.7);
    if (spec.lie.kind === 'flip') {
      sy = -sigh;
      ty = -spec.lie.top;
    } else {
      rot = -Math.PI / 2;
      tx = spec.lie.h * 0.5;
      ty = -spec.lie.back;
      sx = sigh;
    }
  } else {
    sx = (1 + 0.16 * hurt * soft) * (1 + 0.26 * dash * soft);
    sy = (1 - 0.2 * hurt * soft) * (1 - 0.18 * dash * soft);
    rot = -0.1 * hurt - 0.05 * recoil;
    tx = -1.6 * hurt - 0.9 * recoil;
    ty = -1.5 * dash;
  }
  return {
    t,
    run,
    ph: t * spec.freq * TAU,
    breath,
    dash,
    hurt,
    recoil,
    downed,
    tilt: downed ? 0 : Math.sin(pose.aim),
    mood: downed ? 'out' : h > 0.3 ? 'wince' : blink ? 'blink' : 'open',
    sx,
    sy,
    rot,
    tx,
    ty,
    hand: spec.hand,
  };
}

/** 몸 좌표로 들어간다. g.restore() 로 나온다 */
export function enter(g: G, m: Mo): void {
  g.save();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.translate(m.tx, m.ty);
  if (m.rot !== 0) g.rotate(m.rot);
  g.scale(m.sx, m.sy);
}

/** 리그 좌표의 점을 몸 좌표로 */
export function toBody(m: Mo, x: number, y: number): [number, number] {
  const dx = x - m.tx;
  const dy = y - m.ty;
  const c = Math.cos(m.rot);
  const s = Math.sin(m.rot);
  return [(dx * c + dy * s) / m.sx, (-dx * s + dy * c) / m.sy];
}

/** 연장을 쥔 손의 자리(몸 좌표). 쓰러졌을 때는 rest(늘어진 자리)를 돌려준다 */
export function handIn(m: Mo, restX: number, restY: number): [number, number] {
  return m.downed ? [restX, restY] : toBody(m, m.hand.x, m.hand.y);
}

/** 한 걸음: 발이 뜬 동안 앞으로 가고, 땅에 닿은 동안 뒤로 민다. [dx, dy] */
export function step(ph: number, stride: number, lift: number): [number, number] {
  const s = Math.sin(ph);
  return [-Math.cos(ph) * stride, s > 0 ? -s * lift : 0];
}

/**
 * 가운데 선을 따라 굵기가 변하는 통(몸통·꼬리·목·팔). rad(u) = 선의 u(0..1) 자리에서의 반지름.
 * 가장자리를 부드러운 곡선으로 이으므로 크게 키워도 각지지 않는다.
 */
export function tube(kit: DrawKit, pts: Pts, rad: (u: number) => number, per = 4): Path2D {
  const line = pts.length > 4 ? kit.sample(pts, false, per) : pts;
  const n = line.length >> 1;
  if (n < 2) return kit.circle(line[0] ?? 0, line[1] ?? 0, rad(0));
  const acc = new Array<number>(n);
  acc[0] = 0;
  for (let i = 1; i < n; i++) acc[i] = acc[i - 1]! + Math.hypot(line[i * 2]! - line[i * 2 - 2]!, line[i * 2 + 1]! - line[i * 2 - 1]!);
  const total = acc[n - 1]! || 1;
  const left: number[] = [];
  const right: number[] = [];
  let t0x = 1;
  let t0y = 0;
  let t1x = 1;
  let t1y = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    let dx = line[b * 2]! - line[a * 2]!;
    let dy = line[b * 2 + 1]! - line[a * 2 + 1]!;
    const dl = Math.hypot(dx, dy) || 1;
    dx /= dl;
    dy /= dl;
    if (i === 0) {
      t0x = dx;
      t0y = dy;
    }
    if (i === n - 1) {
      t1x = dx;
      t1y = dy;
    }
    const r = Math.max(0, rad(acc[i]! / total));
    left.push(line[i * 2]! - dy * r, line[i * 2 + 1]! + dx * r);
    right.push(line[i * 2]! + dy * r, line[i * 2 + 1]! - dx * r);
  }
  const out: number[] = [];
  const r0 = Math.max(0, rad(0));
  const r1 = Math.max(0, rad(1));
  out.push(line[0]! - t0x * r0 * 0.9, line[1]! - t0y * r0 * 0.9);
  for (let i = 0; i < n; i++) out.push(left[i * 2]!, left[i * 2 + 1]!);
  out.push(line[n * 2 - 2]! + t1x * r1 * 0.9, line[n * 2 - 1]! + t1y * r1 * 0.9);
  for (let i = n - 1; i >= 0; i--) out.push(right[i * 2]!, right[i * 2 + 1]!);
  return kit.blob(out, 0.5);
}

/** 다리 하나: 엉덩이에서 발목까지의 막대 + 앞으로 뻗은 발. foot = 발 길이(0 이면 발 없음) */
export function leg(kit: DrawKit, hx: number, hy: number, r0: number, fx: number, fy: number, r1: number, foot = 0): Path2D {
  const p = new Path2D();
  p.addPath(kit.limb(hx, hy, r0, fx, fy - r1, r1));
  if (foot > 0) p.addPath(kit.ellipse(fx + foot * 0.42, fy - r1 * 0.78, foot, r1 * 0.82));
  return p;
}

/** 뒤로 날리는 끈(머리띠 꼬리, 보따리 매듭). 뿌리 (x, y) 에서 ang 방향으로 len. 달릴수록 눕고 떨린다 */
export function streamer(kit: DrawKit, x: number, y: number, len: number, ang: number, m: Mo, phase: number, w0: number, w1 = w0 * 0.5): Path2D {
  // 가만있으면 늘어지고, 달리면 뒤로 눕는다
  const a = lerp(ang, Math.PI, 0.55 * m.run + 0.35 * m.dash);
  const wave = 0.5 + 1.1 * m.run + 1.4 * m.dash;
  const rate = 3 + 9 * m.run;
  const pts: number[] = [];
  const n = 4;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const sway = Math.sin(m.t * rate - u * 3.2 + phase) * wave * u;
    const px = x + Math.cos(a) * len * u - Math.sin(a) * sway;
    const py = y + Math.sin(a) * len * u + Math.cos(a) * sway;
    pts.push(px, py);
  }
  return tube(kit, pts, (u) => lerp(w0, w1, u), 3);
}

/** 꼬리처럼 마디마다 뒤따라 흔들리는 선의 점들. base 각도에서 시작해 마디마다 curl 만큼 휜다 */
export function chain(x: number, y: number, n: number, seg: number, base: number, curl: number, sway: (i: number) => number): number[] {
  const pts: number[] = [x, y];
  let a = base;
  let px = x;
  let py = y;
  for (let i = 1; i <= n; i++) {
    a += curl + sway(i);
    px += Math.cos(a) * seg;
    py += Math.sin(a) * seg;
    pts.push(px, py);
  }
  return pts;
}

/** 눈동자 하나: 먹 점에 흰 빛 한 점 */
export function dotEye(g: G, x: number, y: number, r: number, color: string = P.ink, glint: string | null = P.white): void {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  if (glint) {
    g.fillStyle = glint;
    g.beginPath();
    g.arc(x + r * 0.34, y - r * 0.38, r * 0.36, 0, TAU);
    g.fill();
  }
}

/** 뜨지 않은 눈: 깜빡임(짧은 호) · 찡그림(>) · 뻗음(×) */
export function eyeMark(g: G, kit: DrawKit, x: number, y: number, r: number, mood: Exclude<EyeMood, 'open'>, color: string = P.ink): void {
  const w = Math.max(0.9, r * 0.62);
  const o = { color, smooth: false, profile: 'even' as const, wobble: 0 };
  if (mood === 'blink') {
    kit.stroke(g, [x - r, y - r * 0.1, x, y + r * 0.35, x + r, y - r * 0.1], w, w, { ...o, smooth: true });
  } else if (mood === 'wince') {
    kit.stroke(g, [x - r, y - r * 0.9, x + r * 0.8, y, x - r, y + r * 0.9], w, w, o);
  } else {
    kit.stroke(g, [x - r, y - r, x + r, y + r], w, w, o);
    kit.stroke(g, [x - r, y + r, x + r, y - r], w, w, o);
  }
}

/** 연장을 쥔 팔: 어깨에서 손까지. 손은 둥근 주먹 하나 */
export function arm(g: G, kit: DrawKit, sx: number, sy: number, hx: number, hy: number, r0: number, r1: number, fill: string, paw: string = fill, weight = INK_W * 0.85): void {
  const parts: Part[] = [
    { path: kit.limb(sx, sy, r0, hx, hy, r1), fill },
    { path: kit.circle(hx, hy, r1 * 1.18), fill: paw },
  ];
  kit.group(g, parts, weight);
}

/**
 * 회피의 바람 자국. 어느 쪽으로 피하는지는 리그가 모르므로(조준 쪽을 볼 뿐이다) 몸 앞뒤로 똑같이 긋는다.
 * 방향은 렌더러가 남기는 잔상이 알려 준다.
 */
export function gust(g: G, kit: DrawKit, m: Mo, y0: number, y1: number, half: number, color: string): void {
  if (m.dash < 0.08) return;
  const k = m.dash;
  for (let i = 0; i < 3; i++) {
    const y = lerp(y0, y1, (i + 0.5) / 3);
    const off = (i % 2 ? 0.7 : 1) * half;
    const len = (4 + 3 * ((i * 7) % 3)) * k;
    const o = { color, smooth: false, profile: 'swell' as const, seed: 11 + i, wobble: 0.2 };
    kit.stroke(g, [-off - len, y, -off + 1, y], 1.3, 1.3, o);
    kit.stroke(g, [off - 1, y + 1.2, off + len, y + 1.2], 1.3, 1.3, o);
  }
}

/** 먹으로 긋는 짧은 획(입, 눈썹, 줄무늬). 기본은 붓끝이 빠지는 획 */
export function ink(g: G, kit: DrawKit, pts: Pts, w0: number, w1: number = w0 * 0.4, color: string = P.ink, seed = 3): void {
  kit.stroke(g, pts, w0, w1, { color, seed, wobble: 0.25, smooth: pts.length > 4 });
}

/** 가운데가 도톰한 획(호랑이 줄무늬, 고리 무늬) */
export function bar(g: G, kit: DrawKit, pts: Pts, w: number, color: string = P.ink, seed = 5): void {
  kit.stroke(g, pts, w, w, { color, seed, wobble: 0.3, profile: 'swell', smooth: pts.length > 4 });
}

/** path 안에 타원 점들을 찍는다. list = [x, y, rx, ry, rot, …] */
export function spots(g: G, kit: DrawKit, path: Path2D, list: readonly number[], color: string): void {
  kit.clipped(g, path, () => {
    g.fillStyle = color;
    for (let i = 0; i + 4 < list.length; i += 5) g.fill(kit.ellipse(list[i]!, list[i + 1]!, list[i + 2]!, list[i + 3]!, list[i + 4]!));
  });
}
