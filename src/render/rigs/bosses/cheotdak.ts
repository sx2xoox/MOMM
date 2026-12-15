/**
 * 첫닭 덧그림 — 끝, 동쪽 끝 가지의 작은 수탉(docs/plan/bosses.md 12장).
 *
 * 생김새는 수수하다(헛첫닭과 같은 look). 덧그림도 가만히 있을 때는 거의 아무것도 더하지 않는다.
 * 울음만이 이 닭의 그림이다: 게이지가 차는 만큼 등 뒤 땅금 아래에서 붉은 해가 떠오르고, 부리 위로 빛줄 셋이 솟고,
 * 몸의 동쪽 가장자리가 새벽빛으로 물든다. 게이지 0 에서는 아무것도 없다(헛첫닭과 리그로 가르지 않는다. 빛줄이 가른다).
 *
 *  under  울 때(crow) 떠오르는 붉은 해. 박차기(돌진) 전조 때만 발톱으로 세 번 긁은 자국(0 / 0.3 / 0.6초).
 *         주저앉을 때(stun) 먼 날개를 퍼덕인다.
 *  over   울 때 빛줄 셋과 동쪽 가장자리의 새벽빛. 주저앉을 때 가까운 날개를 퍼덕이고, 빠진 깃이 떨어지고, 먼지가 인다.
 *         쓰러진 뒤(엔진의 표시 'down') 가라앉는 동안(burrow)도 몸의 것은 그린다(몸과 함께 땅금에서 잠긴다).
 *  단계 1 꼬리깃 하나가 빠져 덜렁인다.
 *  단계 2 볏 끝이 해졌다(찢긴 금과 늘어진 조각).
 *  단계 3 물려받은 닭: 몸빛이 한 톤 밝고(henRust 쪽) 다리에 붉은 끈을 맸다. 이 단계의 spawn 만은 단계 2 모습이다.
 */
import { bossLookMark } from '@/sim/boss';
import { P } from '../../palette';
import type { BossOverlayRig, G } from '../api';
import { kit as baseKit } from '../kit';
import type { DrawKit } from '../kit';
import { fanWing, looseFeather, silhouetteOf } from './huindak';
import type { BodyFrame, OverlayReach } from './saebyeokjabi';
import { bodyFrame, downed, flat, headPathOf, headPt, lerp, onBody, onGround, phaseOf, smooth } from './saebyeokjabi';

const LAST_PHASE = 3;

/** 리그의 수탉 볏 배율(chicken/bird.ts BIRD_SPECS.rooster.combScale) */
const COMB_SCALE = 1.75;

const EARTH = baseKit.mix(P.henBrown, P.ink, 0.4);
const EARTH_LIT = baseKit.mix(P.henBrown, P.ink, 0.12);

// ═══════════════════════════════════════════════════════════════════
// 울음: 해, 빛줄, 동쪽 가장자리
// ═══════════════════════════════════════════════════════════════════

