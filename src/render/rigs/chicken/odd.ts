/**
 * 닭이기는 한데 어딘가 잘못된 몸들:
 * 알(날달걀만 다리가 났다) · 통닭(머리 없이 걷는다) · 뼈닭 · 넋(다리 없이 떠다닌다) · 닭발(발만 걷는다) ·
 * 닭대가리(떠다니는 머리) · 뱀꼬리(장닭 머리의 긴 몸).
 */
import { P } from '../../palette';
import { eggPts, kit } from '../kit';
import type { Box, Part } from '../kit';
import { solveBird } from './bird';
import type { BirdSpec } from './bird';
import { beak, combBack, combFront, eye, headPath, leg, solveLeg, tail, wattle, wingFar, wingNear } from './parts';
import type { LegPose, LegSpec, WingGeo } from './parts';
import { paintPattern } from './patterns';
import type { Anchors, ExtraPainter, HeadGeo, Rc } from './rc';
import type { Pose } from './pose';
import { TAU, clamp01, lerp } from './rc';

export function drawOdd(rc: Rc, extras: ExtraPainter): Anchors {
  switch (rc.r.body) {
    case 'egg':
      return drawEgg(rc, extras);
    case 'roast':
      return drawRoast(rc, extras);
    case 'bone':
      return drawBone(rc, extras);
    case 'ghost':
      return drawGhost(rc, extras);
    case 'feet':
      return drawFeet(rc, extras);
    case 'head':
      return drawHeadOnly(rc, extras);
    default:
      return drawSerpent(rc, extras);
  }
}

// ── 알 ────────────────────────────────────────────────────────────
const EGG_LEG: LegSpec = { hipX: 0, hipY: -0.2, l1: 0.125, l2: 0.105, thick: 0.04, toe: 0.1, stride: 0.085, lift: 0.055, thigh: 0 };
/** 이만큼 총총 걷는 알(gait)만 다리가 났다(날달걀). 나머지 알은 땅에 바로 앉아 구르고 뒤뚱인다 */
export const EGG_LEGS_GAIT = 0.75;
const EGG_H = 0.84;
const EGG_POINT = 0.66;
/** 껍데기 밑동이 가운데에서 내려오는 거리(eggPts 의 아래 반쪽) */
const EGG_BOTTOM = (EGG_H / 2) * (1 - EGG_POINT * 0.08);

/** 알 몸의 뼈대. 리그와 우두머리 덧그림이 같은 셈을 쓴다 */
export interface EggGeo {
  cx: number;
  cy: number;
  rot: number;
  /** 껍데기 폭 · 높이 */
  wide: number;
  h: number;
  legs: boolean;
  hipY: number;
}

export function eggGeo(p: Pose, gait: number): EggGeo {
  const legs = gait >= EGG_LEGS_GAIT;
  const cx = p.bodyX + p.headX * 0.35;
  const rot = p.pitch * 0.9 + p.headRot * 0.28;
  const wide = 0.62 * (1 + p.puff * 0.1);
  if (legs) {
    const crouch = p.crouch * 0.085;
    return { cx, cy: -0.6 + p.bodyY + crouch + p.headY * 0.3, rot, wide, h: EGG_H, legs, hipY: -0.2 + p.bodyY + crouch };
  }
  // 다리 없는 알: 웅크리면 납작해지고, 밑동은 땅에 붙어 있다(걸음의 오르내림은 위로만 뜬다)
  const h = EGG_H * (1 - 0.1 * p.crouch);
  const cy = -h / EGG_H * EGG_BOTTOM + Math.min(0, p.bodyY + p.headY * 0.3);
  return { cx, cy, rot, wide: wide * (1 + 0.06 * p.crouch), h, legs, hipY: cy + h / 2 };
}

function drawEgg(rc: Rc, extras: ExtraPainter): Anchors {
  const { g, col, w, pose: p, r } = rc;
  const { cx, cy, rot, wide, h, legs, hipY } = eggGeo(p, r.gait);
  const pts = kit.jitter(eggPts(cx, cy, wide, h, EGG_POINT, rot), 0.005, rc.seed + 2);
  const shell = kit.blob(pts, 0.5);

  // 알의 윗부분을 머리로 친다: 볏도 눈도 모자도 여기에 붙는다
  const capX = cx + Math.sin(rot) * 0.2;
  const capY = cy - Math.cos(rot) * 0.2;
  const head: HeadGeo = { x: capX, y: capY, r: 0.215, rot };
  const near = legs ? solveLeg(rc, EGG_LEG, 0, cx * 0.8 + 0.035, hipY) : null;
  const far = legs ? solveLeg(rc, EGG_LEG, 1, cx * 0.8 - 0.045, hipY) : null;
  const a: Anchors = {
    head,
    face: true,
    neck: { x: cx + Math.sin(rot) * 0.02, y: cy + 0.04, ang: -Math.PI / 2 + rot, w: 0.3 },
    chest: { x: cx + 0.29, y: cy + 0.1 },
    back: { x: cx - 0.24, y: cy - 0.16, ang: -2.2 + rot },
    body: { x: cx, y: cy + 0.06, rx: 0.31, ry: 0.36, rot },
    wing: { x: cx - 0.02, y: cy + 0.04, ang: Math.PI - 0.2, len: 0.26 },
    rump: { x: cx - 0.24, y: cy + 0.2, ang: -2.5 },
    ankles:
      near && far
        ? [
            { x: near.ankleX, y: near.ankleY, fx: near.footX, fy: near.footY },
            { x: far.ankleX, y: far.ankleY, fx: far.footX, fy: far.footY },
          ]
        : [],
    top: { x: cx + Math.sin(rot) * 0.42, y: cy - Math.cos(rot) * 0.42 },
  };

  extras('back', a);
  tail(rc, a.rump.x, a.rump.y, a.rump.ang, 0.7);
  if (near && far && p.tuck < 0.6) {
    leg(rc, EGG_LEG, far, true);
    leg(rc, EGG_LEG, near, false);
  }
  combBack(rc, head, 0.8);
  beak(rc, head);
  kit.group(g, [{ path: shell, fill: col.body, shade: col.shade, shadeDx: 0.06, shadeDy: -0.085 }], w, col.outline);
  const box: Box = [cx - 0.36, cy - 0.46, cx + 0.36, cy + 0.46];
  paintPattern(rc, shell, box, rot, 'body');
  extras('body', a);
  if (r.wattle) wattle(rc, head);
  combFront(rc, head, 0.8);
  eye(rc, head, [0.42, 0.1]);
  extras('head', a);
  extras('front', a);
  return a;
}

