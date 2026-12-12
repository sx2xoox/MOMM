/**
 * 흰닭 덧그림 — 사경, 계림의 흰 닭(docs/plan/bosses.md 8장).
 *
 *  under  발밑에서 도는 깃 여덟 장 가운데 뒤로 돈 것, 바람에 한쪽으로 나부끼는 긴 꼬리깃, 펼친 먼 날개.
 *  over   발밑 깃의 앞쪽. 전조(windup) 때 가까운 날개를 앞으로 펴 몸을 가린다. 울 때(crow) 목을 젖히고
 *         게이지만큼 발밑 깃이 몸을 감고 위로 솟구친다. 미끄러짐(stun) 때 깃이 다 축 처진다.
 *  단계 1 꼬리깃이 헝클어져 한 번 꼬이고, 볏이 앞으로 기운다.
 *  단계 2 깃이 반쯤 빠져 살갗이 드러났다(깃보라가 제 깃이다). 꼬리깃은 한 가닥만 남았다.
 *  쓰러지면(엔진의 표시 'down') 빠진 깃이 몸 밑에 무더기로 쌓이고 그 위에 눕는다.
 *
 * 이 파일은 이 덧그림 묶음(흰닭 · 오골 · 계룡 · 가짜 봉황 · 첫닭 · 어미)이 함께 쓰는 날개 · 깃 도우미도 내보낸다.
 */
import { bossLookMark } from '@/sim/boss';
import type { ChickenLook, ChickenPose } from '../../look';
import { P } from '../../palette';
import type { BossOverlayRig, G } from '../api';
import type { HeadGeo } from '../chicken/rc';
import { kit as baseKit } from '../kit';
import type { DrawKit, Part } from '../kit';
import type { BodyFrame, OverlayReach } from './saebyeokjabi';
import { TAU, bodyFrame, clamp01, flat, headPathOf, headPts, hullPathOf, lerp, onBody, onGround, outside, phaseOf, smooth } from './saebyeokjabi';

// ═══════════════════════════════════════════════════════════════════
// 덧그림 묶음 공용: 편 날개, 깃 하나, 몸 좌표 → 땅 좌표
// ═══════════════════════════════════════════════════════════════════

export interface FanWing {
  /** 어깨(뿌리) */
  x: number;
  y: number;
  /** 날개 끝이 향하는 쪽(화면 각도, 양수 = 시계 방향) */
  ang: number;
  /** 뿌리에서 날개 끝까지 */
  len: number;
  /** 깃끝이 늘어지는 쪽: 1 = ang 에서 시계 방향, -1 = 반시계 */
  side: 1 | -1;
  /** 0..1 깃끝이 부채처럼 벌어지는 정도 */
  spread: number;
  /** 첫째깃 수(기본 6) */
  n?: number;
  /** 덮깃 */
  fill: string;
  /** 첫째깃(번갈아 칠한다) */
  quill: string;
  quillAlt: string;
  ink: string;
  /** 먹선 굵기 */
  w: number;
  seed: number;
  /** 깃 길이 배율(기본 1) */
  reach?: number;
}

/** 깃 하나하나가 보이게 편 날개. 겹친 깃을 먹 한 겹으로 묶어 실루엣 하나로 읽힌다. 덮깃 꼴을 돌려준다 */
export function fanWing(g: G, k: DrawKit, o: FanWing): Path2D {
  const n = Math.max(3, o.n ?? 6);
  const ca = Math.cos(o.ang);
  const sa = Math.sin(o.ang);
  // 깃끝이 늘어지는 쪽
  const nx = -sa * o.side;
  const ny = ca * o.side;
  const L = o.len;
  const at = (u: number, out: number): [number, number] => [o.x + ca * L * u + nx * L * out, o.y + sa * L * u + ny * L * out];
  const elbow = at(0.42, -0.05);
  const wrist = at(0.68, -0.02);
  const parts: Part[] = [];
  const reach = o.reach ?? 1;
  for (let i = n - 1; i >= 0; i--) {
    const u = i / (n - 1);
    const rx = lerp(wrist[0], elbow[0], u * 0.95);
    const ry = lerp(wrist[1], elbow[1], u * 0.95);
    const ang = o.ang + o.side * (0.1 + u * (0.45 + 0.85 * clamp01(o.spread)));
    const len = L * (0.36 - 0.07 * u) * (0.85 + 0.25 * clamp01(o.spread)) * reach;
    const wob = (k.hash2(i, o.seed) - 0.5) * 0.08;
    parts.push({
      path: k.feather(rx, ry, len, L * 0.105, ang + wob, -0.15 * o.side),
      fill: i % 2 ? o.quillAlt : o.quill,
    });
  }
  // 덮깃: 어깨에서 손목까지 앞 가장자리를 두르고, 깃 밑동을 덮는다
  const cov = k.blob(
    [
      o.x - ca * L * 0.04,
      o.y - sa * L * 0.04,
      elbow[0],
      elbow[1],
      wrist[0],
      wrist[1],
      ...at(0.74, 0.05),
      ...at(0.56, 0.17),
      ...at(0.3, 0.2),
      ...at(0.06, 0.13),
    ],
    0.5,
  );
  parts.push({ path: cov, fill: o.fill });
  k.group(g, parts, o.w, o.ink);
  // 덮깃 끝의 비늘 금 두 줄(깃이 겹친 자리)
  const arc1 = [...at(0.2, 0.15), ...at(0.42, 0.14), ...at(0.64, 0.06)];
  k.stroke(g, arc1, o.w * 0.8, o.w * 0.3, { color: o.ink, seed: o.seed + 5, wobble: 0.2 });
  return cov;
}

