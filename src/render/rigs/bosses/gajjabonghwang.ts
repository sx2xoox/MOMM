/**
 * 가짜 봉황 덧그림 — 오경, 감물을 뒤집어쓴 흰 닭(docs/plan/bosses.md 11장).
 *
 *  under  쓰러질 때(stun)와 일어날 때(spawn) 발밑의 재 무더기(뒤쪽 둔덕, 불씨, 연기). 마지막에 쓰러지면(엔진의 표시 'down')
 *         몸이 무더기 속으로 가라앉고(burrow) 무더기만 남는다.
 *         꽁무니에 끈으로 묶은 가짜 긴 꼬리(칠한 눈알 무늬). 봉황 자세(fly) 때 먼 날개를 활짝 편다.
 *  over   재 무더기 앞자락(발을 덮는다), 꼬리를 묶은 매듭, 볏에서 흘러내린 물감.
 *         봉황 자세(fly) 때 가까운 날개도 펴고 가짜 꼬리를 부채처럼 세운다. 울 때(crow) 꼬리를 치켜든다.
 *  단계마다 하나씩 덧붙는다.
 *  단계 1 온몸의 재 얼룩, 머리에 종이 관.
 *  단계 2 종이 관 위에 금칠한 관을 비뚤게 얹었다. 꼬리에 딱총 줄, 남의 깃(henRust · henBlack)을 꽂았다.
 *  단계 3 등에 진짜 불이 붙었다(불꽃 셋). 가짜 꼬리가 반쯤 타서 끈만 끌린다.
 *
 * 금칠은 치자색(주울 것)이 아니라 새벽빛(dawn)과 감색으로 칠한다.
 */
import { bossLookMark } from '@/sim/boss';
import { P } from '../../palette';
import type { BossOverlayRig, G } from '../api';
import { kit as baseKit } from '../kit';
import type { DrawKit, Part } from '../kit';
import { fanWing, looseFeather, silhouetteOf } from './huindak';
import type { BodyFrame, OverlayReach } from './saebyeokjabi';
import { bodyFrame, flat, headPts, lerp, onBody, onGround, phaseOf, smooth } from './saebyeokjabi';

const LAST_PHASE = 3;

const PLUME = P.dawn;
const PLUME_EDGE = P.persimmon;
/** 묶은 실: 붉은 실이라 흰 몸과 감색 깃 어디서나 보인다 */
const STRING = P.cinnabar;
const ASH = P.ashDark;
const ASH_LIT = P.ash;
const GILT = P.dawn;
const GILT_SHADE = baseKit.mix(P.dawn, P.persimmon, 0.55);

// ═══════════════════════════════════════════════════════════════════
// 재 무더기
// ═══════════════════════════════════════════════════════════════════

/** 쓰러진 뒤 재 무더기가 내려앉는 몫 */
const MOUND_SETTLE = 0.6;

/** 재 무더기가 얼마나 쌓였나 0..1 */
function moundOf(f: BodyFrame): number {
  const anim = f.p.anim;
  if (anim === 'stun') return smooth((f.t - 0.3) / 0.6);
  // 쓰러진 뒤(엔진의 표시 'down') 재가 되는 동안: 몸은 무더기 속으로 가라앉고, 불씨가 진 뒤 무더기도 낮게 내려앉는다
  // (death 는 burrow 2.2초 뒤에 끝난다. 몸이 걷히는 자리에는 그을음과 재 자국이 남으므로 무더기가 툭 꺼지지 않는다)
  if (anim === 'burrow' && bossLookMark(f.look) === 'down') return 1 - MOUND_SETTLE * smooth((f.t - 1.2) / 1.0);
  if (anim === 'spawn') return 1 - smooth((f.t - 0.08) / 0.4);
  return 0;
}