/** 등 뒤 땅금 아래에서 떠오르는 붉은 해. 게이지 1 이면 몸 한가운데 뒤에 걸린다 */
function sun(g: G, k: DrawKit, f: BodyFrame): void {
  const c = smooth(f.charge);
  if (c <= 0.01) return;
  const R = 0.6;
  const cx = -0.06;
  const cy = lerp(R + 0.05, -0.56, c);
  const ink = f.tone(P.ink);
  g.save();
  // 땅금 위로만
  g.beginPath();
  g.rect(-3, -3, 6, 3.01);
  g.clip();
  // 가장자리 빛: 해보다 조금 큰 새벽빛 고리(평평한 면 둘)
  flat(g, k.circle(cx, cy, R * 1.22), P.dawn, 0.18 * c);
  flat(g, k.circle(cx, cy, R * 1.1), P.persimmon, 0.28 * c);
  const disc = k.circle(cx, cy, R);
  k.group(g, [{ path: disc, fill: f.tone(P.vermilion), shade: f.tone(P.cinnabar), shadeDx: 0.05, shadeDy: -0.06 }], f.w * 1.2, ink);
  // 해를 가로지르는 구름 두 줄(먹 갈필)
  k.clipped(g, disc, () => {
    const sway = Math.sin(f.t * 0.9) * 0.04;
    k.dry(g, [cx - R, cy + R * 0.38, cx - R * 0.2 + sway, cy + R * 0.3, cx + R, cy + R * 0.42], R * 0.09, { color: f.tone(P.cinnabar), seed: f.seed + 10, wobble: 0.5 });
    k.dry(g, [cx - R, cy + R * 0.62, cx + R * 0.1 - sway, cy + R * 0.56, cx + R, cy + R * 0.66], R * 0.07, { color: f.tone(P.cinnabar), seed: f.seed + 11, wobble: 0.5 });
  });
  g.restore();
  // 땅금: 해가 땅을 뚫고 오르는 자리
  if (cy + R > 0) {
    const half = Math.sqrt(Math.max(0, R * R - cy * cy));
    if (half > 0.02) k.stroke(g, [cx - half - 0.12, 0, cx + half + 0.12, 0], f.w * 1.4, f.w * 1.4, { color: f.tone(P.dawnHot), seed: f.seed + 12, wobble: 0.2, profile: 'swell' });
  }
}

/** 벌린 부리 위로 솟는 빛줄 셋. 게이지가 1/3 찰 때마다 하나씩 다 자란다(새벽잡이와 같은 집안, 더 길다) */
function rays(g: G, k: DrawKit, f: BodyFrame): void {
  const h = f.a.head;
  const c = f.charge;
  const [bx, by] = headPt(h, 1.5, -0.05);
  const dir = h.rot - 0.35;
  const rim = f.tone(P.cinnabar);
  const flick = 1 + 0.06 * Math.sin(f.t * 31);
  for (let i = 0; i < 3; i++) {
    const grow = smooth(c * 3 - i);
    if (grow <= 0.01) continue;
    const order = [0, -1, 1][i]!;
    const ang = dir + order * 0.55;
    // 진짜와 헛첫닭을 가르는 표시다: 판의 어둠 속, 1 배에서도 빛으로 읽히게 굵고 길다
    const r0 = 0.07;
    const len = (0.42 + (order === 0 ? 0.14 : 0)) * (0.3 + 0.7 * grow) * flick;
    const wide = 0.066 * (0.5 + 0.5 * grow);
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const x0 = bx + ca * r0;
    const y0 = by + sa * r0;
    const x1 = bx + ca * (r0 + len);
    const y1 = by + sa * (r0 + len);
    const mx = lerp(x0, x1, 0.6);
    const my = lerp(y0, y1, 0.6);
    const spindle = k.poly([x0, y0, mx - sa * wide, my + ca * wide, x1, y1, mx + sa * wide, my - ca * wide]);
    // 테는 얇게: 굵은 주사 테가 빛을 덮으면 어둠 속에서 갈색 깃처럼 읽힌다
    k.group(g, [{ path: spindle, fill: f.tone(P.dawn) }], f.w * 0.7, rim);
    k.stroke(g, [lerp(x0, x1, 0.14), lerp(y0, y1, 0.14), lerp(x0, x1, 0.9), lerp(y0, y1, 0.9)], wide * 0.95, wide * 0.2, { color: f.tone(P.dawnHot), smooth: false, seed: f.seed + 20 + i, wobble: 0.1, profile: 'swell' });
  }
}

/**
 * 몸의 동쪽(+x, 세계 기준)이 새벽빛으로 물든다: 몸의 동쪽 절반에 평평한 새벽빛 한 겹, 머리의 동쪽 테두리에 밝은 초승달.
 * east = 덧그림 좌표에서 동쪽이 +1 인지 −1 인지
 */
