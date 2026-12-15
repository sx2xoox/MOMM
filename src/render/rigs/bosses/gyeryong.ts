/**
 * 계룡 덧그림 — 오경, 마디를 끌고 다니는 머리(docs/plan/bosses.md 10장).
 *
 *  under  머리 뒤로 나부끼는 갈기(감색 · 주사 다발). 머리와 첫 마디 사이 빈자리를 갈기가 덮는다.
 *         울 때(crow) 갈기가 게이지만큼 곧추선다. 어지러울 때(stun) 축 늘어진다.
 *  over   코끝에서 뒤로 나부끼는 수염 두 가닥, 가지 친 뿔 둘.
 *         불을 모을 때(windup) 목 아래가 감색으로 달아오르고 입가에 불티가 인다.
 *         어지러울 때(stun) 갈라진 혀를 늘어뜨린다(꼬리 물기와 어지럼이 같은 그림이다).
 *  쓰러진 뒤(엔진의 표시 'down') 가라앉는 동안(burrow)도 갈기 · 뿔 · 수염을 그린다(몸과 함께 땅금에서 잠긴다).
 *  단계 1 목 뒤에 세모 비늘이 일어선다.
 *  단계 2 가까운 뿔이 부러져 밑동만 남았다(비늘은 그대로 서 있다).
 *
 * 뱀 몸은 리그의 일반 뼈대(bodyFrame)가 모르는 꼴이라, 머리 · 목 자리는 chicken/odd.ts drawSerpent 와 같은 셈으로 푼다.
 */
import { P } from '../../palette';
import type { BossOverlayRig, G } from '../api';
import type { Pose } from '../chicken/pose';
import type { HeadGeo } from '../chicken/rc';
import { kit as baseKit } from '../kit';
import type { DrawKit, Part } from '../kit';
import type { BodyFrame, OverlayReach } from './saebyeokjabi';
import { TAU, bodyFrame, clamp01, downed, flat, headPt, headPts, lerp, onBody, phaseOf, smooth } from './saebyeokjabi';

const LAST_PHASE = 2;

const MANE = P.persimmon;
const MANE_DARK = P.cinnabar;
const WHISKER = P.henCream;
const HORN = P.bone;
const HORN_SHADE = baseKit.mix(P.bone, P.henBrown, 0.38);
const SCALE = P.persimmon;
const SCALE_SHADE = P.cinnabar;

// ═══════════════════════════════════════════════════════════════════
// 뱀 몸의 머리와 목
// ═══════════════════════════════════════════════════════════════════

interface Serp {
  head: HeadGeo;
  /** 목의 등 쪽 테두리(머리 → 가슴) */
  top: number[];
  /** 목의 배 쪽 테두리(머리 → 가슴) */
  bot: number[];
  /** 목 통 */
  tube: Path2D;
}