function moundPts(k: DrawKit, f: BodyFrame, m: number, front: boolean): number[] {
  const wid = front ? 0.62 : 0.78;
  const hgt = (front ? 0.13 : 0.34) * m;
  const x0 = front ? -0.02 : -0.08;
  const pts: number[] = [x0 + wid, 0.02];
  const n = 7;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const x = x0 + wid - u * wid * 2;
    // 둥근 둔덕에 울퉁불퉁한 덩이
    const lump = 1 + (k.hash2(i, f.seed + (front ? 7 : 3)) - 0.5) * 0.45;
    const y = -hgt * Math.sin(u * Math.PI) ** 0.7 * lump;
    pts.push(x, y);
  }
  pts.push(x0 - wid, 0.02);
  return pts;
}

/** 뒤쪽 둔덕, 불씨, 연기 */
function moundBack(g: G, k: DrawKit, f: BodyFrame, m: number): void {
  const path = k.blob(moundPts(k, f, m, false), 0.45);
  k.group(g, [{ path, fill: f.tone(ASH), shade: f.tone(P.inkSoft), shadeDx: 0.05, shadeDy: 0.06 }], f.w, f.tone(P.ink));
  // 재의 밝은 결
  k.clipped(g, path, () => {
    for (let i = 0; i < 4; i++) {
      const x = -0.6 + i * 0.36 + (k.hash2(i, f.seed + 11) - 0.5) * 0.1;
      k.dry(g, [x - 0.1, -0.24 * m + 0.05 * i % 2, x + 0.08, -0.29 * m + 0.02 * i], f.w * 1.2, { color: f.tone(ASH_LIT), seed: f.seed + 12 + i, wobble: 0.4 });
    }
  });
  embers(g, k, f, m, -0.3, 0.6, 0.28, 4);
  // 연기 두 가닥
  if (f.p.anim === 'stun' && m > 0.5) {
    for (let i = 0; i < 2; i++) {
      const bx = -0.3 + i * 0.45;
      const rise = ((f.t * 0.35 + i * 0.5) % 1) * 0.3;
      const pts: number[] = [];
      for (let j = 0; j < 5; j++) {
        const u = j / 4;
        pts.push(bx + Math.sin(f.t * 2 + u * 4 + i) * 0.05 * u, -0.3 * m - 0.05 - u * (0.35 + rise));
      }
      g.save();
      g.globalAlpha = 0.45 * m;
      k.stroke(g, pts, 0.035, 0.008, { color: f.tone(ASH_LIT), seed: f.seed + 15 + i, wobble: 0.5 });
      g.restore();
    }
  }
}

/** 재 앞자락: 발을 덮는다 */
function moundFront(g: G, k: DrawKit, f: BodyFrame, m: number): void {
  const path = k.blob(moundPts(k, f, m, true), 0.45);
  k.group(g, [{ path, fill: f.tone(baseKit.mix(ASH, ASH_LIT, 0.25)), shade: f.tone(ASH), shadeDx: 0.03, shadeDy: 0.04 }], f.w, f.tone(P.ink));
  embers(g, k, f, m, -0.45, 0.45, 0.1, 3);
}

/** 불씨: 깜박이는 점. 일어날 때는 사방으로 튄다 */
function embers(g: G, k: DrawKit, f: BodyFrame, m: number, x0: number, x1: number, hgt: number, n: number): void {
  const burst = f.p.anim === 'spawn' ? smooth(f.t / 0.5) : 0;
  for (let i = 0; i < n; i++) {
    const h = k.hash2(i, f.seed + 17 + n);
    const x = lerp(x0, x1, (i + 0.5) / n) + (h - 0.5) * 0.1;
    const y = -hgt * m * (0.35 + 0.4 * k.hash2(i + 5, f.seed));
    const flick = 0.6 + 0.4 * Math.sin(f.t * (7 + 3 * h) + i * 2.1);
    const bx = x + (x - 0.05) * burst * 1.4;
    const by = y - burst * (0.5 + 0.4 * h) + burst * burst * 0.4;
    const r = 0.022 * (burst > 0 ? 1 - burst * 0.6 : m) * flick;
    if (r < 0.004) continue;
    flat(g, k.circle(bx, by, r * 2.2), P.persimmon, 0.45);
    flat(g, k.circle(bx, by, r), P.dawnHot, 1);
  }
}