/** 깃 하나(먹 테두리, 그림자 면 하나). (x, y) = 가운데 */
export function looseFeather(g: G, k: DrawKit, x: number, y: number, len: number, ang: number, fill: string, ink: string, w: number, curl = 0.3): void {
  const path = k.feather(x - Math.cos(ang) * len * 0.5, y - Math.sin(ang) * len * 0.5, len, len * 0.34, ang, curl);
  k.group(g, [{ path, fill, shade: k.darken(fill, 0.22), shadeDx: 0, shadeDy: len * 0.12 }], w, ink);
}

/** 몸 좌표(onBody 안)의 점이 땅 좌표(onGround 안)로 어디인가: 흔들림 · 들림 · 기울기 · 늘임을 리그처럼 건다 */
export function toGround(f: BodyFrame, x: number, y: number): [number, number] {
  const p = f.p;
  let X = x * p.sx;
  let Y = y * p.sy;
  if (p.rot !== 0) {
    const c = Math.cos(p.rot);
    const s = Math.sin(p.rot);
    const nx = X * c - Y * s;
    Y = X * s + Y * c;
    X = nx;
  }
  Y += p.rootY;
  if (p.sink > 0.002) Y += p.sink * 1.12;
  return [X + p.shake, Y];
}

/** 몸 꼴과 머리 꼴을 한 패스로(둘을 합친 실루엣 안에서만 그릴 때) */
export function silhouetteOf(k: DrawKit, f: BodyFrame): Path2D {
  const p = new Path2D();
  p.addPath(hullPathOf(k, f));
  p.addPath(headPathOf(k, f));
  return p;
}

// ═══════════════════════════════════════════════════════════════════
// 흰닭
// ═══════════════════════════════════════════════════════════════════

const LAST_PHASE = 2;

const SNOW = P.white;
const SNOW_DIM = P.henWhite;
const SNOW_SHADE = P.paperShade;
/** 깃이 빠진 살갗: 흰 깃 밑의 불그레한 살 */
const SKIN = baseKit.mix(P.henWhite, P.comb, 0.16);
const SKIN_SHADE = baseKit.mix(P.henWhite, P.comb, 0.3);

/** 발밑 깃 고리 */
const RING = { x: -0.04, y: -0.01, rx: 0.6, ry: 0.14, n: 8 };

/** 고리를 따라 도는 바람 자국: 땅 위에 마른 붓으로 그은 호 둘. front = 앞쪽 반 */
function windArcs(g: G, k: DrawKit, f: BodyFrame, front: boolean): void {
  if (f.p.anim === 'stun') return;
  const t = f.t;
  const color = f.tone(baseKit.mix(P.ash, P.white, 0.35));
  for (let j = 0; j < 2; j++) {
    const a0 = j * Math.PI + 0.6 - t * 1.1;
    const pts: number[] = [];
    let any = false;
    for (let i = 0; i <= 8; i++) {
      const a = a0 + (i / 8) * 1.5;
      if (Math.sin(a) > 0 !== front) continue;
      any = true;
      pts.push(RING.x + Math.cos(a) * RING.rx * 1.08, RING.y + Math.sin(a) * RING.ry * 1.1);
    }
    if (any && pts.length >= 4) k.dry(g, pts, f.w * 1.4, { color, seed: f.seed + 30 + j, wobble: 0.2 });
  }
}

