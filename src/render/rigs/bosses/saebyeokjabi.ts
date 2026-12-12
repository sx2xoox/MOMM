/**
 * 새벽잡이 덧그림 — 초경의 장닭(docs/plan/bosses.md 2장).
 *
 *  under  돌진의 전조(windup, 엔진이 붙인 표시 'charge') 동안 발 뒤로 긁힌 흙 줄이 0 / 0.3 / 0.6초에 하나씩 는다.
 *         셋을 세면 돌진이 온다. 날개를 드는 windup(깃 뿌리기 · 날개치기)에는 긁지 않는다.
 *  over   울 때(charge > 0) 벌린 부리 위로 빛줄 셋이 게이지만큼 솟는다. 기절(stun) 때 머리 위에 빠진 깃 셋이 돈다.
 *         단계 1 부터 볏이 한 뼘 더 서고, 며느리발톱에 붉은 끈이 묶인다.
 *
 * 이 파일은 우두머리 덧그림이 함께 쓰는 "몸 자리" 도우미(bodyFrame · onBody · onGround …)도 내보낸다.
 * 덧그림은 리그가 그린 몸에 붙어야 하는데, 리그는 그린 자리(Anchors)를 돌려주지 않는다. 그래서 리그와 같은 셈
 * (chicken/bird.ts · chicken/pose.ts 의 순수 함수)으로 자리를 다시 푼다. 같은 폴더의 다른 덧그림이 여기서 가져다 쓴다.
 */
import type { ChickenBody, ChickenLook, ChickenPose } from '../../look';
import { bossLookMark } from '@/sim/boss';
import { P } from '../../palette';
import type { BossOverlayRig, G } from '../api';
import { BIRD_SPECS, birdAnchors, isBird, solveBird } from '../chicken/bird';
import type { BirdFrame, BirdSpec } from '../chicken/bird';
import { lookHash } from '../chicken/key';
import { solveLeg } from '../chicken/parts';
import { eggGeo } from '../chicken/odd';
import { animFrame, downSink, frameTime, poseOf } from '../chicken/pose';
import type { Pose } from '../chicken/pose';
import type { Anchors, HeadGeo, Rc } from '../chicken/rc';
import { hitFlash } from '../chicken/rc';
import { eggPts, kit as baseKit } from '../kit';
import type { DrawKit, Part } from '../kit';

// ═══════════════════════════════════════════════════════════════════
// 몸 자리 도우미 (우두머리 덧그림 공용)
// ═══════════════════════════════════════════════════════════════════

export const TAU = Math.PI * 2;
export const clamp01 = (v: number): number => (v > 0 ? (v < 1 ? v : 1) : 0);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** 0..1 사이에서 부드럽게 */
export const smooth = (v: number): number => {
  const u = clamp01(v);
  return u * u * (3 - 2 * u);
};
/** 숫자가 아니면 d */
export const num = (v: number | undefined, d = 0): number => (v !== undefined && Number.isFinite(v) ? v : d);

/** 단계 번호를 0..last 로 자른다(범위 밖·소수·NaN 이 와도 그림이 깨지지 않게) */
export function phaseOf(phase: number, last: number): number {
  if (!Number.isFinite(phase)) return 0;
  return Math.max(0, Math.min(last, Math.floor(phase)));
}

/** 덧그림이 붙을 몸의 모든 것. 길이 단위는 look.size = 1 */
export interface BodyFrame {
  look: ChickenLook;
  /** 리그가 그린 자세. 구운 장과 같은 시각으로 맞춘 것이라 몸과 어긋나지 않는다 */
  p: Pose;
  a: Anchors;
  /** 깃 달린 몸이면 몸통 뼈대(타원 위 점 `ell` 이 필요할 때) */
  bird: BirdFrame | null;
  /** 몸통 테두리 점들(덧그림을 몸 안으로 자를 때) */
  hull: number[];
  /** 먹선 굵기(size = 1) */
  w: number;
  /** 생김새에서 나온 씨앗 */
  seed: number;
  /** 덧그림 자신이 움직이는 데 쓰는 끊김 없는 시간(초) */
  t: number;
  /** 울음 게이지 0..1 */
  charge: number;
  /** 피격 번쩍임 0..1 */
  flash: number;
  /** 몸에 붙은 색을 번쩍임에 맞춰 희게 */
  tone(c: string): string;
}