// ── 통닭 ──────────────────────────────────────────────────────────
const ROAST_SPEC: BirdSpec = {
  leg: 0.3, hipX: -0.04, cx: -0.05, cy: -0.59, rx: 0.35, ry: 0.3, tilt: 0.5, chest: 1.0, rump: 0.6,
  headR: 0.085, hx: 0.15, hy: -0.93, neck: 1.25, wingLen: 0.3, wingWid: 0.12, combScale: 0.8, tailScale: 0.7, tailAng: -2.2,
  legThick: 0.04, toe: 0.08, stride: 0.1, lift: 0.05, thigh: 1, hackle: false,
};

/** 접은 날개 살점: 어깨(0,0)에서 뾰족한 끝(1,0)으로 */
const ROAST_WING = [-0.12, 0.0, 0.1, -0.42, 0.52, -0.5, 0.86, -0.2, 1.08, 0.16, 0.7, 0.3, 0.34, 0.46, 0.04, 0.34];

function drawRoast(rc: Rc, extras: ExtraPainter): Anchors {
  const { g, col, w, pose: p } = rc;
  const f = solveBird(rc, ROAST_SPEC);
  const bone = rc.tone(P.bone);
  const head = f.head;

  // 닭다리: 굵은 살 끝에 뼈가 길게 나와 있고, 그 뼈끝으로 걷는다. 무릎이 거의 굽지 않아 장대걸음이 된다
  const lsp: LegSpec = { ...f.legSpec, l1: 0.15, l2: 0.17, stride: 0.1, lift: 0.045 };
  const near = solveLeg(rc, lsp, 0, f.hipX + 0.06, f.hipY - 0.01);
  const far = solveLeg(rc, lsp, 1, f.hipX - 0.07, f.hipY - 0.015);
  const drum = (lp: LegPose, isFar: boolean): void => {
    const fill = isFar ? rc.tone(kit.darken(P.bone, 0.25)) : bone;
    const parts: Part[] = [
      { path: kit.limb(lp.ankleX, lp.ankleY, 0.03, lp.footX, lp.footY - 0.04, 0.028), fill },
      { path: kit.circle(lp.footX - 0.03, lp.footY - 0.034, 0.038), fill },
      { path: kit.circle(lp.footX + 0.032, lp.footY - 0.03, 0.036), fill },
    ];
    kit.group(g, parts, w, col.outline);
    kit.group(
      g,
      [{ path: kit.limb(lp.hipX, lp.hipY, 0.12, lerp(lp.ankleX, lp.footX, 0.12), lerp(lp.ankleY, lp.footY, 0.12), 0.04), fill: isFar ? col.shade : col.body, shade: isFar ? undefined : col.shade, shadeDx: 0.03, shadeDy: -0.03 }],
      w,
      col.outline,
    );
  };

  const a: Anchors = {
    head: { ...head, r: 0.1 },
    face: false,
    neck: { x: lerp(f.neckBase[0], head.x, 0.7), y: lerp(f.neckBase[1], head.y, 0.7), ang: Math.atan2(head.y - f.neckBase[1], head.x - f.neckBase[0]), w: 0.11 },
    chest: { x: f.ell(350)[0], y: f.ell(350)[1] },
    back: { x: f.ell(112)[0], y: f.ell(112)[1], ang: -Math.PI / 2 - f.tilt * 0.6 - 0.35 },
    body: { x: f.cx, y: f.cy, rx: ROAST_SPEC.rx, ry: ROAST_SPEC.ry, rot: -f.tilt },
    wing: { x: f.wing.x, y: f.wing.y, ang: f.wing.ang, len: 0.3 },
    rump: { x: f.rump[0], y: f.rump[1], ang: f.tailAng },
    ankles: [
      { x: near.ankleX, y: near.ankleY, fx: near.footX, fy: near.footY },
      { x: far.ankleX, y: far.ankleY, fx: far.footX, fy: far.footY },
    ],
    top: { x: head.x, y: head.y - 0.1 },
  };

  extras('back', a);
  tail(rc, f.rump[0], f.rump[1], f.tailAng, 0.6);
  drum(far, true);

  const hull = kit.blob(f.hull, 0.5);
  kit.group(g, [{ path: hull, fill: col.body, shade: col.shade, shadeDx: 0.055, shadeDy: -0.075 }], w, col.outline);
  const box: Box = [f.cx - 0.5, f.cy - 0.5, f.cx + 0.5, f.cy + 0.4];
  paintPattern(rc, hull, box, -f.tilt, 'body');

  // 목 그루터기: 잘린 면
  const na = Math.atan2(head.y - f.neckBase[1], head.x - f.neckBase[0]);
  const cut = kit.ellipse(head.x + Math.cos(na) * 0.035, head.y + Math.sin(na) * 0.035, 0.088, 0.05, na + Math.PI / 2);
  kit.group(g, [{ path: cut, fill: rc.tone(kit.lighten(rc.look.palette.body, 0.35)) }], w * 0.8, col.outline);
  g.fillStyle = col.mouth;
  g.fill(kit.ellipse(head.x + Math.cos(na) * 0.04, head.y + Math.sin(na) * 0.04, 0.045, 0.024, na + Math.PI / 2));

  extras('body', a);
  drum(near, false);

  // 깃 뽑힌 날개: 옆구리에 접어 붙인 살점 하나. 펼 깃이 없으니 통째로 들썩인다
  const raise = p.wing;
  const wa = f.wing.ang + 0.2 + (raise >= 0 ? raise * 1.5 : raise * 0.6);
  const flap = kit.blob(kit.place(ROAST_WING, f.wing.x + 0.12, f.wing.y + 0.02, wa, 0.25, -0.15), 0.5);
  kit.group(g, [{ path: flap, fill: col.wing, shade: col.wingShade, shadeDx: 0.02, shadeDy: -0.03 }], w * 0.85, col.outline);

  steam(rc, head.x + Math.cos(na) * 0.06, head.y + Math.sin(na) * 0.06, 0.35 + p.cry * 0.9 + p.alert * 0.4);
  combBack(rc, a.head, 1);
  extras('head', a);
  extras('front', a);
  return a;
}