/** chicken/odd.ts drawSerpent 의 머리 · 목 셈을 그대로 옮긴 것 */
function serpentOf(k: DrawKit, p: Pose): Serp {
  const strike = p.anim === 'attack' ? 1.9 : 1;
  const sway = p.walk >= 0 ? Math.sin(p.walk * TAU) * 0.03 : Math.sin(p.t * 1.7) * 0.015;
  const head: HeadGeo = {
    x: 0.26 + p.bodyX * 0.6 + p.headX * strike + sway,
    y: -0.87 + p.bodyY + p.headY * strike * 1.2 + p.crouch * 0.1,
    r: 0.118,
    rot: p.headRot + p.pitch * 0.3,
  };
  const chestX = 0.08 + p.bodyX * 0.8 + sway * 0.5;
  const chestY = -0.44 + p.bodyY + p.crouch * 0.1 - p.pitch * 0.1;
  const flare = 1 + p.alert * 0.45 + p.cry * 0.35;
  const nx = lerp(chestX, head.x, 0.5) - 0.11 - p.alert * 0.05;
  const ny = lerp(chestY, head.y, 0.55);
  const line = [head.x - 0.02, head.y + 0.03, nx, ny, chestX, chestY, chestX - 0.1, -0.2, -0.3, -0.105];
  const widths = [0.19 * (1 + (flare - 1) * 0.4), 0.21 * flare, 0.34 * (1 + p.puff * 0.2), 0.3, 0.23];
  const pts = k.sample(line, false, 4);
  const all = pts.length >> 1;
  // 머리에서 가슴까지(마디 둘 = 4 토막씩)
  const count = Math.min(all, 9);
  const top: number[] = [];
  const bot: number[] = [];
  for (let i = 0; i < count; i++) {
    const i0 = Math.max(0, i - 1);
    const i1 = Math.min(all - 1, i + 1);
    let tx = pts[i1 * 2]! - pts[i0 * 2]!;
    let ty = pts[i1 * 2 + 1]! - pts[i0 * 2 + 1]!;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    const fi = Math.min(widths.length - 2, Math.floor(i / 4));
    const half = lerp(widths[fi]!, widths[fi + 1]!, i / 4 - fi) / 2;
    top.push(pts[i * 2]! + ty * half, pts[i * 2 + 1]! - tx * half);
    bot.push(pts[i * 2]! - ty * half, pts[i * 2 + 1]! + tx * half);
  }
  const outline = top.slice();
  for (let i = count - 1; i >= 0; i--) outline.push(bot[i * 2]!, bot[i * 2 + 1]!);
  return { head, top, bot, tube: k.poly(outline) };
}

/** 점 목록의 u(0..1) 자리와 그 자리에서 바깥(등 쪽)으로 향하는 단위 벡터 */
function along(pts: readonly number[], u: number): [number, number, number, number] {
  const n = pts.length >> 1;
  const f = clamp01(u) * (n - 1);
  const i = Math.min(n - 2, Math.floor(f));
  const r = f - i;
  const x = lerp(pts[i * 2]!, pts[i * 2 + 2]!, r);
  const y = lerp(pts[i * 2 + 1]!, pts[i * 2 + 3]!, r);
  const dx = pts[i * 2 + 2]! - pts[i * 2]!;
  const dy = pts[i * 2 + 3]! - pts[i * 2 + 1]!;
  const l = Math.hypot(dx, dy) || 1;
  // 머리 → 가슴 진행 방향의 오른쪽 = 등 바깥
  return [x, y, dy / l, -dx / l];
}

/** 뿌리에서 ang 쪽으로 len 만큼 뻗으며 물결치는 가닥 */
function lock(x: number, y: number, ang: number, len: number, amp: number, phase: number, n = 6): number[] {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const off = amp * Math.sin(u * 3.4 - phase) * u;
    out.push(x + c * len * u - s * off, y + s * len * u + c * off);
  }
  return out;
}

// ═══════════════════════════════════════════════════════════════════
// 갈기 · 수염 · 뿔
// ═══════════════════════════════════════════════════════════════════

/** 갈기 다발의 뿌리(머리 좌표 r = 1)와 가만히 있을 때의 방향 */
const MANE_ROOTS: readonly (readonly [number, number, number, number])[] = [
  // lx, ly, 방향, 길이
  [-0.45, -0.85, Math.PI + 0.62, 0.3],
  [-0.78, -0.55, Math.PI + 0.38, 0.38],
  [-0.95, -0.18, Math.PI + 0.16, 0.42],
  [-0.92, 0.22, Math.PI - 0.06, 0.4],
  [-0.7, 0.62, Math.PI - 0.26, 0.34],
];