/**
 * 렌더러는 몸을 구운 장(동작마다 몇 장)으로 찍는다. 덧그림도 같은 장의 시각으로 자세를 풀어야 몸에 붙는다.
 * 구운 장에는 울음 게이지가 들어가지 않으므로(기본 0.6) 자세도 게이지 없이 푼다.
 */
export function bodyFrame(look: ChickenLook, pose: ChickenPose): BodyFrame {
  const t = Math.max(0, num(pose.t));
  const tq = frameTime(look, pose.anim, animFrame(look, pose.anim, t));
  const p = poseOf(look, pose.anim, tq);
  const seed = lookHash(look) & 0xffff;
  const size = look.size > 0 ? look.size : 1;
  const flash = hitFlash(look, pose.anim, clamp01(num(pose.flash)));
  const { a, bird, hull } = anchorsOf(look.body, p, seed, look.gait ?? 0.5);
  return {
    look,
    p,
    a,
    bird,
    hull,
    w: baseKit.inkWeight(size) / size,
    seed,
    t,
    charge: clamp01(num(pose.charge)),
    flash,
    tone: flash > 0 ? (c) => baseKit.mix(c, P.white, flash) : (c) => c,
  };
}

const GHOST_SPEC: BirdSpec = {
  leg: 0.24, hipX: 0, cx: -0.03, cy: -0.6, rx: 0.27, ry: 0.21, tilt: 0.66, chest: 0.4, rump: 0,
  headR: 0.132, hx: 0.2, hy: -0.868, neck: 1.05, wingLen: 0.32, wingWid: 0.15, combScale: 0.95, tailScale: 0.8, tailAng: -2.3,
  legThick: 0.04, toe: 0.1, stride: 0.1, lift: 0.05, thigh: 0, hackle: false,
};

function birdFrame(p: Pose, seed: number, spec: BirdSpec): { a: Anchors; bird: BirdFrame; hull: number[] } {
  // solveBird · solveLeg 는 자세와 씨앗만 읽는다
  const rc = { pose: p, seed } as Rc;
  const f = solveBird(rc, spec);
  const near = solveLeg(rc, f.legSpec, 0, f.hipX + 0.035, f.hipY);
  const far = solveLeg(rc, f.legSpec, 1, f.hipX - 0.045, f.hipY - 0.005);
  const a = birdAnchors(f, [
    { x: near.ankleX, y: near.ankleY, fx: near.footX, fy: near.footY },
    { x: far.ankleX, y: far.ankleY, fx: far.footX, fy: far.footY },
  ]);
  return { a, bird: f, hull: f.hull };
}

function anchorsOf(body: ChickenBody, p: Pose, seed: number, gait: number): { a: Anchors; bird: BirdFrame | null; hull: number[] } {
  if (isBird(body)) return birdFrame(p, seed, BIRD_SPECS[body]);
  if (body === 'ghost') {
    // 넋은 느리게 오르내리고, 떠갈 때 앞으로 숙인다(chicken/odd.ts drawGhost 와 같은 셈)
    const q: Pose = { ...p, bodyY: p.bodyY + 0.028 * Math.sin(p.t * 2.7), pitch: p.pitch + (p.walk >= 0 ? 0.16 : 0) };
    const r = birdFrame(q, seed, GHOST_SPEC);
    r.a.ankles = [];
    return r;
  }
  if (body === 'egg') {
    // chicken/odd.ts drawEgg 와 같은 셈(다리는 덧그림이 쓰지 않는다)
    const { cx, cy, rot, wide, h } = eggGeo(p, gait);
    const hull = baseKit.jitter(eggPts(cx, cy, wide, h, 0.66, rot), 0.005, seed + 2);
    const head: HeadGeo = { x: cx + Math.sin(rot) * 0.2, y: cy - Math.cos(rot) * 0.2, r: 0.215, rot };
    const a: Anchors = {
      head,
      face: true,
      neck: { x: cx + Math.sin(rot) * 0.02, y: cy + 0.04, ang: -Math.PI / 2 + rot, w: 0.3 },
      chest: { x: cx + 0.29, y: cy + 0.1 },
      back: { x: cx - 0.24, y: cy - 0.16, ang: -2.2 + rot },
      body: { x: cx, y: cy + 0.06, rx: 0.31, ry: 0.36, rot },
      wing: { x: cx - 0.02, y: cy + 0.04, ang: Math.PI - 0.2, len: 0.26 },
      rump: { x: cx - 0.24, y: cy + 0.2, ang: -2.5 },
      ankles: [],
      top: { x: cx + Math.sin(rot) * 0.42, y: cy - Math.cos(rot) * 0.42 },
    };
    return { a, bird: null, hull };
  }
  // 우두머리 덧그림이 쓰지 않는 몸: 암탉 뼈대로 어림한다
  return birdFrame(p, seed, BIRD_SPECS.hen);
}

