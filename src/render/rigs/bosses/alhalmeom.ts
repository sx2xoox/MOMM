/**
 * 알할멈 덧그림 — 둥지에서 안 나오는 늙은 암탉(docs/plan/bosses.md 3장).
 *
 *  under  엉덩이 밑에 끼고 다니는 납작한 짚 둥지.
 *  over   둥지 앞 테(둥지에 앉은 채 다닌다), 머릿수건과 뒤통수 매듭, 날개 밑에 낀 왕란.
 *         전조(windup) 때 엉덩이 밑으로 알 하나가 반쯤 나온다. 숨 고르기(stun) 때 날개를 들어 얼굴에 부채질한다.
 *  쓰러진 뒤(엔진의 표시 'down') 누운 몸에서는 부채질하지 않고, 가라앉는 동안(burrow) 둥지가 몸과 함께 옅어진다.
 *  단계 1 머릿수건이 풀려 뒤로 밀리고 한 자락이 늘어진다. 둥지 짚이 삐져나온다.
 *  단계 2 날개 밑 왕란 자리가 비었다(눌린 자리와 솜털만 남았다).
 */
import { P } from '../../palette';
import type { BossOverlayRig, G } from '../api';
import type { HeadGeo } from '../chicken/rc';
import type { DrawKit } from '../kit';
import type { BodyFrame, OverlayReach } from './saebyeokjabi';
import { TAU, bodyFrame, downed, headPathOf, headPt, headPts, hullPathOf, onBody, onGround, outside, phaseOf, sinkFade, smooth } from './saebyeokjabi';

const LAST_PHASE = 2;

/** 지푸라기 */
const STRAW = P.paperAged;
const STRAW_DARK = P.paperShade;
const STRAW_LINE = P.henBrown;

/** 리그의 접은 날개 꼴(chicken/parts.ts WING_FOLDED) */
const WING_FOLDED = [-0.1, 0.02, 0.1, -0.46, 0.5, -0.52, 0.84, -0.3, 1.02, 0.08, 0.76, 0.42, 0.4, 0.56, 0.08, 0.42];
const WING_EDGE = [0.02, 0.36, 0.4, 0.58, 0.78, 0.44, 1.03, 0.06, 0.86, -0.26];

/** 둥지 자리(땅): 엉덩이 밑에서 뒤로 조금 더 나간다 */
const NEST = { x: -0.14, y: -0.03, rx: 0.6, ry: 0.12 };

function nestBack(g: G, k: DrawKit, f: BodyFrame, messy: boolean): void {
  const n = NEST;
  const ink = f.tone(P.ink);
  const straw = f.tone(STRAW);
  const dark = f.tone(STRAW_DARK);
  // 삐져나온 짚(둥지 뒤로 부챗살처럼)
  const strands = messy ? 11 : 5;
  for (let i = 0; i < strands; i++) {
    const h = k.hash2(i, f.seed + 300);
    const a = Math.PI * (0.92 + 0.5 * (i / Math.max(1, strands - 1))) + (h - 0.5) * 0.25;
    const len = (messy ? 0.13 : 0.07) + 0.07 * h;
    const x0 = n.x + Math.cos(a) * n.rx * 0.9;
    const y0 = n.y + Math.sin(a) * n.ry * 0.8;
    const x1 = x0 + Math.cos(a) * len;
    const y1 = y0 + Math.sin(a) * len * 0.6 - (messy ? 0.05 * h : 0.01);
    k.stroke(g, [x0, y0, x1, y1], 0.026, 0.008, { color: ink, seed: f.seed + 310 + i, smooth: false });
    k.stroke(g, [x0, y0, x1, y1], 0.014, 0.004, { color: i % 2 ? straw : dark, seed: f.seed + 310 + i, smooth: false });
  }
  const ring = k.blob(k.jitter(k.ring(n.x, n.y, n.rx, n.ry, 18, 0), 0.012, f.seed + 305), 0.5);
  k.group(g, [{ path: ring, fill: straw, shade: dark, shadeDx: 0, shadeDy: -0.035 }], f.w, ink);
  // 둥지 속 오목한 자리
  k.group(g, [{ path: k.ellipse(n.x + 0.02, n.y - 0.02, n.rx * 0.72, n.ry * 0.5, 0), fill: dark }], f.w * 0.7, f.tone(STRAW_LINE));
}