/** 깃 여덟 장. front = 앞쪽 반(몸 위에 그린다) */
function featherRing(g: G, k: DrawKit, f: BodyFrame, front: boolean): void {
  const anim = f.p.anim;
  const t = f.t;
  const crow = anim === 'crow' ? f.charge : 0;
  const limp = anim === 'stun' ? 1 : 0;
  const ink = f.tone(P.ink);
  for (let i = 0; i < RING.n; i++) {
    const slot = (i * TAU) / RING.n + 0.2;
    // 고리를 따라 도는 물결: 깃이 차례로 들렸다 앉는다(제자리에서 돈다)
    const wave = 0.5 + 0.5 * Math.sin(slot - t * 2.2);
    const a = slot + 0.12 * Math.sin(t * 0.7 + i * 1.3);
    // 울면 고리가 좁아지며 몸을 감고 위로 솟는다. 뒤의 깃일수록 높이
    const climb = crow * (0.25 + 1.15 * ((i + 0.5) / RING.n));
    const swirl = a + crow * (1.4 + 0.6 * (i / RING.n));
    const isFront = Math.sin(swirl) > 0;
    if (isFront !== front) continue;
    const squeeze = 1 - 0.5 * crow;
    const x = RING.x + Math.cos(swirl) * RING.rx * squeeze;
    const lift = (1 - limp) * (0.03 + 0.2 * wave * wave * wave);
    const y = RING.y + Math.sin(swirl) * RING.ry * squeeze - lift - climb;
    // 고리를 따라 눕되, 들린 깃은 바람에 비틀린다. 솟구치는 깃은 위를 본다
    const tangent = Math.atan2(Math.cos(swirl) * RING.ry, -Math.sin(swirl) * RING.rx);
    const twist = (1 - limp) * 0.6 * wave * Math.sin(t * 5 + i);
    const ang = lerp(tangent + twist, -Math.PI / 2 + 0.5 * Math.sin(t * 6 + i * 2), clamp01(crow * 1.6));
    const len = (0.22 + 0.04 * k.hash2(i, f.seed)) * (isFront ? 1.05 : 0.9);
    const fill = f.tone(i % 3 === 0 ? SNOW_DIM : SNOW);
    looseFeather(g, k, x, y, len, ang, fill, ink, f.w * 0.85, limp ? 0.05 : 0.35);
  }
  // 다 차 가면 머리 위로 깃이 더 솟는다
  if (front && crow > 0.45) {
    const u = clamp01((crow - 0.45) / 0.55);
    const h = f.a.head;
    for (let j = 0; j < 4; j++) {
      const rise = u * (0.25 + 0.12 * j) + 0.04 * Math.sin(t * 7 + j);
      const x = h.x - 0.2 + j * 0.11 + 0.04 * Math.sin(t * 4 + j * 2);
      const y = h.y - 0.3 - rise;
      looseFeather(g, k, x, y, 0.15 * u + 0.04, -Math.PI / 2 + (j - 1.5) * 0.35, f.tone(SNOW), ink, f.w * 0.8, 0.2);
    }
  }
}