/**
 * 리그가 몸을 그린 그 좌표로 들어간다: size = 1, 흔들림 · 땅에 묻힘 · 들림 · 기울기 · 늘임까지 같다.
 * 땅에 묻힌 동안은 리그처럼 땅금 아래를 자른다.
 */
export function onBody(g: G, f: BodyFrame, draw: () => void): void {
  const p = f.p;
  const s = f.look.size > 0 ? f.look.size : 1;
  g.save();
  g.scale(s, s);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  if (p.shake !== 0) g.translate(p.shake, 0);
  if (p.sink > 0.002) {
    g.beginPath();
    g.rect(-6, -6, 12, 6.004);
    g.clip();
    g.translate(0, p.sink * 1.12);
  }
  g.translate(0, p.rootY);
  if (p.rot !== 0) g.rotate(p.rot);
  if (p.sx !== 1 || p.sy !== 1) g.scale(p.sx, p.sy);
  draw();
  g.restore();
}

/** 땅에 붙은 것(긁힌 자국, 불, 똬리 그림자): size = 1, 원점 = 발. 몸이 들리거나 기울어도 따라가지 않는다 */
export function onGround(g: G, f: BodyFrame, draw: () => void): void {
  const s = f.look.size > 0 ? f.look.size : 1;
  g.save();
  g.scale(s, s);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  draw();
  g.restore();
}

/** 쓰러진 뒤인가(엔진의 표시 'down': 쓰러지는 연출 동안의 stun · burrow 는 눕는 자세다) */
export const downed = (f: BodyFrame): boolean => bossLookMark(f.look) === 'down';

/**
 * 쓰러진 몸이 가라앉는 동안(down 의 burrow, 품고 앉은 몸의 spawn 끝, 0.95초) 땅에 놓인 덧그림의 진하기: 1 에서 0 으로.
 * 몸은 onBody 가 땅금에서 자르며 잠기므로, 땅의 것(둥지 · 떨군 솔 · 꽂힌 칼 · 새는 빛)만 툭 사라지지 않게 함께 옅게 한다
 */
export function sinkFade(f: BodyFrame): number {
  return 1 - downSink(f.look, f.p.anim, f.t);
}

/** 머리 좌표(r = 1, x 앞, y 아래) → 그림 좌표 */
export function headPts(h: HeadGeo, local: readonly number[]): number[] {
  return baseKit.place(local, h.x, h.y, h.rot, h.r, h.r);
}

export function headPt(h: HeadGeo, lx: number, ly: number): [number, number] {
  const c = Math.cos(h.rot);
  const s = Math.sin(h.rot);
  return [h.x + (lx * c - ly * s) * h.r, h.y + (lx * s + ly * c) * h.r];
}

/** 리그가 그린 머리 원과 같은 꼴(chicken/parts.ts headPath) */
export function headPathOf(k: DrawKit, f: BodyFrame): Path2D {
  const h = f.a.head;
  return k.blob(k.jitter(k.ring(h.x, h.y, h.r, h.r, 10, h.rot), h.r * 0.035, f.seed + 3), 0.55);
}

/** 몸통 꼴(리그가 칠한 몸과 같은 테두리) */
export function hullPathOf(k: DrawKit, f: BodyFrame): Path2D {
  return k.blob(f.hull, 0.5);
}

/** path 바깥에서만 그린다 */
export function outside(g: G, path: Path2D, draw: () => void): void {
  const cut = new Path2D();
  cut.rect(-50, -50, 100, 100);
  cut.addPath(path);
  g.save();
  g.clip(cut, 'evenodd');
  draw();
  g.restore();
}

/** 빛·연기처럼 평평한 반투명 면 하나. 그라데이션은 쓰지 않는다 */
export function flat(g: G, path: Path2D, color: string, a: number): void {
  if (a <= 0.003) return;
  g.save();
  g.globalAlpha = clamp01(a);
  g.fillStyle = color;
  g.fill(path);
  g.restore();
}

/** 덧그림이 닭 몸 둘레보다 더 쓰는 자리: [왼쪽, 오른쪽, 위, 아래], size = 1, 오른쪽을 보는 기준 */
export type OverlayReach = readonly [number, number, number, number];

// ═══════════════════════════════════════════════════════════════════
// 새벽잡이
// ═══════════════════════════════════════════════════════════════════