/** 둥지 앞 테: 발 앞(아래)으로 지나가는 짚 똬리. 할멈이 둥지에 앉은 채 다닌다는 것이 여기서 읽힌다 */
function nestFront(g: G, k: DrawKit, f: BodyFrame, messy: boolean): void {
  const n = NEST;
  const ink = f.tone(P.ink);
  const straw = f.tone(STRAW);
  const dark = f.tone(STRAW_DARK);
  const line = f.tone(STRAW_LINE);
  const arc: number[] = [];
  for (let j = 0; j <= 12; j++) {
    const a = Math.PI * (0.06 + 0.88 * (j / 12));
    arc.push(n.x + Math.cos(a) * n.rx, n.y + Math.sin(a) * n.ry + 0.012);
  }
  const band = k.ribbon(arc, 0.07, 0.07, { profile: 'even', seed: f.seed + 330, wobble: 0.15 });
  k.group(g, [{ path: band, fill: straw, shade: dark, shadeDx: 0, shadeDy: -0.03 }], f.w, ink);
  // 똬리를 감은 새끼줄 결
  k.clipped(g, band, () => {
    for (let j = 0; j < 9; j++) {
      const a = Math.PI * (0.1 + 0.8 * (j / 8));
      const x = n.x + Math.cos(a) * n.rx;
      const y = n.y + Math.sin(a) * n.ry + 0.012;
      k.stroke(g, [x - 0.03, y - 0.04, x + 0.02, y + 0.04], f.w * 0.8, f.w * 0.5, { color: line, smooth: false, seed: f.seed + 331 + j });
    }
  });
  if (!messy) return;
  // 단계 1 부터: 테에서도 짚이 비죽 나온다
  for (let i = 0; i < 6; i++) {
    const h = k.hash2(i, f.seed + 340);
    const a = Math.PI * (0.15 + 0.7 * (i / 5));
    const x0 = n.x + Math.cos(a) * n.rx;
    const y0 = n.y + Math.sin(a) * n.ry + 0.03;
    const x1 = x0 + (h - 0.5) * 0.12;
    const y1 = y0 + 0.05 + 0.04 * h;
    k.stroke(g, [x0, y0, x1, y1], 0.022, 0.006, { color: ink, seed: f.seed + 345 + i, smooth: false });
    k.stroke(g, [x0, y0, x1, y1], 0.011, 0.003, { color: i % 2 ? straw : dark, seed: f.seed + 345 + i, smooth: false });
  }
}

/** 전조: 엉덩이를 들자 밑으로 알 하나가 반쯤 나온다. 몸 밖으로 나온 만큼만 보인다 */
function layingEgg(g: G, k: DrawKit, f: BodyFrame): void {
  const out = smooth((f.t - 0.04) / 0.25);
  if (out <= 0 || !f.bird) return;
  const [vx, vy] = f.bird.ell(222, 0.94);
  const shiver = Math.sin(f.t * 60) * 0.005;
  const x = vx - 0.03 * out + shiver;
  const y = vy + 0.06 * out;
  const egg = k.egg(x, y, 0.19, 0.24, 0.6, 2.5);
  outside(g, hullPathOf(k, f), () => {
    k.group(g, [{ path: egg, fill: f.tone(P.henWhite), shade: f.tone(k.darken(P.henWhite, 0.2)), shadeDx: 0.025, shadeDy: -0.025 }], f.w, f.tone(P.ink));
  });
  // 힘주는 떨림 자국 둘
  for (let i = 0; i < 2; i++) {
    const sx = x - 0.16 - i * 0.03;
    const sy = y - 0.05 + i * 0.07;
    k.stroke(g, [sx, sy, sx - 0.05, sy + 0.01], f.w * 1.1, f.w * 0.3, { color: f.tone(P.paperLit), smooth: false, seed: f.seed + 350 + i });
  }
}