/** 김: 위로 올라가며 풀리는 가는 띠. 울 때는 주전자처럼 뿜는다 */
function steam(rc: Rc, x: number, y: number, power: number): void {
  const { g, pose } = rc;
  const n = power > 0.8 ? 3 : 2;
  const pale = rc.tone(P.paperLit);
  for (let i = 0; i < n; i++) {
    const cycle = (pose.t * (0.9 + power * 0.8) + i * 0.41) % 1;
    const rise = (0.16 + 0.26 * power) * (0.35 + 0.65 * cycle);
    const lean = (i - (n - 1) / 2) * 0.09;
    const line: number[] = [];
    for (let k = 0; k <= 5; k++) {
      const u = k / 5;
      line.push(x + lean * u + Math.sin(u * 5 + pose.t * 6 + i * 2) * 0.035 * u, y - 0.03 - rise * u);
    }
    g.save();
    g.globalAlpha *= 0.75 * (1 - cycle * 0.7);
    kit.stroke(g, line, 0.03 + 0.02 * power, 0.012, { color: pale, seed: rc.seed + i, profile: 'swell', wobble: 0.2 });
    g.restore();
  }
}

// ── 뼈닭 ──────────────────────────────────────────────────────────
const BONE_SPEC: BirdSpec = {
  leg: 0.27, hipX: -0.03, cx: -0.06, cy: -0.5, rx: 0.3, ry: 0.22, tilt: 0.3, chest: 0.4, rump: 0.3,
  headR: 0.14, hx: 0.26, hy: -0.86, neck: 0.5, wingLen: 0.3, wingWid: 0.14, combScale: 0.85, tailScale: 0.95, tailAng: -2.35,
  legThick: 0.034, toe: 0.1, stride: 0.13, lift: 0.08, thigh: 0, hackle: false,
};

