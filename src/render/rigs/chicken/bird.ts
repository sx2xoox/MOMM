/**
 * 깃 달린 몸: 암탉 · 장닭 · 병아리 · 씨암탉 · 싸움닭.
 * 몸과 목은 점들을 잇는 꼴 하나, 머리는 원 하나. 비율표(SPECS)만 바꾸면 실루엣이 갈린다.
 */
import type { ChickenBody } from '../../look';
import { kit } from '../kit';
import type { Box } from '../kit';
import { beak, combBack, combFront, eye, headPath, leg, solveLeg, tail, wattle, wingFar, wingNear } from './parts';
import type { LegSpec, WingGeo } from './parts';
import { paintPattern } from './patterns';
import type { Anchors, ExtraPainter, HeadGeo, Rc } from './rc';
import { lerp } from './rc';

export type BirdBody = 'hen' | 'rooster' | 'chick' | 'fat' | 'tall';

export interface BirdSpec {
  /** 엉덩이 관절 높이 = 드러난 다리 길이 */
  leg: number;
  hipX: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** 가슴을 치켜든 각도 */
  tilt: number;
  /** 가슴 내밂 */
  chest: number;
  /** 꽁지 쪽이 뾰족한 정도 */
  rump: number;
  headR: number;
  hx: number;
  hy: number;
  /** 목 굵기 배율 */
  neck: number;
  wingLen: number;
  wingWid: number;
  combScale: number;
  tailScale: number;
  /** 꼬리가 뻗는 방향(화면 각도) */
  tailAng: number;
  legThick: number;
  toe: number;
  stride: number;
  lift: number;
  thigh: number;
  /** 목덜미 깃(장닭의 갈기) */
  hackle: boolean;
}

export const BIRD_SPECS: Record<BirdBody, BirdSpec> = {
  hen: {
    leg: 0.23, hipX: -0.02, cx: -0.05, cy: -0.47, rx: 0.36, ry: 0.275, tilt: 0.14, chest: 0.45, rump: 0.5,
    headR: 0.135, hx: 0.27, hy: -0.865, neck: 1, wingLen: 0.4, wingWid: 0.2, combScale: 0.9, tailScale: 1, tailAng: -2.25,
    legThick: 0.042, toe: 0.1, stride: 0.12, lift: 0.07, thigh: 0, hackle: false,
  },
  rooster: {
    leg: 0.29, hipX: -0.03, cx: -0.06, cy: -0.52, rx: 0.3, ry: 0.225, tilt: 0.5, chest: 0.9, rump: 0.3,
    headR: 0.118, hx: 0.24, hy: -0.882, neck: 1.12, wingLen: 0.36, wingWid: 0.16, combScale: 1.18, tailScale: 1, tailAng: -2.0,
    legThick: 0.042, toe: 0.11, stride: 0.14, lift: 0.085, thigh: 0.55, hackle: true,
  },
  chick: {
    leg: 0.12, hipX: -0.02, cx: -0.04, cy: -0.37, rx: 0.3, ry: 0.27, tilt: 0.1, chest: 0.2, rump: 0.35,
    headR: 0.235, hx: 0.12, hy: -0.765, neck: 1.25, wingLen: 0.24, wingWid: 0.13, combScale: 0.6, tailScale: 0.6, tailAng: -2.4,
    legThick: 0.05, toe: 0.1, stride: 0.08, lift: 0.05, thigh: 0, hackle: false,
  },
  fat: {
    leg: 0.11, hipX: -0.02, cx: -0.04, cy: -0.47, rx: 0.52, ry: 0.4, tilt: 0.06, chest: 0.6, rump: 0.3,
    headR: 0.118, hx: 0.38, hy: -0.882, neck: 1.1, wingLen: 0.5, wingWid: 0.26, combScale: 0.85, tailScale: 0.9, tailAng: -2.45,
    legThick: 0.046, toe: 0.1, stride: 0.075, lift: 0.04, thigh: 0, hackle: false,
  },
  tall: {
    leg: 0.43, hipX: -0.03, cx: -0.07, cy: -0.6, rx: 0.225, ry: 0.148, tilt: 0.92, chest: 0.7, rump: 0.2,
    headR: 0.092, hx: 0.15, hy: -0.908, neck: 0.9, wingLen: 0.27, wingWid: 0.11, combScale: 0.8, tailScale: 0.8, tailAng: -3.3,
    legThick: 0.04, toe: 0.11, stride: 0.17, lift: 0.11, thigh: 0.85, hackle: false,
  },
};

export const isBird = (b: ChickenBody): b is BirdBody => b in BIRD_SPECS;

export interface BirdFrame {
  spec: BirdSpec;
  cx: number;
  cy: number;
  tilt: number;
  head: HeadGeo;
  hull: number[];
  /** 타원 위의 점. deg = 가슴 방향에서 반시계(위쪽)로 잰 각 */
  ell(deg: number, k?: number): [number, number];
  wing: WingGeo;
  rump: [number, number];
  tailAng: number;
  hipX: number;
  hipY: number;
  neckBase: [number, number];
  legSpec: LegSpec;
}