const LAST_PHASE = 1;

/** 긁힌 흙 줄이 하나씩 느는 시각(초) */
const SCRATCH_AT = [0, 0.3, 0.6] as const;

/** 흙빛: 리그가 흙무더기에 쓰는 색과 같은 집안 */
const EARTH = baseKit.mix(P.henBrown, P.ink, 0.4);
const EARTH_LIT = baseKit.mix(P.henBrown, P.ink, 0.12);
const EARTH_DEEP = baseKit.mix(P.henBrown, P.ink, 0.72);

/** 발 뒤로 긁힌 흙 줄. 세어 볼 수 있게 서로 떨어뜨려 부채꼴로 편다: 줄마다 파인 골과 끝에 밀려 쌓인 흙 */
function scratches(g: G, k: DrawKit, f: BodyFrame): void {
  const t = f.t;
  const w = f.w;
  const ink = f.tone(P.ink);
  const earth = f.tone(EARTH);
  const lit = f.tone(EARTH_LIT);
  const deep = f.tone(EARTH_DEEP);
  for (let i = 0; i < SCRATCH_AT.length; i++) {
    const age = t - SCRATCH_AT[i]!;
    if (age < 0) continue;
    // 긁는 순간 줄이 뒤로 쭉 그어진다(0.1초)
    const grow = smooth(age / 0.1);
    const x0 = -0.2 - i * 0.03;
    const y0 = -0.035 + i * 0.07;
    const len = (0.36 + 0.03 * i) * grow;
    const ex = x0 - len;
    const ey = y0 + 0.03 + i * 0.025;
    const mx = (x0 + ex) / 2;
    const my = (y0 + ey) / 2 + 0.018;
    // 파인 골이 먼저 읽혀야 한다: 짙은 흙 골(가는 먹 테) 위쪽에 밀려 올라간 밝은 흙 입술 한 줄.
    // 두둑을 굵은 먹선으로 두르면 바닥에 놓인 막대기처럼 보여서, 테는 가늘게 둔다
    const groove = k.ribbon([x0, y0, mx, my, ex, ey], 0.062, 0.018, { profile: 'press', seed: f.seed + 40 + i, wobble: 0.25 });
    k.group(g, [{ path: groove, fill: deep }], w * 0.5, ink);
    k.stroke(g, [x0 - 0.01, y0 - 0.026, mx, my - 0.024, ex + 0.04, ey - 0.014], 0.022, 0.006, { color: lit, seed: f.seed + 44 + i, wobble: 0.3, profile: 'press' });
    // 골 끝에 밀려 쌓인 흙
    if (grow > 0.6) {
      const heap = k.blob([ex - 0.05, ey + 0.014, ex - 0.035, ey - 0.024, ex + 0.0, ey - 0.034, ex + 0.03, ey - 0.014, ex + 0.034, ey + 0.014], 0.5);
      k.group(g, [{ path: heap, fill: earth, shade: lit, shadeDx: 0.008, shadeDy: 0.016 }], w * 0.5, ink);
    }
    // 긁힐 때 튄 흙덩이(0.35초 동안 뒤로 날아 떨어진다)
    if (age < 0.35) {
      const u = age / 0.35;
      for (let j = 0; j < 4; j++) {
        const h = k.hash2(i * 7 + j, f.seed);
        const dx = -(0.1 + 0.22 * h) * (0.5 + 0.8 * u);
        const dy = -0.26 * Math.sin(u * Math.PI) * (0.6 + 0.6 * h);
        const r = (0.02 + 0.014 * h) * (1 - 0.4 * u);
        k.group(g, [{ path: k.circle(x0 + dx, y0 + dy, r), fill: j % 2 ? lit : earth }], w * 0.5, ink);
      }
    }
  }
}

/**
 * 벌린 부리 위로 솟는 빛줄 셋. 게이지가 1/3 찰 때마다 하나씩 다 자란다. 양 끝이 뾰족한 북 꼴 빛살.
 * 빛이라 먹선 대신 감빛 테를 두른다(거짓 새벽의 색).
 */