function mane(g: G, k: DrawKit, f: BodyFrame, s: Serp): void {
  const anim = f.p.anim;
  const h = s.head;
  const t = f.t;
  // 곧추섬: 울음 게이지만큼, 불 모을 때 조금
  const rise = anim === 'crow' ? 0.25 + 0.75 * smooth(f.charge) : anim === 'windup' ? 0.3 : 0;
  // 쓰러져 가라앉는 동안(down 의 burrow)도 늘어진 채다
  const droop = anim === 'stun' || (anim === 'burrow' && downed(f)) ? 1 : 0;
  const strike = anim === 'attack' ? 1 : 0;
  const speed = anim === 'walk' ? 7 : anim === 'attack' ? 10 : 4.2;
  const parts: Part[] = [];
  const locks: number[][] = [];
  // 목 뒤를 따라 내려가는 다발(머리와 첫 마디 사이를 덮는다)
  const roots: [number, number, number, number][] = MANE_ROOTS.map(([lx, ly, a, l]) => {
    const [x, y] = headPt(h, lx, ly);
    return [x, y, a + h.rot * 0.5, l];
  });
  for (const u of [0.3, 0.55]) {
    const [x, y, ox, oy] = along(s.top, u);
    roots.push([x - ox * 0.03, y - oy * 0.03, Math.PI - 0.32 - u * 0.25, 0.3 - u * 0.12]);
  }
  roots.forEach(([x, y, a0, l0], i) => {
    // 위 다발일수록 더 높이 선다
    const up = 1 - i / roots.length;
    let a = a0;
    a = lerp(a, (Math.PI * 3) / 2 - 0.25 * (i - 2), rise * (0.55 + 0.45 * up));
    a = lerp(a, Math.PI / 2 + 0.75, droop * 0.7);
    a = lerp(a, Math.PI + 0.05 * (i - 3), strike * 0.6);
    const len = l0 * (1 + 0.3 * rise - 0.15 * droop + 0.25 * strike);
    const amp = (0.07 - 0.04 * droop - 0.03 * strike) * (0.8 + 0.4 * k.hash2(i, f.seed));
    const pts = lock(x, y, a, len, amp, t * speed + i * 1.3);
    locks.push(pts);
    parts.push({ path: k.ribbon(pts, 0.085 - 0.01 * (i % 2), 0.008, { profile: 'taper', seed: f.seed + 20 + i, wobble: 0.3 }), fill: f.tone(i % 2 ? MANE_DARK : MANE) });
  });
  k.group(g, parts, f.w, f.tone(P.ink));
  // 다발마다 결 한 줄
  locks.forEach((pts, i) => {
    if (i % 2) return;
    const n = pts.length >> 1;
    k.stroke(g, pts.slice(2, (n - 1) * 2), f.w * 0.7, f.w * 0.2, { color: f.tone(MANE_DARK), seed: f.seed + 30 + i, wobble: 0.25 });
  });
}

/** 코끝에서 뒤로 나부끼는 수염 두 가닥(머리 좌표 r = 1 로 그린다) */
function whiskers(g: G, k: DrawKit, f: BodyFrame, s: Serp): void {
  const anim = f.p.anim;
  const h = s.head;
  const t = f.t;
  // 쓰러져 가라앉는 동안(down 의 burrow)도 늘어진 채다
  const droop = anim === 'stun' || (anim === 'burrow' && downed(f)) ? 1 : 0;
  const stream = anim === 'attack' ? 1 : 0;
  const speed = anim === 'walk' ? 6 : anim === 'attack' ? 9 : 3.6;
  const parts: Part[] = [];
  for (let i = 0; i < 2; i++) {
    const w = Math.sin(t * speed + i * 1.9);
    const w2 = Math.sin(t * speed * 0.8 + 1 + i * 2.3);
    // 입가에서 곧장 턱 밑으로 빠져나와 뒤로 길게 물결친다(얼굴은 입가만 스친다)
    const local =
      i === 0
        ? [0.84, 0.26, 0.55, 0.95, -0.2, 1.3 + 0.1 * w, -1.2, 1.15 + 0.3 * w2, -2.3, 1.0 + 0.5 * w, -3.4, 1.25 + 0.6 * w2]
        : [0.92, 0.36, 1.25, 1.05, 0.7, 1.75 + 0.15 * w, -0.3, 2.0 + 0.3 * w2, -1.5, 2.2 + 0.45 * w, -2.6, 2.6 + 0.55 * w2];
    // 어지러우면 처지고, 내지를 때는 뒤로 곧게 끌린다
    for (let j = 4; j < local.length; j += 2) {
      const u = j / (local.length - 2);
      local[j + 1] = lerp(local[j + 1]!, 0.9 + 0.6 * i, stream * u) + droop * u * 1.4;
      local[j] = local[j]! - stream * u * 1.1 + droop * u * 1.0;
    }
    const pts = headPts(h, local);
    parts.push({ path: k.ribbon(pts, 0.018, 0.004, { profile: 'taper', seed: f.seed + 40 + i, wobble: 0.2 }), fill: f.tone(WHISKER) });
  }
  k.group(g, parts, f.w * 0.75, f.tone(P.ink));
}