/** 숨 고르기: 날개를 얼굴 앞으로 들어 부채질한다. 머리 뒤로 지나가게 머리 밖에만 그린다 */
function fanning(g: G, k: DrawKit, f: BodyFrame): void {
  if (!f.bird) return;
  const h = f.a.head;
  const [rx, ry] = f.bird.ell(62, 0.62);
  const beat = Math.sin(f.t * TAU * 2.4);
  const ang = -0.5 + 0.32 * beat;
  const len = 0.5;
  const pts = k.place([0, -0.16, 0.34, -0.3, 0.74, -0.24, 1.02, -0.04, 0.9, 0.08, 0.98, 0.26, 0.72, 0.2, 0.76, 0.4, 0.48, 0.3, 0.12, 0.18], rx, ry, ang, len, 0.4);
  const wing = k.blob(pts, 0.35);
  outside(g, headPathOf(k, f), () => {
    k.group(g, [{ path: wing, fill: f.tone(P.henBrown), shade: f.tone(k.darken(P.henBrown, 0.25)), shadeDx: -0.02, shadeDy: 0.03 }], f.w, f.tone(P.ink));
    // 깃 금
    for (let i = 0; i < 3; i++) {
      const a = k.place([0.5 + i * 0.12, -0.12 + i * 0.12, 0.85, 0.0 + i * 0.13], rx, ry, ang, len, 0.4);
      k.stroke(g, a, f.w * 0.8, f.w * 0.25, { color: f.tone(P.ink), smooth: false, seed: f.seed + 360 + i });
    }
  });
  // 바람결: 얼굴 앞의 짧은 획 셋
  for (let i = 0; i < 3; i++) {
    const [sx, sy] = headPt(h, 2.0 + i * 0.15, -0.9 + i * 0.75);
    const sway = beat * 0.015;
    k.stroke(g, [sx, sy + sway, sx + 0.04, sy - 0.015 + sway, sx + 0.09, sy + sway], f.w * 1.1, f.w * 0.3, { color: f.tone(P.paperLit), seed: f.seed + 365 + i, wobble: 0.2 });
  }
}

/** 머릿수건: 정수리를 덮고 뒤통수에서 묶었다. 흰 무명에 붉은 줄 하나. 단계 1 부터 뒤로 밀리고 자락이 늘어진다 */
function kerchief(g: G, k: DrawKit, f: BodyFrame, loose: boolean): void {
  const h0 = f.a.head;
  const ink = f.tone(P.ink);
  const cloth = f.tone(P.paperLit);
  const shade = f.tone(P.paperShade);
  const stripe = f.tone(P.cinnabar);
  const moving = f.p.walk >= 0 ? 1 : 0.4;
  // 풀린 수건은 뒤로 돌아가 이마가 드러난다
  const h: HeadGeo = loose ? { ...h0, rot: h0.rot - 0.6, x: h0.x - h0.r * 0.14 } : h0;
  const capLocal = [0.66, -0.36, 0.62, -0.92, 0.12, -1.3, -0.56, -1.22, -1.06, -0.74, -1.16, -0.06, -0.72, -0.12, -0.2, -0.36];
  const cap = k.blob(headPts(h, capLocal), 0.5);
  // 뒤통수 매듭. 매어 둔 수건은 매듭뿐이다(목도리 자락이 이미 목 뒤로 흐른다).
  // 단계 1 부터 풀린 자락 하나가 어깨까지 늘어진다(제 크기에서 단계가 바뀐 것이 이것으로 보인다)
  const [kx, ky] = headPt(h, -1.12, -0.42);
  if (loose) {
    const line: number[] = [];
    for (let j = 0; j <= 5; j++) {
      const u = j / 5;
      const wave = Math.sin(u * 4 - f.t * (3 + 5 * moving)) * 0.014 * u * (0.5 + moving);
      line.push(kx - 0.05 * u * 2.4 * (0.5 + 0.6 * moving) - 0.02 * u, ky + 0.07 * u * 2.4 + wave);
    }
    k.group(g, [{ path: k.ribbon(line, 0.06, 0.04, { profile: 'even', seed: f.seed + 370, wobble: 0.1 }), fill: cloth }], f.w * 0.9, ink);
  }
  k.group(g, [{ path: cap, fill: cloth, shade, shadeDx: -0.014, shadeDy: -0.02 }], f.w * 0.95, ink);
  // 수건 단을 따라 붉은 줄
  k.clipped(g, cap, () => {
    k.stroke(g, headPts(h, [0.7, -0.5, 0.08, -0.6, -0.6, -0.36, -1.1, -0.2]), f.w * 1.6, f.w * 1.6, { color: stripe, seed: f.seed + 372, profile: 'even' });
  });
  k.group(g, [{ path: k.blob(k.ring(kx, ky, 0.034, 0.028, 7, 0.4), 0.5), fill: cloth }], f.w * 0.85, ink);
}