/** 바람에 한쪽(뒤)으로 나부끼는 긴 꼬리깃 둘. 깃대가 보이는 넓은 깃이다. 단계 1 은 헝클어져 꼬였고, 단계 2 는 한 가닥만 남았다 */
function streamers(g: G, k: DrawKit, f: BodyFrame, ph: number): void {
  const anim = f.p.anim;
  const t = f.t;
  const r = f.a.rump;
  const droop = anim === 'stun' ? 1 : 0;
  const lift = anim === 'windup' ? 0.5 : anim === 'crow' ? 0.3 + 0.5 * f.charge : 0;
  const snap = anim === 'hurt' ? 1 : 0;
  const count = ph >= 2 ? 1 : 2;
  const ink = f.tone(P.ink);
  for (let s = count - 1; s >= 0; s--) {
    const L = ph >= 2 ? 0.78 : 1.0 - 0.16 * s;
    const a0 = droop ? 2.5 : -2.42 + 0.26 * s - lift * 0.4;
    const a1 = droop ? 1.85 : -2.95 + 0.16 * s - lift * 0.25;
    const steps = 12;
    let x = r.x + 0.03;
    let y = r.y - 0.08 - 0.03 * s;
    const line = [x, y];
    for (let j = 1; j <= steps; j++) {
      const u = j / steps;
      const amp = (0.12 + 0.22 * u) * (1 - droop * 0.8) * (1 + snap * 1.4);
      let ang = lerp(a0, a1, u) + Math.sin(u * 4.4 - t * (4.6 + snap * 10) + s * 2.1) * amp;
      // 단계 1: 가운데쯤에서 한 바퀴 꼬인다
      if (ph === 1 && s === 0 && u > 0.34 && u < 0.6) ang -= ((u - 0.34) / 0.26) * TAU;
      x += Math.cos(ang) * (L / steps);
      y += Math.sin(ang) * (L / steps);
      line.push(x, y);
    }
    const width = ph >= 2 ? 0.09 : 0.16 - 0.03 * s;
    const plume = k.ribbon(line, width, 0.02, { profile: 'swell', seed: f.seed + 60 + s, wobble: ph >= 2 ? 0.5 : 0.18 });
    const fill = f.tone(s % 2 ? SNOW_DIM : SNOW);
    k.group(g, [{ path: plume, fill, shade: f.tone(SNOW_DIM), shadeDx: 0, shadeDy: 0.03 }], f.w, ink);
    // 깃대와 깃가지 금: 흰 띠가 끈이 아니라 깃으로 읽힌다
    const shaft = line.slice(0, line.length - 2);
    k.stroke(g, shaft, f.w * 0.9, f.w * 0.3, { color: f.tone(SNOW_SHADE), seed: f.seed + 64 + s, wobble: 0.1 });
    k.clipped(g, plume, () => {
      for (let j = 2; j < steps - 1; j += 2) {
        const px = line[j * 2]!;
        const py = line[j * 2 + 1]!;
        const dx = line[j * 2 + 2]! - px;
        const dy = line[j * 2 + 3]! - py;
        const d = Math.hypot(dx, dy) || 1;
        const side = j % 4 === 0 ? 1 : -1;
        const bx = px + (-dy / d) * width * 0.55 * side - (dx / d) * 0.04;
        const by = py + (dx / d) * width * 0.55 * side - (dy / d) * 0.04;
        k.stroke(g, [px, py, bx, by], f.w * 0.7, f.w * 0.2, { color: ink, smooth: false, seed: f.seed + 70 + j });
      }
    });
  }
}

/** 전조의 펼친 두 날개. far = 몸 뒤로 치켜든 먼 날개, 아니면 앞으로 내려 몸을 가린 가까운 날개 */
function cloakWing(g: G, k: DrawKit, f: BodyFrame, far: boolean, ph: number): void {
  const open = smooth(f.t / 0.16);
  const wa = f.a.wing;
  const ink = f.tone(P.ink);
  const thin = ph >= 2 ? 0.85 : 1;
  if (far) {
    fanWing(g, k, {
      x: wa.x - 0.04,
      y: wa.y - 0.06,
      ang: lerp(-2.5, -1.78, open),
      len: (0.3 + 0.5 * open) * thin,
      side: -1,
      spread: open,
      n: ph >= 2 ? 4 : 7,
      fill: f.tone(SNOW_DIM),
      quill: f.tone(SNOW_SHADE),
      quillAlt: f.tone(SNOW_DIM),
      ink,
      w: f.w,
      seed: f.seed + 80,
    });
    return;
  }
  // 어깨에서 앞으로 내려 가슴과 배를 덮는다. 깃끝은 다리 쪽으로 늘어진다
  fanWing(g, k, {
    x: wa.x + 0.04,
    y: wa.y - 0.06,
    ang: lerp(2.2, 0.62, open),
    len: (0.3 + 0.36 * open) * thin,
    side: 1,
    spread: 0.3 + 0.7 * open,
    n: ph >= 2 ? 4 : 7,
    fill: f.tone(SNOW),
    quill: f.tone(SNOW),
    quillAlt: f.tone(SNOW_DIM),
    ink,
    w: f.w,
    seed: f.seed + 90,
    reach: 1.15,
  });
}

/** 단계 1: 앞으로 기운 볏. 리그의 왕관 볏을 더 크게 기울여 덮는다 */
const CROWN = [0.8, -0.4, 0.94, -1.5, 0.5, -1.02, 0.1, -1.82, -0.3, -1.02, -0.74, -1.5, -0.74, -0.4, 0, -0.2];
const COMB_SCALE_ROOSTER = 1.75;