function drawBone(rc: Rc, extras: ExtraPainter): Anchors {
  const { g, col, w, pose: p } = rc;
  const f = solveBird(rc, BONE_SPEC);
  const head = f.head;
  const bone = col.body;
  const boneFar = col.shade;
  // 전조 때 뼈가 달그락거린다
  const rattle = p.alert > 0 ? (i: number): number => (kit.hash2(Math.floor(p.t * 28), i) - 0.5) * 0.016 : (): number => 0;

  const near = solveLeg(rc, f.legSpec, 0, f.hipX + 0.035, f.hipY - 0.02);
  const far = solveLeg(rc, f.legSpec, 1, f.hipX - 0.045, f.hipY - 0.025);
  const a: Anchors = {
    head,
    face: true,
    neck: { x: lerp(f.neckBase[0], head.x, 0.6), y: lerp(f.neckBase[1], head.y, 0.6), ang: Math.atan2(head.y - f.neckBase[1], head.x - f.neckBase[0]), w: 0.07 },
    chest: { x: f.ell(350)[0], y: f.ell(350)[1] },
    back: { x: f.ell(112)[0], y: f.ell(112)[1], ang: -Math.PI / 2 - f.tilt * 0.6 - 0.35 },
    body: { x: f.cx, y: f.cy, rx: BONE_SPEC.rx, ry: BONE_SPEC.ry, rot: -f.tilt },
    wing: { x: f.wing.x, y: f.wing.y, ang: f.wing.ang, len: 0.3 },
    rump: { x: f.rump[0], y: f.rump[1], ang: f.tailAng },
    ankles: [
      { x: near.ankleX, y: near.ankleY, fx: near.footX, fy: near.footY },
      { x: far.ankleX, y: far.ankleY, fx: far.footX, fy: far.footY },
    ],
    top: { x: head.x, y: head.y - head.r * 1.1 },
  };

  const boneLeg = (lp: LegPose, isFar: boolean): void => {
    const saved = { leg: col.leg, legFar: col.legFar };
    col.leg = bone;
    col.legFar = boneFar;
    leg(rc, f.legSpec, lp, isFar);
    col.leg = saved.leg;
    col.legFar = saved.legFar;
    // 마디
    kit.group(g, [{ path: kit.circle(lp.ankleX, lp.ankleY, 0.03), fill: isFar ? boneFar : bone }], w * 0.8, col.outline);
  };

  extras('back', a);
  tail(rc, f.rump[0], f.rump[1], f.tailAng, BONE_SPEC.tailScale);
  boneLeg(far, true);

  // 갈비: 등뼈에서 내려와 가슴뼈로 모인다. 사이로 밤이 비친다
  const spineA = f.ell(170, 0.8);
  const spineB = f.ell(118, 0.9);
  const spineC = f.ell(72, 0.86);
  const keelA = f.ell(318, 0.92);
  const keelB = f.ell(262, 0.82);
  const farRib = new Path2D();
  const nearRib = new Path2D();
  const ribs = 4;
  for (let i = 0; i < ribs; i++) {
    const u = i / (ribs - 1);
    const top = f.ell(lerp(150, 66, u), 0.86);
    const mid = f.ell(lerp(200, 20, u), 0.98 - 0.12 * Math.abs(u - 0.5));
    const end = f.ell(lerp(256, 318, u), 0.86);
    const jx = rattle(i);
    const jy = rattle(i + 9);
    nearRib.moveTo(top[0] + jx, top[1] + jy);
    nearRib.quadraticCurveTo(mid[0] + jx, mid[1] + jy, end[0] + jx, end[1] + jy);
    if (i > 0 && i < ribs - 1) {
      farRib.moveTo(top[0] + 0.04, top[1] + 0.01);
      farRib.quadraticCurveTo(mid[0] + 0.05, mid[1], end[0] + 0.04, end[1] - 0.01);
    }
  }
  const strokeBone = (path: Path2D, width: number, color: string): void => {
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = col.outline;
    g.lineWidth = width + w * 1.5;
    g.stroke(path);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke(path);
    g.restore();
  };
  strokeBone(farRib, 0.028, boneFar);

  // 등뼈와 목뼈
  const spine = kit.curve([f.rump[0], f.rump[1], spineA[0], spineA[1], spineB[0], spineB[1], spineC[0], spineC[1], a.neck.x - 0.02, a.neck.y + 0.03, head.x - head.r * 0.5, head.y + head.r * 0.6]);
  strokeBone(spine, 0.042, bone);
  const keel = kit.curve([keelA[0], keelA[1], lerp(keelA[0], keelB[0], 0.5) + 0.02, lerp(keelA[1], keelB[1], 0.5) + 0.035, keelB[0], keelB[1]]);
  strokeBone(keel, 0.04, bone);
  strokeBone(nearRib, 0.03, bone);
  // 골반
  const hipA = f.ell(190, 0.7);
  const hipB = f.ell(232, 0.84);
  kit.group(g, [{ path: kit.blob([f.rump[0] + 0.02, f.rump[1], hipA[0], hipA[1] - 0.04, f.hipX + 0.05, f.hipY - 0.07, hipB[0], hipB[1]], 0.5), fill: bone, shade: boneFar, shadeDx: 0.03, shadeDy: -0.03 }], w * 0.9, col.outline);
  // 목뼈 마디
  const knobs: Part[] = [];
  for (let i = 1; i <= 3; i++) {
    const u = i / 4;
    knobs.push({ path: kit.circle(lerp(spineC[0], head.x - head.r * 0.4, u) + rattle(20 + i), lerp(spineC[1], head.y + head.r * 0.5, u), 0.034), fill: bone });
  }
  kit.group(g, knobs, w * 0.8, col.outline);

  extras('body', a);
  boneLeg(near, false);

  // 날개뼈: 접힌 ㄱ자
  const raise = p.wing;
  const wa = f.wing.ang + (raise >= 0 ? raise * 1.7 : raise * 0.8);
  const ex = f.wing.x + Math.cos(wa) * 0.2;
  const ey = f.wing.y + Math.sin(wa) * 0.2;
  const fa = wa - 2.0 + clamp01(raise) * 1.5;
  const wx = ex + Math.cos(fa) * 0.17;
  const wy = ey + Math.sin(fa) * 0.17;
  const ta = fa + 0.9;
  const wingBone = new Path2D();
  wingBone.moveTo(f.wing.x, f.wing.y);
  wingBone.lineTo(ex, ey);
  wingBone.lineTo(wx, wy);
  wingBone.lineTo(wx + Math.cos(ta) * 0.1, wy + Math.sin(ta) * 0.1);
  wingBone.moveTo(wx, wy);
  wingBone.lineTo(wx + Math.cos(ta + 0.5) * 0.08, wy + Math.sin(ta + 0.5) * 0.08);
  strokeBone(wingBone, 0.032, bone);

  // 해골
  combBack(rc, head, BONE_SPEC.combScale);
  beak(rc, head);
  const hp = headPath(rc, head);
  kit.group(g, [{ path: hp, fill: bone, shade: boneFar, shadeDx: head.r * 0.3, shadeDy: -head.r * 0.34 }], w, col.outline);
  // 금 하나
  kit.stroke(g, kit.place([-0.5, -0.78, -0.3, -0.42, -0.5, -0.2, -0.26, 0.04], head.x, head.y, head.rot, head.r, head.r), w * 0.7, w * 0.25, { color: col.outline, smooth: false, seed: rc.seed + 51 });
  wattle(rc, head);
  combFront(rc, head, BONE_SPEC.combScale);
  eye(rc, head, [0.28, -0.14]);
  extras('head', a);
  extras('front', a);
  return a;
}

// ── 넋 ────────────────────────────────────────────────────────────
const GHOST_SPEC: BirdSpec = {
  leg: 0.24, hipX: 0, cx: -0.03, cy: -0.6, rx: 0.27, ry: 0.21, tilt: 0.66, chest: 0.4, rump: 0,
  headR: 0.132, hx: 0.2, hy: -0.868, neck: 1.05, wingLen: 0.32, wingWid: 0.15, combScale: 0.95, tailScale: 0.8, tailAng: -2.3,
  legThick: 0.04, toe: 0.1, stride: 0.1, lift: 0.05, thigh: 0, hackle: false,
};