// ═══════════════════════════════════════════════════════════════════
// 가짜 꼬리
// ═══════════════════════════════════════════════════════════════════

interface Plume {
  pts: number[];
  len: number;
}

function plumes(f: BodyFrame): Plume[] {
  const anim = f.p.anim;
  const r = f.a.rump;
  const t = f.t;
  const fly = anim === 'fly' ? smooth(t / 0.25) : 0;
  const lift = anim === 'crow' ? 0.15 + 0.3 * f.charge : anim === 'windup' ? 0.15 : 0;
  const droop = anim === 'stun' ? 1 : 0;
  const speed = anim === 'walk' ? 7 : 3;
  const out: Plume[] = [];
  const lens = [1.02, 1.18, 0.9];
  for (let i = 0; i < 3; i++) {
    let a0 = Math.PI + 0.5 - 0.28 * i + lift;
    let sag = 1.05 + 0.2 * i - lift;
    a0 = lerp(a0, Math.PI + 0.75 + 0.33 * i, fly);
    sag = lerp(sag, 0.15, fly);
    a0 = lerp(a0, Math.PI + 0.1, droop);
    sag = lerp(sag, 1.5, droop);
    const len = lens[i]! * (1 - 0.15 * fly);
    const pts: number[] = [r.x + 0.03, r.y];
    let x = r.x + 0.03;
    let y = r.y;
    const n = 7;
    for (let j = 1; j <= n; j++) {
      const u = j / n;
      const a = a0 - sag * u * u + 0.07 * Math.sin(t * speed + i * 1.4 + u * 2.4) * u;
      x += Math.cos(a) * (len / n);
      y += Math.sin(a) * (len / n);
      // 땅을 뚫지 않는다(몸이 들리면 함께 들린다)
      if (y > -0.02 - f.p.rootY) y = -0.02 - f.p.rootY;
      pts.push(x, y);
    }
    out.push({ pts, len });
  }
  return out;
}

/** 칠한 눈알 무늬가 있는 긴 깃 셋. burnt 이면 밑동만 남고 끝이 그을렸다 */
function fakeTail(g: G, k: DrawKit, f: BodyFrame, burnt: boolean): void {
  const ps = plumes(f);
  const ink = f.tone(P.ink);
  // 먼 깃부터
  const order = [2, 0, 1];
  for (const i of order) {
    const pl = ps[i]!;
    let pts = pl.pts;
    if (burnt) pts = pts.slice(0, 6);
    const w = burnt ? 0.08 : 0.12;
    const path = burnt
      ? k.ribbon(pts, w * 0.45, w * 0.7, { profile: 'even', seed: f.seed + 30 + i, wobble: 0.25 })
      : k.ribbon(pts, 0.04, 0.2, { profile: 'swell', seed: f.seed + 30 + i, wobble: 0.25 });
    k.group(g, [{ path, fill: f.tone(i === 1 ? PLUME : baseKit.mix(PLUME, PLUME_EDGE, 0.35)), shade: f.tone(PLUME_EDGE), shadeDx: 0, shadeDy: -0.03 }], f.w, ink);
    const n = pts.length >> 1;
    // 깃대
    k.stroke(g, pts.slice(0, (n - 1) * 2), f.w * 0.8, f.w * 0.3, { color: f.tone(P.cinnabar), seed: f.seed + 33 + i, wobble: 0.2 });
    if (burnt) {
      // 그을린 끝
      const ex = pts[(n - 1) * 2]!;
      const ey = pts[(n - 1) * 2 + 1]!;
      const char = k.blob(k.jitter(k.ring(ex, ey, w * 0.5, w * 0.42, 7), w * 0.16, f.seed + 34 + i), 0.3);
      k.group(g, [{ path: char, fill: f.tone(ASH) }], f.w * 0.8, ink);
      flat(g, k.circle(ex - 0.01, ey - 0.01, 0.012), P.dawnHot, 0.6 + 0.4 * Math.sin(f.t * 9 + i));
      continue;
    }
    // 끝 가까이 칠한 눈알: 감색 테, 주사 고리, 먹 눈동자
    const m = Math.floor(n * 0.72);
    const ex = pts[m * 2]!;
    const ey = pts[m * 2 + 1]!;
    const ang = Math.atan2(pts[m * 2 + 3]! - pts[m * 2 - 1]!, pts[m * 2 + 2]! - pts[m * 2 - 2]!);
    const eye = k.ellipse(ex, ey, 0.062, 0.042, ang);
    k.group(g, [{ path: eye, fill: f.tone(P.cinnabar) }], f.w * 0.6, ink);
    g.fillStyle = f.tone(P.dawnHot);
    g.fill(k.ellipse(ex, ey, 0.036, 0.024, ang));
    g.fillStyle = ink;
    g.fill(k.ellipse(ex + Math.cos(ang) * 0.004, ey + Math.sin(ang) * 0.004, 0.017, 0.014, ang));
  }
}