function crowRays(g: G, k: DrawKit, f: BodyFrame): void {
  const h = f.a.head;
  const c = f.charge;
  // 부리 끝(머리 좌표)과 부리가 향하는 쪽
  const [bx, by] = headPt(h, 1.5, -0.05);
  const dir = h.rot - 0.35;
  const edge = f.tone(P.persimmon);
  const body = f.tone(P.dawn);
  const core = f.tone(P.dawnHot);
  const flick = 1 + 0.06 * Math.sin(f.t * 31);
  for (let i = 0; i < 3; i++) {
    const grow = smooth(c * 3 - i);
    if (grow <= 0.01) continue;
    const order = [0, -1, 1][i]!;
    // 길고 가는 쐐기: 짧고 통통하면 머리에 꽂은 깃털처럼 읽힌다
    const ang = dir + order * 0.5;
    const r0 = 0.05;
    const len = (0.4 + (order === 0 ? 0.1 : 0)) * (0.35 + 0.65 * grow) * flick;
    const wide = 0.048 * (0.5 + 0.5 * grow);
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const nx = -sa;
    const ny = ca;
    const x0 = bx + ca * r0;
    const y0 = by + sa * r0;
    const x1 = bx + ca * (r0 + len);
    const y1 = by + sa * (r0 + len);
    const mx = lerp(x0, x1, 0.3);
    const my = lerp(y0, y1, 0.3);
    const spindle = k.poly([x0, y0, mx + nx * wide, my + ny * wide, x1, y1, mx - nx * wide, my - ny * wide]);
    // 먹테를 두르면 잿빛 풀잎처럼 죽고, 붉은 테는 볏에 묻힌다: 감빛 테에 새벽빛 몸, 흰빛 속줄
    k.group(g, [{ path: spindle, fill: body }], f.w * 1.1, edge);
    k.stroke(g, [lerp(x0, x1, 0.1), lerp(y0, y1, 0.1), lerp(x0, x1, 0.72), lerp(y0, y1, 0.72)], wide * 0.7, wide * 0.15, { color: core, smooth: false, seed: f.seed + 70 + i, wobble: 0.1, profile: 'swell' });
  }
}

/**
 * 기절했을 때 머리 위에서 도는 빠진 깃 셋. back = 머리 뒤로 돈 것만.
 * 깃은 옆으로 눕힌 채 살랑거리며 돈다(모로 서면 고리처럼 보여서 뒤집지 않는다).
 */
function lostFeathers(g: G, k: DrawKit, f: BodyFrame, back: boolean): void {
  const h = f.a.head;
  const cx = h.x - 0.02;
  const cy = h.y - h.r * 3.9;
  const spin = f.t * 3.4;
  // 몸깃(적갈)만 쓴다: 검은 꽁지깃은 밤 바닥에 묻히고, 모로 서면 고리처럼 보인다
  const fills = [P.henRust, baseKit.mix(P.henRust, P.ink, 0.25), P.henRust];
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * TAU) / 3;
    const front = Math.sin(a) > 0;
    if (front === back) continue;
    const x = cx + Math.cos(a) * 0.27;
    const y = cy + Math.sin(a) * 0.08;
    const sway = Math.sin(f.t * 6 + i * 2.1) * 0.5;
    const len = 0.21 * (front ? 1 : 0.85);
    const ang = Math.PI * 0.1 + sway;
    const path = k.feather(x - Math.cos(ang) * len * 0.5, y - Math.sin(ang) * len * 0.5, len, len * 0.34, ang, 0.35);
    const fill = f.tone(fills[i]!);
    k.group(g, [{ path, fill, shade: f.tone(baseKit.darken(fills[i]!, 0.25)), shadeDx: 0, shadeDy: 0.02 }], f.w * 0.9, f.tone(P.ink));
    k.stroke(g, [x - Math.cos(ang) * len * 0.45, y - Math.sin(ang) * len * 0.45, x + Math.cos(ang) * len * 0.42, y + Math.sin(ang) * len * 0.42], f.w * 0.7, f.w * 0.3, { color: f.tone(baseKit.darken(fills[i]!, 0.45)), smooth: false, seed: f.seed + 80 + i });
  }
}

/** 단계 1: 한 뼘 더 선 볏. 리그의 왕관 볏과 같은 꼴을 더 높이 세운다. 머리 원 밖에만 칠한다 */
const CROWN = [0.8, -0.4, 0.94, -1.5, 0.5, -1.02, 0.1, -1.82, -0.3, -1.02, -0.74, -1.5, -0.74, -0.4, 0, -0.2];
const COMB_SCALE_ROOSTER = 1.75;