/**
 * 가지 친 뿔 하나(머리 좌표 r = 1). broken 이면 밑동만 남았다.
 * 뿔은 볏 뒤 뒤통수에서 나와 뒤로 눕는다(lean, 음수 = 뒤로). 볏 한가운데 서면 붉은 볏을 흰 기둥이 가른다
 */
function horn(g: G, k: DrawKit, f: BodyFrame, h: HeadGeo, lx: number, ly: number, scale: number, broken: boolean, dim: number, lean: number): void {
  const cl = Math.cos(lean);
  const sl = Math.sin(lean);
  const at = (x: number, y: number): [number, number] => headPt(h, lx + (x * cl - y * sl) * scale, ly + (x * sl + y * cl) * scale);
  const fill = f.tone(k.mix(HORN, P.henBrown, dim));
  const shade = f.tone(k.mix(HORN_SHADE, P.henBrown, dim));
  const ink = f.tone(P.ink);
  if (broken) {
    // 부러진 밑동: 꺾인 끝이 들쭉날쭉하다
    const stub = [...at(0.12, 0.05), ...at(-0.05, -0.55), ...at(-0.18, -0.92), ...at(-0.32, -0.8), ...at(-0.38, -1.02), ...at(-0.52, -0.78), ...at(-0.42, -0.4), ...at(-0.28, 0.08)];
    const path = k.poly(stub);
    k.group(g, [{ path, fill, shade, shadeDx: 0.012, shadeDy: 0.012 }], f.w, ink);
    // 꺾인 자리의 속살과 금
    k.stroke(g, [...at(-0.2, -0.88), ...at(-0.36, -0.86), ...at(-0.48, -0.8)], f.w * 0.8, f.w * 0.5, { color: shade, smooth: false, seed: f.seed + 55 });
    k.stroke(g, [...at(-0.3, -0.85), ...at(-0.22, -0.55), ...at(-0.26, -0.3)], f.w * 0.7, f.w * 0.2, { color: ink, smooth: false, seed: f.seed + 56 });
    return;
  }
  const beam = [...at(0, 0), ...at(-0.25, -0.9), ...at(-0.75, -1.65), ...at(-1.45, -2.05), ...at(-2.15, -2.1)];
  const tine = [...at(-0.55, -1.42), ...at(-0.48, -2.05), ...at(-0.22, -2.6)];
  const tine2 = [...at(-1.3, -1.98), ...at(-1.5, -2.55)];
  const parts: Part[] = [
    { path: k.ribbon(beam, 0.05 * scale, 0.012 * scale, { profile: 'taper', seed: f.seed + 50, wobble: 0.15 }), fill, shade, shadeDx: 0.008, shadeDy: 0.01 },
    { path: k.ribbon(tine, 0.032 * scale, 0.008 * scale, { profile: 'taper', seed: f.seed + 51, wobble: 0.15 }), fill, shade, shadeDx: 0.008, shadeDy: 0.008 },
    { path: k.ribbon(tine2, 0.024 * scale, 0.007 * scale, { profile: 'taper', seed: f.seed + 52, wobble: 0.15 }), fill, shade, shadeDx: 0.006, shadeDy: 0.006 },
  ];
  k.group(g, parts, f.w, ink);
  // 밑동의 마디 금
  for (let i = 0; i < 3; i++) {
    const v = 0.15 + i * 0.22;
    k.stroke(g, [...at(-0.05 - v * 0.3 + 0.18, -v), ...at(-0.05 - v * 0.3 - 0.2, -v + 0.06)], f.w * 0.55, f.w * 0.35, { color: shade, seed: f.seed + 57 + i });
  }
}