/** 꽁무니를 동여맨 붉은 실과 나비 매듭. trail 이면 꼬리가 다 타서 실만 뒤로 끌린다 */
function knot(g: G, k: DrawKit, f: BodyFrame, trail: boolean): void {
  const r = f.a.rump;
  const ink = f.tone(P.ink);
  const col = f.tone(STRING);
  const x = r.x + 0.06;
  const y = r.y - 0.01;
  const sw = Math.sin(f.t * 3.1) * 0.03;
  const lifted = f.p.rootY < -0.05;
  // 끌리는 실: 땅에 닿으면 땅을 따라, 떠 있으면 뒤로 늘어진다.
  // 짧게 끊고 끝을 그을린다: 길고 가는 붉은 줄은 땅의 전조 선(주사)과 헷갈린다
  if (trail) {
    const ground = lifted ? y + 0.22 : -0.01 - f.p.rootY;
    const charred = f.tone(P.inkSoft);
    for (let i = 0; i < 2; i++) {
      // 긴 가닥은 땅에 닿아 끌리고, 짧은 가닥은 매듭 밑에 늘어진다
      const pts =
        i === 0
          ? [x - 0.02, y, x - 0.12, Math.min(ground, y + 0.12), x - 0.3, ground + sw * 0.4, x - 0.48, ground - 0.01 + sw]
          : [x - 0.01, y + 0.01, x - 0.06, y + 0.09, x - 0.1 + sw, y + 0.16];
      k.cased(g, pts, 0.016, col, f.w * 0.8, ink);
      // 불이 타고 내려온 끝은 검게 그을렸다
      const n = pts.length;
      const burnt = [lerp(pts[n - 4]!, pts[n - 2]!, 0.15), lerp(pts[n - 3]!, pts[n - 1]!, 0.15), pts[n - 2]!, pts[n - 1]!];
      k.cased(g, burnt, 0.016, charred, f.w * 0.8, ink);
      // 실 끝에 아직 붙은 불씨
      const ex = pts[n - 2]!;
      const ey = pts[n - 1]!;
      const flick = 0.75 + 0.25 * Math.sin(f.t * 13 + i * 2.1);
      flat(g, k.circle(ex, ey - 0.004, 0.026 * flick), f.tone(P.persimmon), 0.9);
      flat(g, k.circle(ex, ey - 0.006, 0.012 * flick), f.tone(P.dawnHot), 1);
    }
  } else {
    // 매듭 아래로 짧게 늘어진 실 끝 둘(꼬리깃을 따라 뒤로)
    for (let i = 0; i < 2; i++) {
      const pts = [x - 0.02, y + 0.01, x - 0.1 - 0.03 * i, y + 0.05 + 0.03 * i, x - 0.17 - 0.05 * i + sw, y + 0.06 + 0.06 * i];
      k.cased(g, pts, 0.012, col, f.w * 0.7, ink);
    }
  }
  // 꼬리깃 밑동을 감은 실 두 바퀴
  for (let i = 0; i < 2; i++) {
    const dx = -0.035 * i;
    k.cased(g, [x + dx + 0.015, y - 0.065, x + dx - 0.01, y, x + dx + 0.01, y + 0.06], 0.014, col, f.w * 0.8, ink);
  }
  // 나비 매듭: 고리 둘과 가운데 매듭
  const loops: Part[] = [
    { path: k.egg(x + 0.035, y - 0.075, 0.05, 0.03, 0.5, -0.5), fill: col, shade: f.tone(baseKit.darken(STRING, 0.25)), shadeDx: 0, shadeDy: -0.01 },
    { path: k.egg(x - 0.035, y - 0.08, 0.05, 0.03, 0.5, 0.5), fill: col, shade: f.tone(baseKit.darken(STRING, 0.25)), shadeDx: 0, shadeDy: -0.01 },
    { path: k.circle(x, y - 0.065, 0.016), fill: col },
  ];
  k.group(g, loops, f.w * 0.8, ink);
}