function drawGhost(rc: Rc, extras: ExtraPainter): Anchors {
  const { g, col, w, pose: p } = rc;
  // 떠 있다: 느리게 오르내린다
  const hover = 0.028 * Math.sin(p.t * 2.7);
  const drift = p.walk >= 0 ? 1 : 0;
  const saved = { bodyY: p.bodyY, pitch: p.pitch };
  p.bodyY += hover;
  p.pitch += 0.16 * drift;
  const f = solveBird(rc, GHOST_SPEC);
  p.bodyY = saved.bodyY;
  p.pitch = saved.pitch;
  const head = f.head;

  // 몸 아랫도리는 연기로 풀려 내린다. 땅에 닿기 전에 뒤로 말리며 끊긴다
  const hull = f.hull.slice(0, 2 * 5); // 목덜미 → 등(146°)
  const root = f.ell(196, 0.55);
  const n = 5;
  const upper: number[] = [];
  const lower: number[] = [];
  const speed = 4 + drift * 3;
  const fall = -0.09 - root[1] + hover * 0.6;
  let tipX = 0;
  let tipY = 0;
  for (let k = 1; k <= n; k++) {
    const u = k / n;
    const wave = Math.sin(u * 4.4 - p.t * speed) * 0.04 * u;
    const px = root[0] - (0.03 + 0.2 * u + 0.16 * drift * u) * u + wave - p.tail * 0.12 * u;
    const py = root[1] + fall * u ** 0.8;
    const half = 0.2 * (1 - u) ** 0.9 + 0.007;
    // 뒤 가장자리는 내려가며, 앞 가장자리는 끝에서 몸 쪽으로 되돌아오며 쌓는다
    upper.push(px - half, py - 0.02 * (1 - u));
    lower.unshift(px + half * 1.05, py + 0.03 * (1 - u));
    tipX = px - 0.035;
    tipY = py + 0.04;
  }
  const belly = f.ell(300, 0.96);
  const breast = f.ell(338);
  const front = f.ell(4);
  const all = hull.concat(upper, [tipX, tipY], lower, [belly[0], belly[1], breast[0], breast[1], front[0], front[1]], f.hull.slice(-4));
  const body = kit.blob(all, 0.5);

  const a: Anchors = {
    head,
    face: true,
    neck: { x: lerp(f.neckBase[0], head.x, 0.6), y: lerp(f.neckBase[1], head.y, 0.6), ang: Math.atan2(head.y - f.neckBase[1], head.x - f.neckBase[0]), w: 0.13 },
    chest: { x: front[0], y: front[1] },
    back: { x: f.ell(112)[0], y: f.ell(112)[1], ang: -Math.PI / 2 - f.tilt * 0.6 - 0.35 },
    body: { x: f.cx, y: f.cy, rx: GHOST_SPEC.rx, ry: GHOST_SPEC.ry, rot: -f.tilt },
    wing: { x: f.wing.x, y: f.wing.y, ang: f.wing.ang, len: 0.3 },
    rump: { x: tipX, y: tipY, ang: Math.PI - 0.3 },
    ankles: [],
    top: { x: head.x, y: head.y - head.r * 1.1 },
  };

  extras('back', a);
  // 떨어져 나간 연기 방울
  for (let i = 0; i < 3; i++) {
    const cyc = (p.t * 0.9 + i * 0.37) % 1;
    const px = tipX - 0.05 - cyc * 0.16 - i * 0.02;
    const py = tipY + 0.015 - cyc * 0.07 + Math.sin(p.t * 5 + i * 2) * 0.015;
    const rad = 0.034 * (1 - cyc) + 0.006;
    kit.group(g, [{ path: kit.circle(px, py, rad), fill: col.shade }], w * 0.7, col.outline);
  }
  combBack(rc, head, GHOST_SPEC.combScale);
  beak(rc, head);
  const hp = headPath(rc, head);
  kit.outline(g, [body, hp], w, col.outline);
  g.fillStyle = col.body;
  g.fill(body);
  kit.shade(g, body, col.shade, 0.05, -0.07);
  const box: Box = [f.cx - 0.6, f.cy - 0.45, f.cx + 0.45, f.cy + 0.62];
  paintPattern(rc, body, box, -f.tilt, 'body');
  g.fillStyle = col.body;
  g.fill(hp);
  kit.shade(g, hp, col.shade, head.r * 0.3, -head.r * 0.34);
  extras('body', a);

  // 축 늘어뜨린 날개: 귀신의 손처럼 앞으로 내밀고 끝이 처진다
  const arm = (dx: number, dy: number, fill: string, isFar: boolean): void => {
    const sx = f.ell(24, 0.62)[0] + dx;
    const sy = f.ell(24, 0.62)[1] + dy;
    const lift = -p.wing * 1.25 + (isFar ? -0.12 : 0);
    const droop = p.wing < 0 ? 1 : 0;
    const dir = 0.32 + lift + droop * 0.9;
    const ex = sx + Math.cos(dir) * 0.17;
    const ey = sy + Math.sin(dir) * 0.17;
    const wx = ex + Math.cos(dir - 0.3) * 0.1;
    const wy = ey + Math.sin(dir - 0.3) * 0.1;
    const sway = Math.sin(p.t * 3.1 + (isFar ? 1.4 : 0)) * 0.05;
    const hx2 = wx + 0.025 + sway;
    const hy2 = wy + 0.17;
    const path = kit.ribbon([sx, sy, ex, ey, wx, wy, hx2, hy2], 0.13, 0.03, { profile: 'press', seed: rc.seed + (isFar ? 61 : 60), wobble: 0.12 });
    kit.group(g, [{ path, fill }], w * 0.9, col.outline);
  };
  arm(0.05, -0.02, col.shade, true);
  arm(0, 0, col.wing, false);

  wattle(rc, head);
  combFront(rc, head, GHOST_SPEC.combScale);
  eye(rc, head);
  extras('head', a);
  extras('front', a);
  return a;
}

// ── 닭발 ──────────────────────────────────────────────────────────