/** 자세에서 몸의 뼈대를 푼다. 넋·뼈닭·뱀꼬리도 이 뼈대를 빌려 쓴다 */
export function solveBird(rc: Rc, spec: BirdSpec): BirdFrame {
  const p = rc.pose;
  const crouch = p.crouch * spec.leg * 0.42;
  const cx = spec.cx + p.bodyX;
  const cy = spec.cy + p.bodyY + crouch;
  const tilt = spec.tilt - p.pitch;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const puff = p.puff;

  const ell = (deg: number, k = 1): [number, number] => {
    const a = (deg * Math.PI) / 180;
    // 가슴은 부풀고 꽁지는 뾰족하다
    const dc = ((((deg + 20) % 360) + 540) % 360) - 180;
    const dr = ((((deg - 172) % 360) + 540) % 360) - 180;
    const shape = 1 + (spec.chest * 0.13 + puff * 0.16) * Math.exp(-((dc / 48) ** 2)) + spec.rump * 0.13 * Math.exp(-((dr / 34) ** 2));
    const lx = Math.cos(a) * spec.rx * k * shape;
    const ly = Math.sin(a) * spec.ry * k * shape;
    return [cx + lx * ct - ly * st, cy - (lx * st + ly * ct)];
  };

  // 머리: 몸이 숙으면 따라 돌고, 자세가 준 만큼 더 움직인다
  const ox = spec.hx - spec.cx;
  const oy = spec.hy - spec.cy;
  const hr = p.pitch * 0.75;
  const head: HeadGeo = {
    x: cx + ox * Math.cos(hr) - oy * Math.sin(hr) + p.headX,
    y: cy + ox * Math.sin(hr) + oy * Math.cos(hr) + p.headY,
    r: spec.headR,
    rot: p.headRot + p.pitch * 0.3,
  };

  const nb = ell(50, 0.5);
  let dx = head.x - nb[0];
  let dy = head.y - nb[1];
  const dl = Math.hypot(dx, dy) || 1;
  dx /= dl;
  dy /= dl;
  // 목의 뒤쪽·앞쪽
  const bx = dy;
  const by = -dx;
  const wb = spec.ry * 0.66 * spec.neck;
  const wh = head.r * 0.84 * spec.neck;
  const wm = lerp(wb, wh, 0.52);
  const mx = lerp(nb[0], head.x, 0.52);
  const my = lerp(nb[1], head.y, 0.52);

  const hull: number[] = [];
  const push = (pt: readonly [number, number]): void => {
    hull.push(pt[0], pt[1]);
  };
  push([head.x + bx * head.r * 0.8 - dx * head.r * 0.1, head.y + by * head.r * 0.8 - dy * head.r * 0.1]);
  push([mx + bx * wm, my + by * wm]);
  for (const deg of [80, 112, 146, 176, 212, 250, 292, 328, 2]) push(ell(deg));
  push([mx - bx * wm * (0.92 + puff * 0.5), my - by * wm * (0.92 + puff * 0.5)]);
  push([head.x - bx * head.r * 0.72 - dx * head.r * 0.22, head.y - by * head.r * 0.72 - dy * head.r * 0.22]);

  const wingRoot = ell(38, 0.42);
  const total = spec.leg * 1.12;
  return {
    spec,
    cx,
    cy,
    tilt,
    head,
    hull: kit.jitter(hull, 0.006, rc.seed + 1),
    ell,
    wing: { x: wingRoot[0], y: wingRoot[1], ang: Math.PI - tilt * 0.75 - 0.16, len: spec.wingLen, wid: spec.wingWid },
    rump: ell(174, 0.86),
    tailAng: spec.tailAng + p.pitch * 0.8,
    hipX: spec.hipX + p.bodyX,
    hipY: -spec.leg + p.bodyY + crouch,
    neckBase: nb,
    legSpec: {
      hipX: spec.hipX,
      hipY: -spec.leg,
      l1: total * 0.54,
      l2: total * 0.46,
      thick: spec.legThick,
      toe: spec.toe,
      stride: spec.stride,
      lift: spec.lift,
      thigh: spec.thigh,
    },
  };
}