// ═══════════════════════════════════════════════════════════════════
// 단계마다 덧붙는 것
// ═══════════════════════════════════════════════════════════════════

/** 볏에서 흘러내린 물감: 머리와 목을 타고 내려온 줄 셋 */
function paintDrips(g: G, k: DrawKit, f: BodyFrame): void {
  const h = f.a.head;
  const sil = silhouetteOf(k, f);
  const drips = [
    [-0.5, -0.75, -0.62, 0.1, -0.7, 0.8],
    [0.05, -0.92, 0.02, -0.3, 0.06, 0.35],
    [-0.15, -0.85, -0.22, 0.2, -0.32, 1.6],
  ];
  k.clipped(g, sil, () => {
    drips.forEach((d, i) => {
      const pts = headPts(h, d);
      const col = f.tone(i === 1 ? P.vermilion : P.persimmon);
      k.stroke(g, pts, 0.026, 0.02, { color: col, seed: f.seed + 40 + i, wobble: 0.3, profile: 'even' });
      const n = pts.length;
      g.fillStyle = col;
      g.fill(k.egg(pts[n - 2]!, pts[n - 1]! + 0.004, 0.032, 0.038, 0.6, Math.PI));
    });
  });
}

/** 단계 1: 온몸의 재 얼룩 */
function ashSmudges(g: G, k: DrawKit, f: BodyFrame): void {
  const sil = silhouetteOf(k, f);
  const b = f.a.body;
  const spots = [
    [b.x - 0.18, b.y - 0.08, 0.13, 0.07],
    [b.x + 0.12, b.y + 0.1, 0.1, 0.06],
    [b.x - 0.02, b.y - 0.17, 0.08, 0.045],
    [f.a.head.x - 0.03, f.a.head.y + 0.04, 0.05, 0.035],
    [f.a.chest.x - 0.04, f.a.chest.y + 0.08, 0.07, 0.05],
  ];
  k.clipped(g, sil, () => {
    spots.forEach(([x, y, rx, ry], i) => {
      const path = k.blob(k.jitter(k.ring(x!, y!, rx!, ry!, 8, -0.3), rx! * 0.25, f.seed + 50 + i), 0.5);
      flat(g, path, f.tone(ASH), 0.62);
      k.dry(g, [x! - rx! * 0.8, y!, x! + rx! * 0.7, y! - ry! * 0.3], f.w * 1.1, { color: f.tone(P.inkSoft), seed: f.seed + 55 + i, wobble: 0.4 });
    });
  });
}

/** 종이 관(머리 좌표 r = 1): 오려 접은 톱니 띠 */
const PAPER_CROWN = [-1.0, -0.45, 0.95, -0.55, 1.05, -1.25, 0.65, -0.95, 0.35, -1.55, 0.0, -1.05, -0.35, -1.6, -0.62, -1.05, -1.02, -1.35];
/** 금칠한 관: 더 높고 비뚤다 */
const GILT_CROWN = [-0.75, -1.15, 0.8, -1.2, 0.95, -2.05, 0.55, -1.7, 0.4, -2.3, 0.08, -1.75, -0.25, -2.4, -0.45, -1.75, -0.85, -2.1];