function drawFeet(rc: Rc, extras: ExtraPainter): Anchors {
  const { g, col, w, pose: p } = rc;
  const bone = rc.tone(P.bone);
  const claw = rc.tone(kit.darken(rc.look.palette.leg ?? rc.look.palette.body, 0.62));
  const len = 0.78;
  const stride = 0.17;

  interface Foot {
    hx: number;
    hy: number;
    tx: number;
    ty: number;
    air: number;
    tap: number;
  }
  const solve = (which: 0 | 1): Foot => {
    const base = which === 0 ? 0.15 : -0.17;
    let hx = base + p.splay * (which === 0 ? 0.08 : -0.08);
    let hy = 0;
    let air = 0;
    let tap = 0;
    if (p.walk >= 0 && p.stride > 0) {
      const q = p.walk + (which === 0 ? 0 : 0.5);
      const u = q - Math.floor(q);
      if (u < 0.55) hx = base * 0.4 + stride * p.stride * (1 - (2 * u) / 0.55);
      else {
        const s = (u - 0.55) / 0.45;
        const e = s * s * (3 - 2 * s);
        air = Math.sin(s * Math.PI);
        hx = base * 0.4 + stride * p.stride * (-1 + 2 * e);
        hy = -0.2 * air;
      }
    }
    if (which === 0) {
      // 가까운 발이 표정을 맡는다: 뒤로 젖혔다가(전조) 내지르고(공격) 까딱거린다(가만히)
      hx += p.headX * 1.1 + p.bodyX * 0.9;
      const cocked = p.alert * 0.26;
      const kick = p.anim === 'attack' ? Math.max(0, 0.2 * (p.stride / 1.25) - p.headY) * 1.3 : 0;
      hy -= cocked + kick;
      air = Math.max(air, clamp01((cocked + kick) * 5));
      if (p.anim === 'idle') tap = clamp01(p.headRot / 0.26);
    } else {
      hx += p.bodyX * 0.25;
    }
    // 까치발(울음)
    const tiptoe = p.cry * 0.09;
    hy -= tiptoe * 0.4;
    if (p.tuck > 0) air = Math.max(air, p.tuck);
    // 정강이 끝: 발이 앞에 있으면 뒤로, 뒤에 있으면 앞으로 기운다
    // 두 정강이는 위에서 모인다: 보이지 않는 엉덩이에 달린 한 쌍으로 읽힌다
    const lean = (which === 0 ? -0.1 : 0.1) + (base * 0.4 - hx) * 0.45 + p.pitch * 0.25 + (which === 0 ? -p.alert * 0.1 : p.alert * 0.03) + p.rot * (which === 0 ? 0.6 : -0.6);
    const drop = p.crouch * 0.05 * (which === 1 ? 1 : 0.3);
    return { hx, hy, tx: hx + lean, ty: hy - len + drop + p.bodyY - tiptoe, air, tap };
  };

  const paint = (ft: Foot, isFar: boolean): void => {
    const fill = isFar ? col.shade : col.body;
    const ang = Math.atan2(ft.hy - ft.ty, ft.hx - ft.tx);
    // 발가락 넷. 든 발은 오므리고, 전조 때는 쫙 편다
    const curl = ft.air * 0.8 - p.alert * (isFar ? 0 : 0.5) - ft.tap * 0.5;
    const spread = 1 + p.alert * (isFar ? 0 : 0.35) + p.cry * 0.3;
    const toes: [number, number][] = [
      [-0.52 * spread + curl, 0.29],
      [0.02 + curl, 0.37],
      [0.55 * spread + curl, 0.27],
      [Math.PI - 0.25 - curl * 0.5, 0.17],
    ];
    const parts: Part[] = [];
    const claws: Part[] = [];
    for (const [ta, tl] of toes) {
      const ex = ft.hx + Math.cos(ta) * tl;
      const ey = ft.hy + Math.sin(ta) * tl * 0.62 - ft.tap * 0.07 * (ta < 1 ? 1 : 0);
      parts.push({ path: kit.limb(ft.hx, ft.hy - 0.01, 0.05, ex, ey, 0.027), fill });
      // 발톱
      const cx2 = ex + Math.cos(ta + 0.3) * 0.09;
      const cy2 = ey + Math.sin(ta + 0.3) * 0.07;
      const nx = -Math.sin(ta) * 0.024;
      const ny = Math.cos(ta) * 0.024;
      claws.push({ path: kit.poly([ex - nx, ey - ny, cx2, cy2, ex + nx, ey + ny]), fill: claw });
    }
    kit.group(g, claws, w * 0.8, col.outline);
    // 정강이: 위가 가늘고 발 쪽이 굵다. 발바닥 둥근 살
    const shank = kit.limb(ft.tx, ft.ty, 0.05, ft.hx, ft.hy - 0.03, 0.07);
    parts.push({ path: shank, fill, shade: isFar ? undefined : col.shade, shadeDx: 0.035, shadeDy: -0.01 });
    kit.group(g, parts, w, col.outline);
    // 비늘: 정강이를 가로지르는 짧은 금
    kit.clipped(g, shank, () => {
      for (let i = 1; i <= 5; i++) {
        const u = i / 6;
        const mx = lerp(ft.tx, ft.hx, u);
        const my = lerp(ft.ty, ft.hy, u);
        const nx = Math.cos(ang + Math.PI / 2) * 0.09;
        const ny = Math.sin(ang + Math.PI / 2) * 0.09;
        kit.stroke(g, [mx - nx, my - ny + 0.012, mx, my + 0.02, mx + nx, my + ny - 0.006], w * 0.8, w * 0.5, { color: isFar ? col.outline : col.mark, seed: rc.seed + i, profile: 'even' });
      }
    });
    // 잘린 끝: 뼈가 보인다
    const cut = kit.ellipse(ft.tx, ft.ty, 0.054, 0.032, ang - Math.PI / 2);
    kit.group(g, [{ path: cut, fill: bone }], w * 0.85, col.outline);
    g.fillStyle = col.mouth;
    g.fill(kit.ellipse(ft.tx, ft.ty, 0.026, 0.014, ang - Math.PI / 2));
  };

  const near = solve(0);
  const far = solve(1);
  const head: HeadGeo = { x: near.tx, y: near.ty - 0.03, r: 0.1, rot: 0 };
  const a: Anchors = {
    head,
    face: false,
    neck: { x: lerp(near.tx, near.hx, 0.25), y: lerp(near.ty, near.hy, 0.25), ang: -Math.PI / 2, w: 0.13 },
    chest: { x: near.tx + 0.08, y: lerp(near.ty, near.hy, 0.4) },
    back: { x: far.tx - 0.04, y: far.ty + 0.14, ang: -2.4 },
    body: { x: lerp(near.tx, far.tx, 0.5), y: -0.5, rx: 0.2, ry: 0.28, rot: 0 },
    wing: { x: near.tx, y: -0.55, ang: Math.PI, len: 0.2 },
    rump: { x: far.tx - 0.05, y: far.ty + 0.2, ang: -2.6 },
    ankles: [
      { x: lerp(near.tx, near.hx, 0.72), y: lerp(near.ty, near.hy, 0.72), fx: near.hx, fy: near.hy },
      { x: lerp(far.tx, far.hx, 0.72), y: lerp(far.ty, far.hy, 0.72), fx: far.hx, fy: far.hy },
    ],
    top: { x: near.tx, y: near.ty - 0.06 },
  };

  extras('back', a);
  paint(far, true);
  extras('body', a);
  paint(near, false);
  combBack(rc, head, 1);
  extras('head', a);
  extras('front', a);
  return a;
}

// ── 닭대가리 ──────────────────────────────────────────────────────