function tiltedCrown(g: G, k: DrawKit, f: BodyFrame): void {
  const h = f.a.head;
  const hs: HeadGeo = { ...h, rot: h.rot * 0.85 + 0.62, r: h.r * 1.04 };
  const lift = f.p.comb * COMB_SCALE_ROOSTER;
  const local = CROWN.slice();
  for (let i = 0; i < local.length; i += 2) {
    const up = -0.5 - local[i + 1]!;
    if (up > 0) {
      local[i + 1] = -0.5 - up * lift;
      // 앞 끝이 꺾여 처진다
      if (local[i]! > 0.6) local[i + 1] = local[i + 1]! + up * 0.55;
    }
  }
  const pts = headPts(hs, local);
  const comb = f.tone(P.comb);
  const shade = f.tone(baseKit.darken(P.comb, 0.3));
  const parts: Part[] = [{ path: k.poly(pts), fill: comb, shade, shadeDx: 0.06 * h.r, shadeDy: -0.2 * h.r }];
  for (const i of [1, 3, 5]) parts.push({ path: k.circle(pts[i * 2]!, pts[i * 2 + 1]!, 0.16 * h.r), fill: comb });
  outside(g, headPathOf(k, f), () => k.group(g, parts, f.w, f.tone(P.ink)));
  // 꺾인 자리의 금
  const [cx, cy] = [pts[4]!, pts[5]!];
  k.stroke(g, [cx - 0.02, cy - 0.015, cx + 0.015, cy + 0.02], f.w * 0.9, f.w * 0.3, { color: f.tone(P.ink), smooth: false, seed: f.seed + 7 });
}

/**
 * 단계 2: 깃이 반쯤 빠졌다. 가슴과 허벅지의 깃이 빠져 불그레한 살갗이 드러나고(날개 밑은 건드리지 않는다),
 * 맨살 가장자리에는 덜 빠진 깃 끝이 톱니처럼 걸려 있다. 살갗에는 깃구멍이 오톨도톨하다.
 * 등에서는 깃이 한 장씩 뜯겨 바람에 날아간다(깃보라가 제 깃이다)
 */
function plucked(g: G, k: DrawKit, f: BodyFrame): void {
  const b = f.a.body;
  const c = f.a.chest;
  const ink = f.tone(P.ink);
  // 가슴 앞 아래, 배, 허벅지 위(접은 날개는 몸 가운데 위에 있으므로 피한다)
  const spots: [number, number, number, number, number][] = [
    [c.x - 0.05, c.y + 0.1, 0.13, 0.1, 0.4],
    [b.x + 0.06, b.y + b.ry * 0.62, 0.11, 0.06, 0.1],
  ];
  const ankle = f.a.ankles[0];
  if (ankle) spots.push([lerp(b.x, ankle.x, 0.25), b.y + b.ry * 0.78, 0.06, 0.05, -0.3]);
  k.clipped(g, hullPathOf(k, f), () => {
    spots.forEach(([cx, cy, rx, ry, rot], i) => {
      // 가장자리는 깃이 뜯긴 톱니: 안팎으로 번갈아 들쭉날쭉하다
      const n = 16;
      const edge: number[] = [];
      for (let j = 0; j < n; j++) {
        const a = (j / n) * TAU;
        const r = j % 2 ? 0.74 + 0.1 * k.hash2(j, f.seed + 103 + i) : 1;
        const lx = Math.cos(a) * rx * r;
        const ly = Math.sin(a) * ry * r;
        edge.push(cx + lx * Math.cos(rot) - ly * Math.sin(rot), cy + lx * Math.sin(rot) + ly * Math.cos(rot));
      }
      const path = k.poly(edge);
      k.group(g, [{ path, fill: f.tone(SKIN), shade: f.tone(SKIN_SHADE), shadeDx: 0, shadeDy: ry * 0.45 }], f.w * 0.55, ink);
      // 깃구멍: 작은 점들
      g.fillStyle = f.tone(SKIN_SHADE);
      for (let j = 0; j < 6; j++) {
        const px = cx + (k.hash2(j, f.seed + i * 11) - 0.5) * rx * 1.1;
        const py = cy + (k.hash2(j + 7, f.seed + i * 11) - 0.5) * ry * 0.9;
        g.fill(k.circle(px, py, 0.008));
      }
    });
  });
  // 등에서 뜯겨 날아가는 깃 셋: 등에 붙어 들썩이다가 뒤 위로 날린다(되풀이)
  const back = f.a.back;
  for (let i = 0; i < 3; i++) {
    const u = (f.t * 0.45 + i / 3) % 1;
    const off = smooth(u / 0.35);
    const fly = smooth((u - 0.3) / 0.7);
    const x = back.x - 0.02 - i * 0.07 - fly * (0.42 + 0.1 * i);
    const y = back.y - 0.02 - off * 0.04 - fly * (0.12 + 0.05 * i) + 0.03 * Math.sin(f.t * 6 + i);
    const ang = -2.6 + 0.4 * Math.sin(f.t * 5 + i * 2) - fly * 1.2;
    const len = 0.13 * (1 - 0.35 * fly);
    looseFeather(g, k, x, y, len, ang, f.tone(i % 2 ? SNOW_DIM : SNOW), ink, f.w * 0.75, 0.35);
  }
}