function paperCrown(g: G, k: DrawKit, f: BodyFrame): void {
  const h = f.a.head;
  const pts = headPts(h, PAPER_CROWN);
  const path = k.poly(pts);
  k.group(g, [{ path, fill: f.tone(P.paperLit), shade: f.tone(P.paperShade), shadeDx: 0.012, shadeDy: -0.01 }], f.w, f.tone(P.ink));
  // 접은 금과 붉은 점
  k.stroke(g, headPts(h, [-0.98, -0.72, 0.98, -0.82]), f.w * 0.7, f.w * 0.5, { color: f.tone(P.paperShade), seed: f.seed + 60 });
  for (const [lx, ly] of [
    [0.7, -1.05],
    [0.0, -1.15],
    [-0.62, -1.15],
  ] as const) {
    const [x, y] = headPts(h, [lx, ly]);
    g.fillStyle = f.tone(P.cinnabar);
    g.fill(k.circle(x!, y!, h.r * 0.11));
  }
}

function giltCrown(g: G, k: DrawKit, f: BodyFrame): void {
  const h0 = f.a.head;
  // 비뚤게 얹었다: 뒤로 기울고 조금 밀렸다
  const h = { ...h0, rot: h0.rot - 0.38, x: h0.x - h0.r * 0.15 };
  const pts = headPts(h, GILT_CROWN);
  const path = k.poly(pts);
  k.group(g, [{ path, fill: f.tone(GILT), shade: f.tone(GILT_SHADE), shadeDx: 0.014, shadeDy: 0.01 }], f.w, f.tone(P.ink));
  // 금칠이 벗겨진 자리와 반짝이
  k.clipped(g, path, () => {
    k.dry(g, headPts(h, [-0.6, -1.4, 0.2, -1.5]), h.r * 0.22, { color: f.tone(P.paperShade), seed: f.seed + 62, wobble: 0.5 });
  });
  for (const [lx, ly] of [
    [0.95, -2.05],
    [0.4, -2.3],
    [-0.25, -2.4],
  ] as const) {
    const [x, y] = headPts(h, [lx, ly]);
    k.group(g, [{ path: k.circle(x!, y!, h.r * 0.16), fill: f.tone(P.vermilion) }], f.w * 0.6, f.tone(P.ink));
  }
  const glint = Math.sin(f.t * 2.3);
  if (glint > 0.4) {
    const [x, y] = headPts(h, [0.2, -1.5]);
    const s = h.r * 0.35 * (glint - 0.4);
    g.fillStyle = f.tone(P.dawnHot);
    g.fill(k.poly([x! - s * 2, y!, x!, y! - s * 0.5, x! + s * 2, y!, x!, y! + s * 0.5]));
    g.fill(k.poly([x!, y! - s * 2, x! + s * 0.5, y!, x!, y! + s * 2, x! - s * 0.5, y!]));
  }
}

/** 단계 2: 꼬리 밑동에 매단 딱총 줄 */
function firecrackers(g: G, k: DrawKit, f: BodyFrame): void {
  const r = f.a.rump;
  const ink = f.tone(P.ink);
  const sw = Math.sin(f.t * 3.6) * 0.04;
  const x0 = r.x + 0.02;
  const y0 = r.y + 0.03;
  const line = [x0, y0, x0 - 0.12, y0 + 0.14, x0 - 0.18 + sw * 0.5, y0 + 0.28, x0 - 0.2 + sw, y0 + 0.38];
  k.cased(g, line, 0.012, f.tone(P.cinnabar), f.w * 0.7, ink);
  const pts = k.sample(line, false, 3);
  const n = pts.length >> 1;
  const parts: Part[] = [];
  for (let i = 2; i < n; i += 2) {
    const x = pts[i * 2]!;
    const y = pts[i * 2 + 1]!;
    const side = i % 4 ? 1 : -1;
    const a = 0.5 * side + sw;
    const cx = x + Math.cos(a) * 0.035 * side;
    const cy = y + Math.sin(a) * 0.01;
    parts.push({ path: k.ellipse(cx, cy, 0.04, 0.017, a), fill: f.tone(P.cinnabar), shade: f.tone(baseKit.darken(P.cinnabar, 0.25)), shadeDx: 0, shadeDy: -0.008 });
  }
  k.group(g, parts, f.w * 0.7, ink);
  // 심지 끝
  for (let i = 2; i < n; i += 2) {
    const side = i % 4 ? 1 : -1;
    g.fillStyle = f.tone(P.paperLit);
    g.fill(k.circle(pts[i * 2]! + 0.072 * side, pts[i * 2 + 1]! + 0.02 * side * 0.5, 0.008));
  }
}