// ═══════════════════════════════════════════════════════════════════
// 동작마다
// ═══════════════════════════════════════════════════════════════════

/** 불을 모은다: 목 아래가 달아오르고, 입가에 불티가 인다 */
function throatGlow(g: G, k: DrawKit, f: BodyFrame, s: Serp): void {
  const t = f.t;
  const on = smooth(t / 0.18);
  const pulse = 0.75 + 0.25 * Math.sin(t * 16);
  const h = s.head;
  // 목 배 쪽 테두리를 따라 굵은 띠, 목 통 안에서만
  const belly = s.bot.slice();
  const mouth = headPt(h, 0.55, 0.62);
  belly.unshift(mouth[0], mouth[1]);
  k.clipped(g, s.tube, () => {
    flat(g, k.ribbon(belly, 0.17, 0.2, { profile: 'even', seed: f.seed + 60, wobble: 0.2 }), P.persimmon, 0.85 * on);
    flat(g, k.ribbon(belly, 0.11, 0.13, { profile: 'swell', seed: f.seed + 61, wobble: 0.3 }), P.dawnHot, 0.85 * on * pulse);
    // 비늘 금이 불빛에 드러난다
    const n = s.bot.length >> 1;
    for (let i = 1; i < n - 1; i += 2) {
      const [x, y, ox, oy] = along(s.bot, i / (n - 1));
      k.stroke(g, [x - ox * 0.02, y - oy * 0.02, x - ox * 0.09, y - oy * 0.09], f.w * 0.8, f.w * 0.4, { color: P.cinnabar, seed: f.seed + 62 + i });
    }
  });
  // 입가의 불티: 앞으로 튀어 오르다 사라진다
  const lip = headPt(h, 1.05, 0.28);
  for (let i = 0; i < 5; i++) {
    const u = (t * 1.7 + i / 5) % 1;
    const dir = -0.35 - 0.7 * k.hash2(i, f.seed + 63);
    const d = 0.04 + 0.22 * u;
    const x = lip[0] + Math.cos(dir) * d;
    const y = lip[1] + Math.sin(dir) * d - 0.05 * u * u;
    const r = 0.018 * (1 - u) * on;
    if (r < 0.003) continue;
    flat(g, k.circle(x, y, r * 2.2), P.persimmon, 0.5 * (1 - u));
    flat(g, k.circle(x, y, r), P.dawnHot, 1 - u * 0.6);
  }
}