/** 날개 밑의 왕란(단계 0–1) 또는 빈자리(단계 2). 날개 아랫단이 위를 덮어 "끼고 있다"로 읽힌다 */
function underWing(g: G, k: DrawKit, f: BodyFrame, empty: boolean): void {
  const b = f.bird;
  if (!b) return;
  const wg = b.wing;
  const raise = f.p.wing;
  // 날개를 펴면(던질 때) 접은 자리 그대로 드러난다
  const folded = raise < 0.3;
  const a = folded ? (raise >= 0 ? wg.ang + raise * 1.75 : wg.ang + raise * 0.9) : wg.ang;
  const lenK = raise < 0 ? 1 + 0.1 * -raise : folded ? 1 + 0.5 * raise : 1;
  const place = (pts: readonly number[]): number[] => k.place(pts, wg.x, wg.y, a, wg.len * lenK, -wg.wid);
  const [ex, ey] = place([0.48, 0.74]) as [number, number];
  const ink = f.tone(P.ink);
  const tilt = a - Math.PI + 1.3;
  let spot: Path2D;
  if (!empty) {
    spot = k.egg(ex, ey, 0.22, 0.27, 0.6, tilt);
    k.group(g, [{ path: spot, fill: f.tone(P.paperAged), shade: f.tone(P.paperShade), shadeDx: 0.025, shadeDy: -0.03 }], f.w, ink);
    // 껍데기 윤
    g.fillStyle = f.tone(P.paperLit);
    g.beginPath();
    g.ellipse(ex + 0.03, ey + 0.02, 0.026, 0.045, tilt, 0, TAU);
    g.fill();
  } else {
    // 왕란이 빠진 자리: 알과 같은 꼴의 검은 구멍이 날개 밑에 그대로 남았다.
    // 바닥에는 눌려 납작해진 솜털, 테에는 껍데기 부스러기. 알이 있던 때와 꼴이 같아서 "비었다"가 한눈에 읽힌다
    spot = k.egg(ex, ey, 0.22, 0.27, 0.6, tilt);
    const hole = f.tone(k.mix(P.henBrown, P.ink, 0.82));
    k.group(g, [{ path: spot, fill: hole }], f.w * 1.2, ink);
    k.clipped(g, spot, () => {
      // 눌린 솜털 바닥: 구멍 아래쪽에 비친다
      g.fillStyle = f.tone(k.mix(P.henCream, P.ink, 0.45));
      g.beginPath();
      g.ellipse(ex, ey + 0.15, 0.13, 0.05, 0, 0, TAU);
      g.fill();
      for (let i = 0; i < 4; i++) {
        const x = ex - 0.08 + i * 0.05;
        const y = ey + 0.11 + 0.015 * Math.sin(i * 1.7);
        k.stroke(g, [x, y, x + 0.025, y + 0.03], f.w * 0.8, f.w * 0.3, { color: hole, smooth: false, seed: f.seed + 381 + i });
      }
    });
    // 알이 있던 둘레를 따라 눌린 깃 자국
    k.dashes(g, k.sample(k.ring(ex, ey, 0.13, 0.16, 12, tilt - Math.PI / 2), true, 3), f.w * 1.1, 0.04, 0.026, { color: f.tone(P.paperLit), seed: f.seed + 380 });
    // 껍데기 부스러기 둘
    for (let i = 0; i < 2; i++) {
      const sx = ex - 0.1 + i * 0.17;
      const sy = ey + 0.13 - i * 0.03;
      const bit = k.poly([sx, sy, sx + 0.05, sy - 0.015, sx + 0.03, sy + 0.035]);
      k.group(g, [{ path: bit, fill: f.tone(P.paperLit) }], f.w * 0.8, ink);
    }
  }
  if (folded) {
    // 날개 아랫단을 알 위에 다시 덮는다
    const wing = k.blob(place(WING_FOLDED), 0.5);
    k.clipped(g, spot, () => {
      g.fillStyle = f.tone(P.henBrown);
      g.fill(wing);
      g.fillStyle = f.tone(P.paperShade);
      for (let i = 0; i < 5; i++) {
        const [sx, sy] = place([0.25 + 0.12 * i, 0.38 + 0.08 * Math.sin(i * 2.1)]);
        g.beginPath();
        g.ellipse(sx!, sy!, 0.014, 0.009, 0.4, 0, TAU);
        g.fill();
      }
    });
    k.stroke(g, place(WING_EDGE), f.w * 1.35, f.w * 0.4, { color: ink, seed: f.seed + 31, profile: 'press' });
  }
  if (empty) {
    // 빠진 솜털 둘이 천천히 떨어진다
    for (let i = 0; i < 2; i++) {
      const u = (f.t * 0.35 + i * 0.5) % 1;
      const x = ex - 0.05 + i * 0.1 + Math.sin(f.t * 2.4 + i * 2) * 0.03;
      const y = ey + 0.06 + u * 0.22;
      const down = k.feather(x, y, 0.08, 0.04, 1.2 + Math.sin(f.t * 3 + i) * 0.5, 0.6);
      k.group(g, [{ path: down, fill: f.tone(P.henWhite) }], f.w * 0.7, ink);
    }
  }
}