/** 단계 2: 남의 깃 몇 장을 꽂았다 */
function stolenFeathers(g: G, k: DrawKit, f: BodyFrame): void {
  const ink = f.tone(P.ink);
  const b = f.a.back;
  const sw = Math.sin(f.t * 2.4) * 0.05;
  looseFeather(g, k, b.x - 0.02, b.y - 0.1, 0.26, -2.1 + sw, f.tone(P.henRust), ink, f.w, 0.25);
  looseFeather(g, k, b.x + 0.1, b.y - 0.12, 0.22, -1.55 - sw, f.tone(P.henBlack), ink, f.w, -0.2);
  looseFeather(g, k, f.a.rump.x + 0.12, f.a.rump.y - 0.12, 0.24, -2.6 + sw, f.tone(P.henBlack), ink, f.w, 0.3);
}

/**
 * 단계 3: 등에 붙은 진짜 불. 불꽃 셋은 높이와 너비가 다르고, 끝이 꼬리 쪽으로 눕고 휘며 곁불 하나씩을 낸다.
 * 똑같은 촛불 셋이 나란히 선 것처럼 보이지 않게 했다. 불티가 꼬리 쪽으로 날린다
 */
function backFire(g: G, k: DrawKit, f: BodyFrame): void {
  const b = f.a.back;
  const t = f.t;
  const moving = f.p.anim === 'walk' || f.p.anim === 'attack' ? 1 : 0;
  // x, y, 높이, 밑동 반너비, 곁불 쪽(1 = 앞, -1 = 뒤)
  const bases: readonly (readonly [number, number, number, number, number])[] = [
    [b.x - 0.1, b.y + 0.05, 0.24, 0.06, -1],
    [b.x + 0.08, b.y + 0.02, 0.42, 0.085, 1],
    [b.x + 0.25, b.y + 0.06, 0.2, 0.055, -1],
  ];
  const ink = f.tone(P.ink);
  bases.forEach(([x, y, hgt, W, side], i) => {
    const lick = 1 + 0.16 * Math.sin(t * (10 + i * 3) + i * 1.7) + 0.06 * Math.sin(t * 23 + i);
    const H = hgt * lick;
    // 뒤(꼬리 쪽)로 눕는다. 걸으면 더 눕는다
    const lean = -(0.35 + 0.25 * moving) + 0.12 * Math.sin(t * 6.5 + i * 2.2);
    const flame = (s: number): Path2D => {
      const h = H * s;
      const w = W * s;
      const pts = [
        x - w, y,
        x - w * 1.1 + lean * h * 0.2, y - h * 0.32,
        x - w * 0.5 + lean * h * 0.62, y - h * 0.72,
        // 끝은 눕고 한 번 더 휜다
        x + lean * h * 1.05 - w * 0.25, y - h,
        x + w * 0.15 + lean * h * 0.58, y - h * 0.64,
      ];
      if (s > 0.6) {
        // 곁불: 몸통 옆에서 갈라져 나온 작은 혀
        const sx = side > 0 ? 1 : -1;
        pts.push(x + w * (sx > 0 ? 1.05 : 0.6) + lean * h * 0.4, y - h * (sx > 0 ? 0.56 : 0.5));
        pts.push(x + w * 0.62 + lean * h * 0.26, y - h * 0.36);
      }
      pts.push(x + w * 1.05 + lean * h * 0.1, y - h * 0.18, x + w, y);
      return k.blob(pts, 0.42);
    };
    k.group(g, [{ path: flame(1), fill: f.tone(P.persimmon), shade: f.tone(P.vermilion), shadeDx: W * 0.35, shadeDy: 0 }], f.w * 0.9, ink);
    g.fillStyle = f.tone(P.dawn);
    g.fill(flame(0.66));
    g.fillStyle = f.tone(P.dawnHot);
    g.fill(flame(0.34));
    // 불티: 끝에서 떨어져 꼬리 쪽 위로 날린다
    for (let j = 0; j < 2; j++) {
      const u = (t * (1.1 + 0.3 * i) + j * 0.5 + i * 0.27) % 1;
      const px = x + lean * H - u * (0.22 + 0.1 * j) + 0.03 * Math.sin(t * 9 + j + i);
      const py = y - H - u * (0.12 + 0.06 * i);
      const r = 0.016 * (1 - u);
      if (r < 0.004) continue;
      flat(g, k.circle(px, py, r * 1.9), f.tone(P.persimmon), 0.6 * (1 - u));
      flat(g, k.circle(px, py, r), f.tone(P.dawnHot), 1 - 0.5 * u);
    }
  });
}