function tallComb(g: G, k: DrawKit, f: BodyFrame): void {
  const h = f.a.head;
  const hs: HeadGeo = { ...h, rot: h.rot * 0.85 };
  // 리그 볏(장닭 1.75 배)보다 확실히 높게: 제 크기에서도 단계가 바뀐 것이 보여야 한다.
  // 전조 때 볏이 서는 만큼은 조금만 따라간다(머리 위에 뜨는 전조 표식과 겹치지 않게)
  const lift = Math.min(f.p.comb, 1.12) * COMB_SCALE_ROOSTER * 1.6;
  const local = CROWN.slice();
  for (let i = 0; i < local.length; i += 2) {
    const up = -0.5 - local[i + 1]!;
    if (up > 0) {
      local[i + 1] = -0.5 - up * lift;
      // 끝이 조금씩 뒤로 젖혀진다(바람을 받는 볏)
      local[i] = local[i]! - up * 0.08;
    }
  }
  const pts = headPts(hs, local);
  const comb = f.tone(P.comb);
  const shade = f.tone(baseKit.darken(P.comb, 0.3));
  const parts: Part[] = [{ path: k.poly(pts), fill: comb, shade, shadeDx: 0.06 * h.r, shadeDy: -0.2 * h.r }];
  for (const i of [1, 3, 5]) parts.push({ path: k.circle(pts[i * 2]!, pts[i * 2 + 1]!, 0.17 * h.r), fill: comb });
  const head = headPathOf(k, f);
  outside(g, head, () => k.group(g, parts, f.w, f.tone(P.ink)));
  // 볏 밑동이 머리에 닿는 자리의 먹선을 되살린다
  k.clipped(g, k.poly(pts), () => {
    g.strokeStyle = f.tone(P.ink);
    g.lineWidth = f.w * 1.3;
    g.stroke(head);
  });
}

/** 단계 1: 며느리발톱에 묶은 붉은 끈. 끝 두 가닥이 뒤로 나부낀다 */
function spurTies(g: G, k: DrawKit, f: BodyFrame): void {
  const p = f.p;
  const moving = p.walk >= 0 || p.anim === 'attack' ? 1 : 0.3;
  f.a.ankles.forEach((ak, i) => {
    const far = i === 1;
    const x = lerp(ak.x, ak.fx, 0.3);
    const y = lerp(ak.y, ak.fy, 0.3);
    const fill = f.tone(far ? baseKit.darken(P.cinnabar, 0.35) : P.cinnabar);
    const ink = f.tone(P.ink);
    // 정강이를 감은 매듭
    const knot = k.ellipse(x, y, 0.03, 0.022, 0.3);
    for (let s = 0; s < 2; s++) {
      const line: number[] = [];
      for (let j = 0; j <= 4; j++) {
        const u = j / 4;
        const wave = Math.sin(u * 5 - f.t * (5 + 6 * moving) + s * 1.7 + i) * 0.02 * u;
        line.push(x - 0.02 - u * (0.12 + 0.03 * s) * (0.6 + 0.4 * moving), y + 0.01 + u * u * (0.05 + 0.03 * s) * (1.4 - moving) + wave);
      }
      k.group(g, [{ path: k.ribbon(line, 0.026, 0.014, { profile: 'even', seed: f.seed + 90 + i * 3 + s, wobble: 0.1 }), fill }], f.w * 0.7, ink);
    }
    k.group(g, [{ path: knot, fill }], f.w * 0.7, ink);
  });
}

const rig: BossOverlayRig = {
  under(g, look, pose, k) {
    // 긁기는 돌진의 전조에만(날개를 드는 windup 에는 없다)
    if (pose.anim !== 'windup' || bossLookMark(look) !== 'charge') return;
    const f = bodyFrame(look, pose);
    onGround(g, f, () => scratches(g, k, f));
  },
  over(g, look, pose, k, phase) {
    const f = bodyFrame(look, pose);
    const ph = phaseOf(phase, LAST_PHASE);
    // 쓰러져 누운 몸 위로는 어지럼의 깃이 돌지 않는다
    const dazed = pose.anim === 'stun' && bossLookMark(look) !== 'down';
    onBody(g, f, () => {
      if (dazed) lostFeathers(g, k, f, true);
      if (ph >= 1 && pose.anim !== 'burrow') {
        tallComb(g, k, f);
        spurTies(g, k, f);
      }
      if (f.charge > 0 && pose.anim === 'crow') crowRays(g, k, f);
      if (dazed) lostFeathers(g, k, f, false);
    });
  },
};

export default rig;

/** 동작마다의 몸 둘레(chickenBounds(look, anim)) 밖으로 더 쓰는 자리. 긁힌 흙 줄도 새벽 기운 안에 든다 */
export const reach: OverlayReach = [0, 0, 0, 0];