/** 땅의 둥지를 그린다. 쓰러져 가라앉는 동안은 몸과 함께 옅어진다 */
function nest(g: G, f: BodyFrame, draw: () => void): void {
  const a = sinkFade(f);
  if (a <= 0.01) return;
  onGround(g, f, () => {
    if (a < 1) g.globalAlpha *= a;
    draw();
  });
}

const rig: BossOverlayRig = {
  under(g, look, pose, k, phase) {
    const f = bodyFrame(look, pose);
    // 땅을 파고 들 때는 둥지째 사라진다. 쓰러져 가라앉을 때(down)는 둥지가 남아 함께 옅어진다
    if (pose.anim === 'burrow' && !downed(f)) return;
    const ph = phaseOf(phase, LAST_PHASE);
    nest(g, f, () => nestBack(g, k, f, ph >= 1));
  },
  over(g, look, pose, k, phase) {
    const f = bodyFrame(look, pose);
    const down = downed(f);
    if (pose.anim === 'burrow' && !down) return;
    const ph = phaseOf(phase, LAST_PHASE);
    onBody(g, f, () => {
      if (pose.anim === 'windup') layingEgg(g, k, f);
      underWing(g, k, f, ph >= 2);
      kerchief(g, k, f, ph >= 1);
      // 숨 고르기의 부채질. 쓰러져 누운 뒤에는 하지 않는다
      if (pose.anim === 'stun' && !down) fanning(g, k, f);
    });
    nest(g, f, () => nestFront(g, k, f, ph >= 1));
  },
};

export default rig;

/**
 * 동작마다의 몸 둘레 밖으로 더 쓰는 자리: 발 앞으로 지나가는 둥지 테와 짚.
 * 몸 둘레의 아래는 자루(0.06)까지만 재므로, 둥지 테가 그 밑으로 나가는 만큼을 여기 적는다(가짜 캔버스로 잰 값)
 */
export const reach: OverlayReach = [0, 0, 0, 0.17];