/** 봉황 자세: 두 날개를 활짝 편다. 깃끝이 하나하나 보이도록 덮깃은 짧게, 깃은 길게 */
function spreadWing(g: G, k: DrawKit, f: BodyFrame, far: boolean): void {
  const open = smooth(f.t / 0.22);
  const wa = f.a.wing;
  const flutter = 0.06 * Math.sin(f.t * 5.5 + (far ? 1 : 0));
  fanWing(g, k, {
    x: wa.x + (far ? -0.06 : 0.02),
    y: wa.y - 0.04,
    ang: far ? lerp(-2.6, -2.45, open) + flutter : lerp(-2.5, -2.0, open) + flutter,
    len: 0.24 + (far ? 0.28 : 0.3) * open,
    side: far ? -1 : 1,
    spread: open,
    n: 8,
    fill: f.tone(far ? baseKit.mix(P.dawn, P.persimmon, 0.3) : P.dawn),
    quill: f.tone(P.persimmon),
    quillAlt: f.tone(far ? P.cinnabar : P.vermilion),
    ink: f.tone(P.ink),
    w: f.w,
    seed: f.seed + (far ? 70 : 75),
    reach: 1 + 1.1 * open,
  });
}

// ═══════════════════════════════════════════════════════════════════

const rig: BossOverlayRig = {
  under(g, look, pose, k, phase) {
    const f = bodyFrame(look, pose);
    const ph = phaseOf(phase, LAST_PHASE);
    const m = moundOf(f);
    if (m > 0.01) onGround(g, f, () => moundBack(g, k, f, m));
    if (f.p.anim === 'burrow') return;
    onBody(g, f, () => {
      if (f.p.anim === 'fly') spreadWing(g, k, f, true);
      fakeTail(g, k, f, ph >= 3);
    });
  },
  over(g, look, pose, k, phase) {
    const f = bodyFrame(look, pose);
    const ph = phaseOf(phase, LAST_PHASE);
    const m = moundOf(f);
    if (f.p.anim !== 'burrow') {
      onBody(g, f, () => {
        if (ph >= 1) ashSmudges(g, k, f);
        paintDrips(g, k, f);
        if (ph >= 2) stolenFeathers(g, k, f);
        knot(g, k, f, ph >= 3);
        if (ph >= 2 && ph < 3) firecrackers(g, k, f);
        if (ph >= 3) backFire(g, k, f);
        if (ph >= 1) paperCrown(g, k, f);
        if (ph >= 2) giltCrown(g, k, f);
        if (f.p.anim === 'fly') spreadWing(g, k, f, false);
      });
    }
    if (m > 0.01) onGround(g, f, () => moundFront(g, k, f, m));
  },
};

export default rig;

/** 닭 몸 둘레(chickenBounds) 밖으로 더 쓰는 자리: 가짜 꼬리 · 관 · 편 날개 · 재 무더기가 모두 몸 둘레 안에 든다(가짜 캔버스로 잰 값) */
export const reach: OverlayReach = [0, 0, 0, 0];