function eastRim(g: G, k: DrawKit, f: BodyFrame, east: number): void {
  const c = smooth(f.charge);
  if (c <= 0.01) return;
  // 몸의 테두리만 칠하면 서쪽을 볼 때 동쪽 테두리가 날개와 꼬리 밑에 깔려 몸 가운데를 긋는 줄이 된다.
  // 그래서 동쪽 반에 평평한 새벽빛 한 겹을 얹고, 머리에만 밝은 초승달을 둔다
  const sil = silhouetteOf(k, f);
  const mid = f.a.body.x;
  // 빛과 그늘의 경계는 몸을 따라 굽는다(곧은 세로금이 아니다)
  const edge: number[] = [];
  for (let i = 0; i <= 8; i++) {
    const y = -1.4 + i * 0.18;
    edge.push(mid + 0.06 * Math.sin(i * 0.9 + 0.4) + 0.05 * (y + 0.5), y);
  }
  const far = east > 0 ? 3 : -3;
  edge.push(far, 0.2, far, -1.4);
  g.save();
  g.clip(k.poly(edge));
  flat(g, sil, f.tone(P.dawn), 0.34 * c);
  g.restore();
  const head = headPathOf(k, f);
  const d = 0.02 + 0.03 * c;
  k.shade(g, head, f.tone(P.dawnHot), -east * d, 0.008);
}

// ═══════════════════════════════════════════════════════════════════
// 박차기 전조: 발톱으로 세 번 긁는다
// ═══════════════════════════════════════════════════════════════════

const SCRATCH_AT = [0, 0.3, 0.6] as const;

/** 긁을 때마다 발톱 셋이 판 가는 골 세 줄(새벽잡이의 흙 줄보다 가늘고 날카롭다) */
function clawMarks(g: G, k: DrawKit, f: BodyFrame): void {
  const ink = f.tone(P.ink);
  for (let i = 0; i < SCRATCH_AT.length; i++) {
    const age = f.t - SCRATCH_AT[i]!;
    if (age < 0) continue;
    const grow = smooth(age / 0.08);
    // 발 뒤로 부채꼴: 긁을 때마다 조금씩 다른 자리
    const x0 = -0.1 - i * 0.05;
    const y0 = -0.05 + i * 0.065;
    const len = (0.3 + 0.03 * i) * grow;
    const ang = Math.PI - 0.1 + i * 0.12;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    for (let j = 0; j < 3; j++) {
      const off = (j - 1) * 0.034;
      const sx = x0 - sa * off;
      const sy = y0 + ca * off * 0.45;
      const l = len * (1 - Math.abs(j - 1) * 0.15);
      const ex = sx + ca * l;
      const ey = sy + sa * l;
      // 밀려난 흙(밝은 흙) 위에 파인 골(먹)
      k.stroke(g, [sx, sy + 0.008, ex, ey + 0.008], 0.028, 0.01, { color: f.tone(EARTH_LIT), seed: f.seed + 30 + i * 3 + j, wobble: 0.2, profile: 'press' });
      k.stroke(g, [sx, sy, ex, ey], 0.016, 0.004, { color: ink, seed: f.seed + 40 + i * 3 + j, wobble: 0.2, profile: 'press' });
    }
    // 골 끝에 밀려 쌓인 흙
    if (grow > 0.6) {
      const ex = x0 + ca * len;
      const ey = y0 + sa * len;
      const heap = k.blob([ex - 0.05, ey + 0.014, ex - 0.03, ey - 0.026, ex + 0.01, ey - 0.034, ex + 0.03, ey - 0.012, ex + 0.03, ey + 0.016], 0.5);
      k.group(g, [{ path: heap, fill: f.tone(EARTH), shade: f.tone(EARTH_LIT), shadeDx: 0.01, shadeDy: 0.016 }], f.w * 0.7, ink);
    }
    // 긁는 순간 튄 흙
    if (age < 0.3) {
      const u = age / 0.3;
      for (let j = 0; j < 3; j++) {
        const hh = k.hash2(i * 5 + j, f.seed);
        const dx = -(0.08 + 0.18 * hh) * (0.5 + 0.8 * u);
        const dy = -0.2 * Math.sin(u * Math.PI) * (0.6 + 0.6 * hh);
        k.group(g, [{ path: k.circle(x0 + dx, y0 + dy, (0.016 + 0.01 * hh) * (1 - 0.4 * u)), fill: f.tone(j % 2 ? EARTH_LIT : EARTH) }], f.w * 0.6, ink);
      }
    }
  }
}