export function birdAnchors(f: BirdFrame, ankles: Anchors['ankles']): Anchors {
  const { head, spec } = f;
  const backPt = f.ell(112, 1);
  const chestPt = f.ell(350, 1);
  const na = Math.atan2(head.y - f.neckBase[1], head.x - f.neckBase[0]);
  return {
    head,
    face: true,
    neck: { x: lerp(f.neckBase[0], head.x, 0.6), y: lerp(f.neckBase[1], head.y, 0.6), ang: na, w: lerp(spec.ry * 0.66, head.r * 0.84, 0.6) * spec.neck },
    chest: { x: chestPt[0], y: chestPt[1] },
    back: { x: backPt[0], y: backPt[1], ang: -Math.PI / 2 - f.tilt * 0.6 - 0.35 },
    body: { x: f.cx, y: f.cy, rx: spec.rx, ry: spec.ry, rot: -f.tilt },
    wing: { x: f.wing.x, y: f.wing.y, ang: f.wing.ang, len: f.wing.len },
    rump: { x: f.rump[0], y: f.rump[1], ang: f.tailAng },
    ankles,
    top: { x: head.x, y: head.y - head.r * 1.1 },
  };
}

export function drawBird(rc: Rc, extras: ExtraPainter): Anchors {
  const { g, col, w, pose } = rc;
  const spec = BIRD_SPECS[rc.r.body as BirdBody];
  const f = solveBird(rc, spec);
  const { head } = f;

  const near = solveLeg(rc, f.legSpec, 0, f.hipX + 0.035, f.hipY);
  const far = solveLeg(rc, f.legSpec, 1, f.hipX - 0.045, f.hipY - 0.005);
  const anchors = birdAnchors(f, [
    { x: near.ankleX, y: near.ankleY, fx: near.footX, fy: near.footY },
    { x: far.ankleX, y: far.ankleY, fx: far.footX, fy: far.footY },
  ]);

  extras('back', anchors);
  wingFar(rc, f.wing);
  tail(rc, f.rump[0], f.rump[1], f.tailAng, spec.tailScale);
  leg(rc, f.legSpec, far, true, col.shade);
  if (spec.thigh <= 0) leg(rc, f.legSpec, near, false);
  combBack(rc, head, spec.combScale);
  beak(rc, head);

  // 몸과 머리: 먹을 한 번에 깔아 실루엣 하나로
  const hullPath = kit.blob(f.hull, 0.5);
  const hp = headPath(rc, head);
  kit.outline(g, [hullPath, hp], w, col.outline);
  g.fillStyle = col.body;
  g.fill(hullPath);
  if (col.dark) kit.shade(g, hullPath, col.shade, 0.03, 0.055);
  else kit.shade(g, hullPath, col.shade, 0.055, -0.075);

  const box: Box = [f.cx - spec.rx * 1.25, f.cy - spec.ry * 1.6, f.cx + spec.rx * 1.25, f.cy + spec.ry * 1.25];
  paintPattern(rc, hullPath, box, -f.tilt, 'body');

  if (spec.hackle) hackle(rc, f, hullPath);

  g.fillStyle = col.body;
  g.fill(hp);
  if (!col.dark) kit.shade(g, hp, col.shade, head.r * 0.3, -head.r * 0.34);

  extras('body', anchors);
  if (spec.thigh > 0) leg(rc, f.legSpec, near, false, col.body);

  const wbox: Box = [f.wing.x - f.wing.len * 1.6, f.wing.y - f.wing.len, f.wing.x + f.wing.len * 0.6, f.wing.y + f.wing.len];
  wingNear(rc, f.wing, (path) => paintPattern(rc, path, wbox, -f.tilt, 'wing'));

  wattle(rc, head);
  combFront(rc, head, spec.combScale);
  eye(rc, head);
  extras('head', anchors);
  extras('front', anchors);
  void pose;
  return anchors;
}

/** 장닭의 갈기: 목을 덮고 어깨로 흘러내리는 깃. 끝이 갈라졌다 */
function hackle(rc: Rc, f: BirdFrame, hullPath: Path2D): void {
  const { g, col, w } = rc;
  const { head } = f;
  const s1 = f.ell(96, 1.05);
  const s2 = f.ell(70, 0.5);
  const s3 = f.ell(36, 0.62);
  const s4 = f.ell(14, 0.9);
  const s5 = f.ell(4, 1.1);
  const cape = [
    head.x - head.r * 1.3, head.y - head.r * 0.2,
    s1[0], s1[1],
    lerp(s1[0], s2[0], 0.5) - 0.02, lerp(s1[1], s2[1], 0.5) + 0.05,
    s2[0], s2[1],
    lerp(s2[0], s3[0], 0.5), lerp(s2[1], s3[1], 0.5) + 0.05,
    s3[0], s3[1],
    lerp(s3[0], s4[0], 0.5) + 0.01, lerp(s3[1], s4[1], 0.5) + 0.05,
    s4[0], s4[1],
    s5[0] + 0.04, s5[1],
    head.x + head.r * 1.3, head.y + head.r * 0.4,
  ];
  kit.clipped(g, hullPath, () => {
    g.fillStyle = col.wing;
    g.fill(kit.poly(cape));
    // 깃 끝의 먹선
    const fringe = cape.slice(2, 16);
    kit.stroke(g, fringe, w * 1.1, w * 0.7, { color: col.outline, seed: rc.seed + 41, smooth: false, profile: 'even' });
  });
}