function drawHeadOnly(rc: Rc, extras: ExtraPainter): Anchors {
  const { g, col, w, pose: p } = rc;
  const hover = 0.03 * Math.sin(p.t * 3.1);
  const drift = p.walk >= 0 ? 1 : 0;
  const R = 0.33;
  const cx = 0.0 + p.bodyX + p.headX * 1.1;
  const cy = -0.6 + hover + p.bodyY + p.headY * 0.9 + p.crouch * 0.06;
  const rot = p.headRot * 0.9 + p.pitch * 0.8 + 0.12 * drift;
  const head: HeadGeo = { x: cx, y: cy, r: R, rot };
  // 떠다니는 머리는 물기 전에 입을 벌린다
  const savedBeak = p.beak;
  p.beak = Math.max(p.beak, p.alert * 0.7);

  // 목 그루터기: 뒤 아래로 너덜너덜한 깃
  const sa = rot + 2.05;
  const sx = cx + Math.cos(sa) * R * 0.82;
  const sy = cy + Math.sin(sa) * R * 0.82;
  const a: Anchors = {
    head,
    face: true,
    neck: { x: sx, y: sy, ang: sa + Math.PI, w: 0.26 },
    chest: { x: cx + R * 0.5, y: cy + R * 0.9 },
    back: { x: cx - R * 0.9, y: cy - R * 0.2, ang: -2.6 },
    body: { x: cx, y: cy, rx: R, ry: R, rot },
    wing: { x: cx - R * 0.2, y: cy + R * 0.2, ang: Math.PI, len: 0.2 },
    rump: { x: sx - 0.05, y: sy + 0.08, ang: sa },
    ankles: [],
    top: { x: cx, y: cy - R * 1.08 },
  };
  extras('back', a);

  const collar: number[] = [];
  const tips = 6;
  const sway = Math.sin(p.t * 4) * 0.02 - p.headX * 0.3;
  for (let i = 0; i <= tips; i++) {
    const u = i / tips;
    const ang = sa - 0.95 + u * 1.9;
    const inner = R * 0.78;
    collar.push(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
    if (i < tips) {
      const am = ang + 0.95 / tips;
      const out = R * (1.22 + 0.18 * kit.hash2(i, rc.seed + 70)) + (i % 2 ? 0.03 : 0);
      collar.push(cx + Math.cos(am) * out + sway * (out - inner) * 6, cy + Math.sin(am) * out + 0.03);
    }
  }
  collar.push(cx, cy);
  // 등뼈 끝
  const bx = cx + Math.cos(sa) * R * 1.32 + sway;
  const by = cy + Math.sin(sa) * R * 1.32 + 0.02;
  kit.group(
    g,
    [
      { path: kit.limb(sx, sy, 0.034, bx, by, 0.028), fill: rc.tone(P.bone) },
      { path: kit.circle(bx, by, 0.04), fill: rc.tone(P.bone) },
    ],
    w * 0.9,
    col.outline,
  );
  kit.group(g, [{ path: kit.poly(collar), fill: col.wing, shade: col.wingShade, shadeDx: 0.03, shadeDy: -0.04 }], w, col.outline);

  combBack(rc, head, 1);
  beak(rc, head);
  const hp = headPath(rc, head);
  kit.group(g, [{ path: hp, fill: col.body, shade: col.shade, shadeDx: R * 0.2, shadeDy: -R * 0.24 }], w, col.outline);
  const box: Box = [cx - R, cy - R, cx + R, cy + R];
  paintPattern(rc, hp, box, rot, 'body');
  extras('body', a);
  wattle(rc, head);
  combFront(rc, head, 1);
  eye(rc, head, [0.28, -0.16]);
  extras('head', a);
  extras('front', a);
  p.beak = savedBeak;
  return a;
}

// ── 뱀꼬리 ────────────────────────────────────────────────────────

function drawSerpent(rc: Rc, extras: ExtraPainter): Anchors {
  const { g, col, w, pose: p } = rc;
  const R = 0.118;
  // 머리: 치켜든 목 끝. 내지를 때는 뱀처럼 멀리 뻗는다
  const strike = p.anim === 'attack' ? 1.9 : 1;
  const sway = p.walk >= 0 ? Math.sin(p.walk * TAU) * 0.03 : Math.sin(p.t * 1.7) * 0.015;
  const head: HeadGeo = {
    x: 0.26 + p.bodyX * 0.6 + p.headX * strike + sway,
    y: -0.87 + p.bodyY + p.headY * strike * 1.2 + p.crouch * 0.1,
    r: R,
    rot: p.headRot + p.pitch * 0.3,
  };
  const chestX = 0.08 + p.bodyX * 0.8 + sway * 0.5;
  const chestY = -0.44 + p.bodyY + p.crouch * 0.1 - p.pitch * 0.1;
  const flare = 1 + p.alert * 0.45 + p.cry * 0.35;

  // 가운데 선: 머리 → 목 → 가슴 → 배 → 땅 → 물결치는 꼬리
  const phase = p.walk >= 0 ? p.walk * TAU : p.t * 1.6;
  const wave = p.walk >= 0 ? 1 : 0.55;
  const line: number[] = [];
  const width: number[] = [];
  const add = (x: number, y: number, wd: number): void => {
    line.push(x, y);
    width.push(wd);
  };
  // 목은 S 로 굽는다: 가슴에서 뒤로 물렀다가 머리로 나간다
  const nx = lerp(chestX, head.x, 0.5) - 0.11 - p.alert * 0.05;
  const ny = lerp(chestY, head.y, 0.55);
  add(head.x - 0.02, head.y + 0.03, 0.19 * (1 + (flare - 1) * 0.4));
  add(nx, ny, 0.21 * flare);
  add(chestX, chestY, 0.34 * (1 + p.puff * 0.2));
  add(chestX - 0.1, -0.2, 0.3);
  add(-0.3, -0.105, 0.23);
  // 꼬리가 없는 뱀(계룡)은 몸이 마디(따로 선 닭)로 이어진다: 리그는 땅으로 파고드는 짧은 밑동만 그린다
  const coiled = rc.r.tail === 'none';
  const seg = coiled ? 2 : 7;
  const tailLen = coiled ? 0.22 : 1.2;
  for (let k = 1; k <= seg; k++) {
    const u = k / seg;
    const wd = lerp(0.21, 0.035, u ** 0.9);
    const hump = (0.5 - 0.5 * Math.cos(u * 9.5 - phase)) * 0.13 * wave * (1 - u * 0.4);
    add(-0.3 - tailLen * u, -wd / 2 - 0.004 - hump - p.tail * 0.18 * u * u, wd);
  }
  const pts = kit.sample(line, false, 4);
  const count = pts.length >> 1;
  const top: number[] = [];
  const bot: number[] = [];
  const mid: number[] = [];
  for (let i = 0; i < count; i++) {
    const i0 = Math.max(0, i - 1);
    const i1 = Math.min(count - 1, i + 1);
    let tx = pts[i1 * 2]! - pts[i0 * 2]!;
    let ty = pts[i1 * 2 + 1]! - pts[i0 * 2 + 1]!;
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    // 굵기를 마디 사이에서 잇는다
    const fpos = (i / (count - 1)) * (width.length - 1);
    const fi = Math.min(width.length - 2, Math.floor(fpos));
    const half = lerp(width[fi]!, width[fi + 1]!, fpos - fi) / 2;
    // 진행 방향의 오른쪽(화면에서 뒤·위쪽) = 등, 왼쪽 = 배
    top.push(pts[i * 2]! + ty * half, pts[i * 2 + 1]! - tx * half);
    bot.push(pts[i * 2]! - ty * half, pts[i * 2 + 1]! + tx * half);
    mid.push(pts[i * 2]! - ty * half * 0.42, pts[i * 2 + 1]! + tx * half * 0.42);
  }
  const outlinePts: number[] = top.slice();
  for (let i = count - 1; i >= 0; i--) outlinePts.push(bot[i * 2]!, bot[i * 2 + 1]!);
  const tube = kit.poly(outlinePts);
  const tipX = pts[(count - 1) * 2]!;
  const tipY = pts[(count - 1) * 2 + 1]!;

  const a: Anchors = {
    head,
    face: true,
    neck: { x: lerp(nx, head.x, 0.45), y: lerp(ny, head.y, 0.45), ang: Math.atan2(head.y - ny, head.x - nx), w: 0.11 },
    chest: { x: chestX + 0.17, y: chestY + 0.02 },
    back: { x: chestX - 0.17, y: chestY - 0.04, ang: -2.5 },
    body: { x: chestX, y: chestY + 0.03, rx: 0.19, ry: 0.24, rot: -1.2 },
    wing: { x: chestX + 0.0, y: chestY - 0.05, ang: Math.PI - 0.95, len: 0.3 },
    rump: { x: tipX, y: tipY, ang: Math.PI + 0.25 },
    ankles: [],
    top: { x: head.x, y: head.y - R * 1.1 },
  };

  extras('back', a);
  const wg: WingGeo = { x: a.wing.x, y: a.wing.y, ang: a.wing.ang, len: 0.3, wid: 0.13 };
  wingFar(rc, wg);
  tail(rc, tipX + 0.03, tipY, a.rump.ang, 0.62);

  // 등지느러미처럼 선 작은 볏들
  const fins: Part[] = [];
  for (let i = 10; i < count - 3; i += 3) {
    const u = i / count;
    const fx = top[i * 2]!;
    const fy = top[i * 2 + 1]!;
    const size = 0.085 * (1 - u * 0.55) * (1 + p.alert * 0.4);
    const dx = top[(i + 1) * 2]! - top[(i - 1) * 2]!;
    const dy = top[(i + 1) * 2 + 1]! - top[(i - 1) * 2 + 1]!;
    const dl = Math.hypot(dx, dy) || 1;
    // 등의 바깥쪽
    const ox = dy / dl;
    const oy = -dx / dl;
    fins.push({
      path: kit.poly([fx - (dx / dl) * size * 0.55, fy - (dy / dl) * size * 0.55, fx + ox * size - (dx / dl) * size * 0.3, fy + oy * size - (dy / dl) * size * 0.3, fx + (dx / dl) * size * 0.55, fy + (dy / dl) * size * 0.55]),
      fill: col.comb,
    });
  }
  kit.group(g, fins, w * 0.9, col.outline);

  combBack(rc, head, 1.15);
  beak(rc, head);
  const hp = headPath(rc, head);
  kit.outline(g, [tube, hp], w, col.outline);
  g.fillStyle = col.body;
  g.fill(tube);
  kit.shade(g, tube, col.shade, 0.0, -0.075);
  // 배 비늘: 밝은 띠와 가로금
  const bellyPts: number[] = bot.slice();
  for (let i = count - 1; i >= 0; i--) bellyPts.push(mid[i * 2]!, mid[i * 2 + 1]!);
  const belly = kit.poly(bellyPts);
  g.fillStyle = rc.tone(kit.lighten(rc.look.palette.body, col.dark ? 0.22 : 0.42));
  g.fill(belly);
  kit.clipped(g, belly, () => {
    for (let i = 3; i < count - 1; i += 2) {
      kit.stroke(g, [bot[i * 2]!, bot[i * 2 + 1]!, mid[i * 2]! + 0.01, mid[i * 2 + 1]!], w * 0.75, w * 0.5, { color: col.outline, smooth: false, seed: rc.seed + i, profile: 'even' });
    }
  });
  const box: Box = [-1.6, -1.0, 0.5, 0.02];
  kit.clipped(g, tube, () => {
    // 무늬는 등 쪽에만
    const back: number[] = top.slice();
    for (let i = count - 1; i >= 0; i--) back.push(mid[i * 2]!, mid[i * 2 + 1]!);
    paintPattern(rc, kit.poly(back), box, 0, 'body');
  });
  g.fillStyle = col.body;
  g.fill(hp);
  if (!col.dark) kit.shade(g, hp, col.shade, R * 0.3, -R * 0.34);

  extras('body', a);
  wingNear(rc, wg);
  wattle(rc, head);
  combFront(rc, head, 1.15);
  eye(rc, head);
  extras('head', a);
  extras('front', a);
  return a;
}