// ═══════════════════════════════════════════════════════════════════
// 주저앉기: 날개를 퍼덕이며 홰에서 떨어진 모습
// ═══════════════════════════════════════════════════════════════════

function flapWing(g: G, k: DrawKit, f: BodyFrame, far: boolean): void {
  const wa = f.a.wing;
  // 처음 0.6초는 세게, 그 뒤로 지쳐서 느리고 낮게
  const tired = smooth((f.t - 0.6) / 1.2);
  const beat = Math.sin(f.t * lerp(19, 8, tired) + (far ? 0.7 : 0));
  const lift = lerp(1, 0.45, tired);
  fanWing(g, k, {
    x: wa.x + (far ? -0.03 : 0.03),
    y: wa.y - 0.02,
    ang: (far ? -2.35 : -2.1) + beat * 0.5 * lift + (1 - lift) * 0.6,
    len: far ? 0.4 : 0.44,
    side: far ? -1 : 1,
    spread: 0.55 + 0.45 * (0.5 + 0.5 * beat),
    n: 6,
    fill: f.tone(far ? baseKit.darken(P.henRust, 0.18) : P.henRust),
    quill: f.tone(P.henBlack),
    quillAlt: f.tone(far ? P.henBlack : P.henBrown),
    ink: f.tone(P.ink),
    w: f.w,
    seed: f.seed + (far ? 50 : 55),
  });
}

/** 빠진 깃이 팔랑이며 떨어지고, 발밑에 먼지가 인다 */
function fallout(g: G, k: DrawKit, f: BodyFrame): void {
  const ink = f.tone(P.ink);
  const fills = [P.henRust, P.henBlack, P.henBrown];
  for (let i = 0; i < 3; i++) {
    const u = (f.t * 0.55 + i * 0.33) % 1;
    const x = -0.25 + i * 0.22 + Math.sin(f.t * 4 + i * 2) * 0.08;
    const y = -0.95 + u * 0.9;
    const a = f.t * 3 + i * 2.1;
    looseFeather(g, k, x, y, 0.13, a, f.tone(fills[i]!), ink, f.w * 0.8, 0.4);
  }
}

function dust(g: G, k: DrawKit, f: BodyFrame): void {
  const fade = 1 - smooth((f.t - 0.2) / 0.9);
  if (fade <= 0.01) return;
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1;
    const u = smooth(f.t / 0.5);
    const x = side * (0.2 + 0.25 * u + 0.08 * (i >> 1));
    const r = (0.07 + 0.05 * (i >> 1)) * (0.6 + 0.6 * u);
    const path = k.blob(k.jitter(k.ring(x, -r * 0.6, r, r * 0.65, 8), r * 0.2, f.seed + 60 + i), 0.5);
    flat(g, path, f.tone(baseKit.mix(P.henBrown, P.paperShade, 0.55)), 0.38 * fade);
  }
}

// ═══════════════════════════════════════════════════════════════════
// 단계마다
// ═══════════════════════════════════════════════════════════════════