/**
 * 쓰러진 흰닭(엔진의 표시 'down'): 남은 깃이 다 빠져 몸 밑에 무더기로 쌓이고, 그 위에 눕는다.
 * 무더기 뒤쪽 깃은 몸 밑(under)에, 앞쪽 깃은 몸 앞(over)에 그려 몸이 깃 속에 파묻힌다. grow 0..1 = 쌓인 정도
 */
function featherPile(g: G, k: DrawKit, f: BodyFrame, grow: number, front: boolean): void {
  if (grow <= 0.01) return;
  const ink = f.tone(P.ink);
  const cx = f.a.body.x;
  if (!front) flat(g, k.ellipse(cx, -0.01, 0.66 * grow, 0.11 * grow, 0), f.tone(P.paperShade), 0.95);
  const n = 11;
  for (let i = 0; i < n; i++) {
    if ((i % 2 === 1) !== front) continue;
    const u = (i + 0.5) / n;
    const h = k.hash2(i, f.seed + 811);
    const x = cx + (u * 2 - 1) * 0.6 * grow;
    const y = front ? 0.03 + 0.03 * h : -0.05 - 0.05 * h;
    // 가운데 깃은 눕고 가장자리 깃은 바깥으로 비스듬히 뻗는다
    const ang = (u < 0.5 ? Math.PI : 0) + (u < 0.5 ? 1 : -1) * (0.15 + 0.5 * Math.abs(u * 2 - 1)) * (front ? -1 : 1);
    const fill = f.tone(i % 3 === 0 ? P.paperShade : P.white);
    looseFeather(g, k, x, y, (0.15 + 0.07 * h) * (0.6 + 0.4 * grow), ang, fill, ink, f.w * 0.7, 0.25);
  }
}

/** 쓰러지는 동안 깃 무더기가 쌓인 정도: 눕는 동안(stun) 1.2초에 걸쳐, 가라앉는 동안(burrow)은 다 쌓였다 */
function pileOf(look: ChickenLook, pose: ChickenPose): number {
  if (bossLookMark(look) !== 'down') return 0;
  if (pose.anim === 'burrow') return 1;
  return pose.anim === 'stun' ? smooth(Math.max(0, pose.t) / 1.2) : 0;
}

const rig: BossOverlayRig = {
  under(g, look, pose, k, phase) {
    const f = bodyFrame(look, pose);
    const ph = phaseOf(phase, LAST_PHASE);
    const pile = pileOf(look, pose);
    if (pile > 0) onGround(g, f, () => featherPile(g, k, f, pile, false));
    onBody(g, f, () => {
      windArcs(g, k, f, false);
      featherRing(g, k, f, false);
      if (pose.anim !== 'burrow') streamers(g, k, f, ph);
      if (pose.anim === 'windup') cloakWing(g, k, f, true, ph);
    });
  },
  over(g, look, pose, k, phase) {
    const f = bodyFrame(look, pose);
    const ph = phaseOf(phase, LAST_PHASE);
    onBody(g, f, () => {
      if (ph >= 2) plucked(g, k, f);
      if (ph >= 1 && pose.anim !== 'burrow') tiltedCrown(g, k, f);
      if (pose.anim === 'windup') cloakWing(g, k, f, false, ph);
      windArcs(g, k, f, true);
      featherRing(g, k, f, true);
    });
    const pile = pileOf(look, pose);
    if (pile > 0) onGround(g, f, () => featherPile(g, k, f, pile, true));
  },
};

export default rig;

/** 닭 몸 둘레(chickenBounds) 밖으로 더 쓰는 자리: 꼬리깃 · 깃 고리 · 날개가 모두 동작마다의 몸 둘레 안에 든다(가짜 캔버스로 잰 값) */
export const reach: OverlayReach = [0, 0, 0, 0];