/** 어지럼: 갈라진 혀가 축 늘어진다 */
function tongue(g: G, k: DrawKit, f: BodyFrame, s: Serp): void {
  const h = s.head;
  const sw = Math.sin(f.t * 3.4) * 0.25;
  const stem = headPts(h, [0.95, 0.42, 1.25 + sw * 0.4, 1.15, 1.1 + sw, 1.95]);
  const end = headPt(h, 1.1 + sw, 1.95);
  const forkA = headPt(h, 0.82 + sw * 1.2, 2.55);
  const forkB = headPt(h, 1.42 + sw * 1.2, 2.5);
  const fill = f.tone(P.cinnabar);
  const parts: Part[] = [
    { path: k.ribbon(stem, 0.034, 0.026, { profile: 'even', seed: f.seed + 70, wobble: 0.2 }), fill },
    { path: k.ribbon([end[0], end[1], forkA[0], forkA[1]], 0.024, 0.006, { profile: 'taper', seed: f.seed + 71 }), fill },
    { path: k.ribbon([end[0], end[1], forkB[0], forkB[1]], 0.024, 0.006, { profile: 'taper', seed: f.seed + 72 }), fill },
  ];
  k.group(g, parts, f.w * 0.8, f.tone(P.ink));
  k.stroke(g, stem, f.w * 0.5, f.w * 0.2, { color: f.tone(P.vermilion), seed: f.seed + 73 });
}

/** 단계 1: 목 뒤에 세모 비늘이 일어선다 */
function neckScales(g: G, k: DrawKit, f: BodyFrame, s: Serp): void {
  const parts: Part[] = [];
  const stand = f.p.anim === 'crow' ? 1.2 + 0.3 * f.charge : f.p.anim === 'stun' || (f.p.anim === 'burrow' && downed(f)) ? 0.6 : 1;
  const n = 6;
  for (let i = 0; i < n; i++) {
    const u = 0.08 + (i / (n - 1)) * 0.84;
    const [x, y, ox, oy] = along(s.top, u);
    const size = (0.075 - 0.018 * Math.abs(u - 0.45)) * stand;
    // 밑변은 목을 따라, 끝은 바깥으로 서되 꼬리 쪽으로 눕는다
    const tx = -oy;
    const ty = ox;
    const back = 0.55;
    parts.push({
      path: k.poly([x - tx * size * 0.55, y - ty * size * 0.55, x + ox * size + tx * size * back, y + oy * size + ty * size * back, x + tx * size * 0.6, y + ty * size * 0.6]),
      fill: f.tone(i % 2 ? SCALE : k.mix(SCALE, SCALE_SHADE, 0.35)),
      shade: f.tone(SCALE_SHADE),
      shadeDx: -tx * size * 0.25,
      shadeDy: -ty * size * 0.25,
    });
  }
  k.group(g, parts, f.w * 0.9, f.tone(P.ink));
}

// ═══════════════════════════════════════════════════════════════════

const rig: BossOverlayRig = {
  under(g, look, pose, k) {
    const f = bodyFrame(look, pose);
    if (f.p.anim === 'burrow' && !downed(f)) return;
    const s = serpentOf(k, f.p);
    onBody(g, f, () => {
      mane(g, k, f, s);
      // 먼 뿔은 머리 뒤에(밑동은 볏이 가린다)
      horn(g, k, f, s.head, -0.42, -0.84, 0.9, false, 0.3, -0.3);
    });
  },
  over(g, look, pose, k, phase) {
    const f = bodyFrame(look, pose);
    if (f.p.anim === 'burrow' && !downed(f)) return;
    const ph = phaseOf(phase, LAST_PHASE);
    const s = serpentOf(k, f.p);
    const anim = f.p.anim;
    onBody(g, f, () => {
      if (ph >= 1) neckScales(g, k, f, s);
      if (anim === 'windup') throatGlow(g, k, f, s);
      if (anim === 'stun' || (anim === 'burrow' && downed(f))) tongue(g, k, f, s);
      // 가까운 뿔: 볏 뒤 뒤통수에서 뒤로 눕는다
      horn(g, k, f, s.head, -0.8, -0.56, 1, ph >= 2, 0, -0.62);
      whiskers(g, k, f, s);
    });
  },
};

export default rig;

/** 닭 몸 둘레(chickenBounds) 밖으로 더 쓰는 자리: 갈기 · 수염 · 뿔이 모두 뱀 몸 둘레 안에 든다(가짜 캔버스로 잰 값) */
export const reach: OverlayReach = [0, 0, 0, 0];