/** 단계 1: 꼬리깃 하나가 빠져 덜렁인다(끝이 땅 쪽으로 처졌다) */
function looseTail(g: G, k: DrawKit, f: BodyFrame): void {
  const r = f.a.rump;
  const swing = Math.sin(f.t * 2.6) * 0.12 + (f.p.anim === 'walk' ? Math.sin(f.t * 9) * 0.1 : 0);
  const ang = 2.15 + swing;
  const len = 0.42;
  const x = r.x - 0.02;
  const y = r.y - 0.06;
  const path = k.feather(x, y, len, 0.1, ang, 0.2);
  k.group(g, [{ path, fill: f.tone(baseKit.mix(P.henBlack, P.henRust, 0.35)), shade: f.tone(P.henBlack), shadeDx: 0.012, shadeDy: -0.012 }], f.w, f.tone(P.ink));
  // 깃가지 결: 깃대에서 비스듬히 두어 줄(칼처럼 보이지 않게 끝을 흩는다)
  for (let i = 0; i < 3; i++) {
    const u = 0.3 + i * 0.2;
    const px = x + Math.cos(ang) * len * u;
    const py = y + Math.sin(ang) * len * u;
    const b = ang + 0.7;
    k.stroke(g, [px, py, px + Math.cos(b) * 0.035, py + Math.sin(b) * 0.035], f.w * 0.7, f.w * 0.3, { color: f.tone(P.henBlack), seed: f.seed + 71 + i });
  }
  // 뿌리의 빈 깃대
  k.stroke(g, [x, y, x + Math.cos(ang) * 0.08, y + Math.sin(ang) * 0.08], f.w * 1.2, f.w * 0.6, { color: f.tone(P.bone), seed: f.seed + 70 });
}

/** 볏 점(머리 좌표, 리그 COMB_SINGLE 기준)을 리그처럼 세운다 */
function combPt(f: BodyFrame, lx: number, ly: number): [number, number] {
  const kk = f.p.comb * COMB_SCALE;
  const lean = -0.04 * (kk - 1);
  const up = -0.5 - ly;
  const x = up > 0 ? lx + lean * up : lx;
  const y = up > 0 ? -0.5 - up * kk : ly;
  const h = f.a.head;
  return headPt({ ...h, rot: h.rot * 0.85 }, x, y);
}

/** 단계 2: 볏 끝이 해졌다. 높은 끝 셋에 찢긴 금, 가운데 끝은 한 조각이 늘어졌다 */
function frayedComb(g: G, k: DrawKit, f: BodyFrame): void {
  const ink = f.tone(P.ink);
  const tips: readonly (readonly [number, number])[] = [
    [0.56, -1.52],
    [0.04, -1.7],
    [-0.5, -1.54],
  ];
  const r = f.a.head.r;
  tips.forEach(([lx, ly], i) => {
    const [x, y] = combPt(f, lx, ly);
    const [bx, by] = combPt(f, lx + 0.05, ly + 0.45);
    // 끝에서 아래로 찢긴 금
    k.stroke(g, [x + r * 0.05, y + r * 0.08, lerp(x, bx, 0.5) - r * 0.08, lerp(y, by, 0.5), bx, by], f.w * 0.9, f.w * 0.3, { color: ink, smooth: false, seed: f.seed + 80 + i });
    // 해진 끝의 톱니
    k.stroke(g, [x - r * 0.12, y + r * 0.1, x - r * 0.04, y + r * 0.02, x + r * 0.03, y + r * 0.12, x + r * 0.1, y + r * 0.03], f.w * 0.8, f.w * 0.8, { color: ink, smooth: false, seed: f.seed + 84 + i });
  });
  // 뜯겨 나간 끝: 검붉게 아문 자리
  const [ax, ay] = combPt(f, 0.56, -1.52);
  const bite = k.poly([ax - r * 0.3, ay - r * 0.05, ax + r * 0.05, ay + r * 0.42, ax + r * 0.35, ay - r * 0.1, ax + r * 0.1, ay - r * 0.3]);
  k.group(g, [{ path: bite, fill: f.tone(baseKit.darken(P.cinnabar, 0.55)) }], f.w * 0.9, ink);
  // 늘어진 조각
  const [x, y] = combPt(f, -0.1, -1.4);
  const flap = Math.sin(f.t * 5) * 0.15;
  const piece = k.poly([x, y, x - r * (0.95 + flap), y + r * 0.55, x - r * 0.75, y + r * 0.95, x - r * 0.1, y + r * 0.6]);
  k.group(g, [{ path: piece, fill: f.tone(baseKit.darken(P.cinnabar, 0.15)), shade: f.tone(baseKit.darken(P.cinnabar, 0.4)), shadeDx: 0, shadeDy: -r * 0.12 }], f.w * 0.9, ink);
}

/** 단계 3: 몸빛이 한 톤 밝다 */
function brighter(g: G, k: DrawKit, f: BodyFrame): void {
  flat(g, silhouetteOf(k, f), f.tone(P.henRust), 0.4);
}

/** 단계 3: 가까운 다리에 맨 붉은 끈. 두 가닥이 나부낀다 */
function legString(g: G, k: DrawKit, f: BodyFrame): void {
  const leg = f.a.ankles[0];
  if (!leg) return;
  const ink = f.tone(P.ink);
  const col = f.tone(P.cinnabar);
  // 발목에서 조금 위(정강이)
  const x = leg.x - 0.005;
  const y = leg.y - 0.07;
  for (let i = 0; i < 2; i++) {
    k.cased(g, [x - 0.035, y - 0.012 + i * 0.026, x + 0.035, y - 0.002 + i * 0.026], 0.016, col, f.w * 0.7, ink, false);
  }
  const speed = f.p.anim === 'walk' ? 12 : 4;
  for (let i = 0; i < 2; i++) {
    const w = Math.sin(f.t * speed + i * 1.7);
    const len = 0.13 + 0.04 * i;
    k.cased(g, [x - 0.03, y + 0.005, x - 0.03 - len * 0.5, y + 0.01 + w * 0.02 + 0.02 * i, x - 0.03 - len, y - 0.005 + w * 0.04 + 0.03 * i], 0.013, col, f.w * 0.7, ink);
  }
}

// ═══════════════════════════════════════════════════════════════════

/** 단계 3 의 spawn 은 단계 2 모습(옮겨 앉기에서 떨어지는 것은 옛 첫닭이다) */
function phaseFor(phase: number, anim: string): number {
  const ph = phaseOf(phase, LAST_PHASE);
  return ph === 3 && anim === 'spawn' ? 2 : ph;
}

const rig: BossOverlayRig = {
  under(g, look, pose, k) {
    const f = bodyFrame(look, pose);
    const anim = f.p.anim;
    if (anim === 'crow') onGround(g, f, () => sun(g, k, f));
    else if (anim === 'windup' && bossLookMark(look) === 'charge') onGround(g, f, () => clawMarks(g, k, f));
    else if (anim === 'stun') onBody(g, f, () => flapWing(g, k, f, true));
  },
  over(g, look, pose, k, phase) {
    const f = bodyFrame(look, pose);
    const anim = f.p.anim;
    // 땅을 파고 들 때는 그리지 않는다. 쓰러져 가라앉을 때(down)는 몸의 것이 몸과 함께 잠긴다
    if (anim === 'burrow' && !downed(f)) return;
    const ph = phaseFor(phase, anim);
    const facing = Number.isFinite(pose.facing) && pose.facing < 0 ? -1 : 1;
    if (anim === 'stun') onGround(g, f, () => dust(g, k, f));
    onBody(g, f, () => {
      if (ph === 3) brighter(g, k, f);
      if (ph === 1 || ph === 2) looseTail(g, k, f);
      if (ph === 2) frayedComb(g, k, f);
      if (ph === 3) legString(g, k, f);
      if (anim === 'crow') {
        eastRim(g, k, f, facing);
        rays(g, k, f);
      }
      if (anim === 'stun') {
        flapWing(g, k, f, false);
        fallout(g, k, f);
      }
    });
  },
};

export default rig;

/** 닭 몸 둘레(chickenBounds) 밖으로 더 쓰는 자리: 떠오른 해와 빛줄도 새벽 기운의 둘레 안에 든다(가짜 캔버스로 잰 값) */
export const reach: OverlayReach = [0, 0, 0, 0];
