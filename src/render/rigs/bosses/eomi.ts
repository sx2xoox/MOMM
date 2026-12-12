/**
 * 어미 덧그림 — 숨은 우두머리, 해를 품은 닭(docs/plan/bosses.md 13장).
 *
 *  under  울 때(crow, 해돋이) 몸 뒤에서 빛살 일곱이 게이지만큼 솟는다.
 *         단계 0 에 앉아 있을 때(idle · windup · crow): 뿌리가 감아 도는 짚 둥지의 뒷전, 깃 사이로 새는 빛 여섯 가닥
 *         (짧다. windup = 뒤척이기의 전조 때 길고 밝아진다).
 *         울 때(crow, 해돋이) 먼 날개가 게이지만큼 들린다. 쓰러질 때(spawn) 먼 날개를 내려 덮는다.
 *  over   둥지의 앞전(다리를 덮어 앉은 모습). 울 때 가까운 날개가 들리고 날개 밑이 새벽빛으로 밝아진다.
 *         졸 때(stun) 가까운 날개로 고개를 덮는다. 날개 쓸기 · 날개 털기(attack) 때 큰 날개가 앞으로 쓸며 펼쳐진다.
 *         쓰러질 때(spawn) 두 날개를 내려 덮고 앉는다. 날개 끝 밑으로 가는 빛이 샌다.
 *  단계 1 선 모습(리그 그대로: 다리가 보인다). 둥지와 새는 빛이 없다(해알이 따로 선다).
 *  단계 2 깃이 부스스하다(몸 둘레로 깃 뭉치가 삐친다).
 *  단계 3 날개를 반쯤 편 채 쫓는다. 깃은 여전히 부스스하다.
 */
import { P } from '../../palette';
import type { BossOverlayRig, G } from '../api';
import { kit as baseKit } from '../kit';
import type { DrawKit, Part } from '../kit';
import { fanWing } from './huindak';
import type { FanWing } from './huindak';
import type { BodyFrame, OverlayReach } from './saebyeokjabi';
import { bodyFrame, flat, lerp, onBody, onGround, phaseOf, sinkFade, smooth } from './saebyeokjabi';

const LAST_PHASE = 3;

const ROOT = baseKit.darken(P.henBrown, 0.38);
const ROOT_LIT = baseKit.darken(P.henBrown, 0.12);
const STRAW = baseKit.mix(P.henCream, P.henBrown, 0.15);
const STRAW_DARK = baseKit.mix(P.henCream, P.henBrown, 0.45);

// ═══════════════════════════════════════════════════════════════════
// 뿌리 둥지
// ═══════════════════════════════════════════════════════════════════

/** 둥지 테두리 위의 점(땅 좌표). u = 0..1 이 뒤 → 앞으로 한 바퀴, 앞전은 u 0.5..1 */
function rimPt(u: number, lift: number): [number, number] {
  const a = u * Math.PI * 2;
  const cx = -0.06;
  return [cx + Math.cos(a) * 0.62, -0.13 + Math.sin(a) * 0.13 - lift];
}

/** 둥지 뒷전: 짚 더미 위로 굵은 뿌리가 감아 돌고, 안쪽 우묵한 자리가 품은 빛에 밝다 */
function nestBack(g: G, k: DrawKit, f: BodyFrame, glow: number): void {
  const ink = f.tone(P.ink);
  // 짚 더미: 뒤쪽 반달
  const heap: number[] = [];
  for (let i = 0; i <= 10; i++) {
    const u = 0.5 + (i / 10) * 0.5;
    const [x, y] = rimPt(u, 0.12 + 0.04 * k.hash2(i, f.seed + 1));
    heap.push(x, y);
  }
  heap.push(0.56, -0.02, -0.68, -0.02);
  const body = k.blob(heap, 0.45);
  k.group(g, [{ path: body, fill: f.tone(STRAW_DARK), shade: f.tone(ROOT_LIT), shadeDx: 0, shadeDy: -0.05 }], f.w, ink);
  // 안쪽 우묵한 자리: 품은 빛
  const hollow = k.ellipse(-0.06, -0.2, 0.5, 0.08);
  flat(g, hollow, P.dawn, 0.55 + 0.35 * glow);
  flat(g, k.ellipse(-0.06, -0.2, 0.34, 0.045), P.dawnHot, 0.45 + 0.45 * glow);
  // 짚 올
  for (let i = 0; i < 12; i++) {
    const u = 0.52 + (i / 12) * 0.46;
    const [x, y] = rimPt(u, 0.16);
    const a = -Math.PI / 2 + (k.hash2(i, f.seed + 2) - 0.5) * 1.6;
    const l = 0.1 + 0.08 * k.hash2(i, f.seed + 3);
    k.stroke(g, [x, y + 0.02, x + Math.cos(a) * l, y + Math.sin(a) * l], f.w * 0.9, f.w * 0.3, { color: f.tone(i % 2 ? STRAW : STRAW_DARK), seed: f.seed + 4 + i });
  }
  // 뒤로 감아 도는 뿌리 하나
  roots(g, k, f, false);
}

/** 둥지 앞전: 다리를 덮는다 */
function nestFront(g: G, k: DrawKit, f: BodyFrame): void {
  const ink = f.tone(P.ink);
  const rim: number[] = [];
  for (let i = 0; i <= 12; i++) {
    const u = (i / 12) * 0.5;
    const [x, y] = rimPt(u, 0.2 + 0.05 * k.hash2(i, f.seed + 7));
    rim.push(x, y);
  }
  rim.push(-0.68, 0.0, 0.56, 0.0);
  const front = k.blob(rim, 0.45);
  k.group(g, [{ path: front, fill: f.tone(STRAW_DARK), shade: f.tone(ROOT_LIT), shadeDx: 0, shadeDy: -0.06 }], f.w, ink);
  // 짚의 결
  k.clipped(g, front, () => {
    for (let i = 0; i < 9; i++) {
      const x = -0.62 + i * 0.15;
      const y = -0.08 - 0.06 * k.hash2(i, f.seed + 8);
      const a = 0.25 * (k.hash2(i, f.seed + 9) - 0.5);
      k.stroke(g, [x - Math.cos(a) * 0.12, y - Math.sin(a) * 0.12, x + Math.cos(a) * 0.12, y + Math.sin(a) * 0.12], f.w * 0.8, f.w * 0.4, { color: f.tone(STRAW), seed: f.seed + 10 + i });
    }
  });
  // 삐져나온 짚 올
  for (let i = 0; i < 9; i++) {
    const u = 0.04 + (i / 9) * 0.44;
    const [x, y] = rimPt(u, 0.2);
    const a = -Math.PI / 2 + (k.hash2(i, f.seed + 12) - 0.5) * 1.9;
    const l = 0.07 + 0.08 * k.hash2(i, f.seed + 13);
    k.stroke(g, [x, y + 0.03, x + Math.cos(a) * l, y + Math.sin(a) * l], f.w * 0.9, f.w * 0.3, { color: f.tone(i % 3 ? STRAW : STRAW_DARK), seed: f.seed + 14 + i });
  }
  roots(g, k, f, true);
}

/** 굵은 뿌리가 둥지를 감고, 가는 뿌리가 땅으로 뻗는다 */
function roots(g: G, k: DrawKit, f: BodyFrame, front: boolean): void {
  const ink = f.tone(P.ink);
  const parts: Part[] = [];
  const lines: number[][] = front
    ? [
        [-0.8, -0.02, -0.58, -0.12, -0.3, -0.05, 0.02, -0.15, 0.3, -0.06, 0.52, -0.17, 0.74, -0.07],
        [0.42, -0.02, 0.58, -0.2, 0.54, -0.36],
      ]
    : [
        [-0.82, -0.12, -0.64, -0.27, -0.34, -0.33, 0.0, -0.3, 0.32, -0.35, 0.56, -0.24, 0.76, -0.13],
        [-0.6, -0.2, -0.74, -0.42, -0.68, -0.56],
      ];
  lines.forEach((pts, i) => {
    parts.push({ path: k.ribbon(pts, i === 0 ? 0.085 : 0.055, 0.025, { profile: 'swell', seed: f.seed + 20 + i + (front ? 5 : 0), wobble: 0.5 }), fill: f.tone(ROOT), shade: f.tone(baseKit.darken(P.henBrown, 0.55)), shadeDx: 0, shadeDy: -0.015 });
  });
  k.group(g, parts, f.w, ink);
  // 뿌리 결
  lines.forEach((pts, i) => {
    k.stroke(g, pts.slice(2, pts.length - 2), f.w * 0.7, f.w * 0.3, { color: f.tone(ROOT_LIT), seed: f.seed + 30 + i + (front ? 5 : 0), wobble: 0.4 });
  });
  if (!front) return;
  // 땅으로 뻗는 실뿌리
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1;
    const x0 = side * (0.6 + 0.08 * (i >> 1)) - 0.06;
    const x1 = x0 + side * (0.18 + 0.08 * k.hash2(i, f.seed + 40));
    k.stroke(g, [x0, -0.03, (x0 + x1) / 2, 0.0 + 0.01 * i, x1, -0.01], f.w * 1.3, f.w * 0.3, { color: ink, seed: f.seed + 41 + i, wobble: 0.5 });
  }
}

/** 깃 사이로 새는 빛 여섯 가닥. 몸 밑(under)에 그려 몸 둘레 밖으로 끝만 보인다 */
function leaks(g: G, k: DrawKit, f: BodyFrame, glow: number): void {
  const b = f.a.body;
  const cx = b.x;
  const cy = b.y + 0.04;
  const breath = 0.5 + 0.5 * Math.sin(f.t * 1.6);
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + 0.3 + (i * Math.PI) / 3;
    // 땅 밑으로 향한 빛은 짧게
    const down = Math.sin(a) > 0.3 ? 0.65 : 1;
    const len = (0.5 + 0.06 * breath + 0.2 * glow) * down;
    const wide = 0.06 + 0.03 * glow;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const x1 = cx + ca * len * 1.25;
    const y1 = cy + sa * len;
    const ray = k.poly([cx - sa * wide, cy + ca * wide, x1, y1, cx + sa * wide, cy - ca * wide]);
    flat(g, ray, P.dawn, 0.8 + 0.2 * glow);
    flat(g, k.poly([cx - sa * wide * 0.4, cy + ca * wide * 0.4, cx + ca * len * 1.1, cy + sa * len * 0.88, cx + sa * wide * 0.4, cy - ca * wide * 0.4]), P.dawnHot, 0.85 + 0.15 * glow);
  }
}

// ═══════════════════════════════════════════════════════════════════
// 날개
// ═══════════════════════════════════════════════════════════════════

/** 어미 날개 한 짝. glow 만큼 날개 밑이 새벽빛이다 */
function wing(g: G, k: DrawKit, f: BodyFrame, o: Omit<FanWing, 'fill' | 'quill' | 'quillAlt' | 'ink' | 'w' | 'seed'>, far: boolean, glow: number): void {
  const fill = baseKit.mix(far ? baseKit.darken(P.henRust, 0.18) : P.henRust, P.dawn, 0.55 * glow);
  fanWing(g, k, {
    ...o,
    fill: f.tone(fill),
    quill: f.tone(baseKit.mix(P.henBrown, P.dawnHot, 0.5 * glow)),
    quillAlt: f.tone(baseKit.mix(far ? P.henRust : P.henBrown, P.dawn, 0.4 * glow)),
    ink: f.tone(P.ink),
    w: f.w,
    seed: f.seed + (far ? 50 : 60),
  });
}

/** 해돋이: 몸 뒤에서 해가 뜨듯 빛살이 부채꼴로 솟는다(게이지만큼 길고 밝다) */
function sunrise(g: G, k: DrawKit, f: BodyFrame): void {
  const c = smooth(f.charge);
  if (c <= 0.01) return;
  const b = f.a.body;
  const cx = b.x - 0.02;
  const cy = b.y - 0.02;
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.36;
    const grow = smooth(c * 1.6 - Math.abs(i - (n - 1) / 2) * 0.12);
    if (grow <= 0.01) continue;
    const len = (0.55 + 0.5 * grow) * (i % 2 ? 0.82 : 1) * (1 + 0.04 * Math.sin(f.t * 13 + i));
    const wide = 0.07 + 0.04 * grow;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const ray = k.poly([cx - sa * wide, cy + ca * wide, cx + ca * len, cy + sa * len, cx + sa * wide, cy - ca * wide]);
    k.group(g, [{ path: ray, fill: f.tone(P.dawn) }], f.w * 0.9, f.tone(P.persimmon));
    flat(g, k.poly([cx - sa * wide * 0.45, cy + ca * wide * 0.45, cx + ca * len * 0.85, cy + sa * len * 0.85, cx + sa * wide * 0.45, cy - ca * wide * 0.45]), P.dawnHot, 1);
  }
}

/** 해돋이: 날개가 게이지만큼 들리고 날개 밑(속깃)이 새벽빛으로 물든다 */
function crowWing(g: G, k: DrawKit, f: BodyFrame, far: boolean): void {
  const c = smooth(f.charge);
  const wa = f.a.wing;
  const tremble = 0.03 * Math.sin(f.t * 23) * c;
  const ang = far ? lerp(2.75, 4.0, c) + tremble : lerp(2.6, 4.3, c) + tremble;
  const len = far ? 0.32 + 0.06 * c : 0.34 + 0.08 * c;
  wing(g, k, f, { x: wa.x + (far ? -0.05 : 0.02), y: wa.y - 0.03, ang, len, side: far ? -1 : 1, spread: 0.3 + 0.7 * c, n: 8, reach: 1.2 + 0.9 * c }, far, c);
}

/** 졸음: 가까운 날개를 앞으로 들어 고개를 덮는다 */
function sleepWing(g: G, k: DrawKit, f: BodyFrame): void {
  const wa = f.a.wing;
  const h = f.a.head;
  const ang = Math.atan2(h.y - wa.y, h.x - wa.x) - 0.3 + 0.04 * Math.sin(f.t * 1.8);
  const len = Math.hypot(h.x - wa.x, h.y - wa.y) * 0.85;
  wing(g, k, f, { x: wa.x + 0.02, y: wa.y - 0.02, ang, len, side: 1, spread: 0.85, n: 8, reach: 1.7 }, false, 0);
}

/** 날개 쓸기 · 털기: 큰 날개가 위에서 앞 아래로 쓸며 활짝 펼쳐진다 */
function sweepWing(g: G, k: DrawKit, f: BodyFrame, far: boolean): void {
  const t = f.t;
  const up = smooth(t / 0.08);
  const down = smooth((t - 0.08) / 0.22);
  const back = smooth((t - 0.45) / 0.3);
  const wa = f.a.wing;
  let ang = lerp(lerp(2.6, 4.1, up), 6.6, down);
  ang = lerp(ang, 2.6 + Math.PI * 2, back);
  const open = up * (1 - back);
  const len = 0.34 + (far ? 0.04 : 0.1) * open;
  const reach = 1.2 + (far ? 0.6 : 1.1) * open;
  wing(g, k, f, { x: wa.x + (far ? -0.04 : 0.03), y: wa.y - 0.04, ang: far ? ang - 0.6 : ang, len, side: far ? -1 : 1, spread: 0.3 + 0.7 * open, n: 8, reach }, far, 0);
  // 쓸고 간 자리의 바람 금(날개 끝이 지나간 호)
  if (!far && down > 0.05 && back < 0.95) {
    const r = len * (0.68 + 0.36 * reach);
    const sweep: number[] = [];
    for (let i = 0; i <= 6; i++) {
      const a = lerp(4.1, ang, i / 6);
      sweep.push(wa.x + Math.cos(a) * r, wa.y + Math.sin(a) * r);
    }
    g.save();
    g.globalAlpha = 0.75 * (1 - back);
    k.dry(g, sweep, f.w * 2.4, { color: f.tone(P.paperShade), seed: f.seed + 70, wobble: 0.4 });
    g.restore();
  }
}

/** 쓰러질 때: 두 날개를 내려 덮고 앉는다(깃끝이 땅에 닿아 다리를 가린다) */
function drapeWing(g: G, k: DrawKit, f: BodyFrame, far: boolean): void {
  const wa = f.a.wing;
  const settle = smooth((f.t - 0.2) / 0.6);
  const ang = far ? lerp(2.9, 2.25, settle) : lerp(2.6, 1.95, settle);
  wing(g, k, f, { x: wa.x + (far ? -0.06 : 0.05), y: wa.y, ang, len: 0.36, side: far ? -1 : 1, spread: 0.6 + 0.4 * settle, n: 8, reach: 1.4 + 0.45 * settle }, far, 0);
}

/** 덮은 날개 끝 밑으로 새는 가는 빛 */
function drapeLight(g: G, k: DrawKit, f: BodyFrame): void {
  const on = smooth((f.t - 0.5) / 0.6);
  if (on <= 0.01) return;
  const pulse = 0.75 + 0.25 * Math.sin(f.t * 2.2);
  flat(g, k.ellipse(-0.04, -0.015, 0.55, 0.05), P.dawn, 0.6 * on * pulse);
  k.stroke(g, [-0.5, -0.012, -0.04, -0.03, 0.44, -0.012], f.w * 1.4, f.w * 1.4, { color: f.tone(P.dawnHot), seed: f.seed + 80, wobble: 0.3, profile: 'swell' });
}

/** 단계 3: 날개를 반쯤 편 채 쫓는다 */
function chaseWing(g: G, k: DrawKit, f: BodyFrame, far: boolean): void {
  const wa = f.a.wing;
  const beat = Math.sin(f.t * (f.p.anim === 'walk' ? 7 : 3) + (far ? 0.8 : 0)) * 0.12;
  wing(g, k, f, { x: wa.x + (far ? -0.05 : 0.02), y: wa.y - 0.04, ang: (far ? 3.9 : 3.7) + beat, len: far ? 0.32 : 0.34, side: far ? -1 : 1, spread: 0.6, n: 8, reach: 1.6 }, far, 0);
}

// ═══════════════════════════════════════════════════════════════════
// 단계 2–3: 부스스한 깃
// ═══════════════════════════════════════════════════════════════════

function ruffles(g: G, k: DrawKit, f: BodyFrame): void {
  const hull = f.hull;
  const n = hull.length >> 1;
  if (n < 6) return;
  const b = f.a.body;
  const parts: Part[] = [];
  const count = 11;
  for (let i = 0; i < count; i++) {
    const j = Math.floor(((i + 0.5) / count) * n) % n;
    const x = hull[j * 2]!;
    const y = hull[j * 2 + 1]!;
    // 땅 쪽은 건너뛴다
    if (y > b.y + b.ry * 0.6) continue;
    const out = Math.atan2(y - b.y, x - b.x);
    const jit = (k.hash2(i, f.seed + 90) - 0.5) * 0.9;
    const stir = 0.08 * Math.sin(f.t * 5 + i * 1.7);
    const len = 0.12 + 0.06 * k.hash2(i, f.seed + 91);
    for (let m = 0; m < 2; m++) {
      const a = out + jit + stir + (m - 0.5) * 0.45;
      parts.push({ path: k.feather(x - Math.cos(a) * len * 0.35, y - Math.sin(a) * len * 0.35, len * (1 - 0.2 * m), len * 0.34, a, (m - 0.5) * 0.6), fill: f.tone(m ? P.henRust : P.henBrown) });
    }
  }
  k.group(g, parts, f.w * 0.8, f.tone(P.ink));
}

// ═══════════════════════════════════════════════════════════════════

const SITTING = new Set(['idle', 'windup', 'crow']);

const rig: BossOverlayRig = {
  under(g, look, pose, k, phase) {
    const f = bodyFrame(look, pose);
    const ph = phaseOf(phase, LAST_PHASE);
    const anim = f.p.anim;
    if (anim === 'burrow') return;
    const glow = anim === 'windup' ? smooth(f.t / 0.15) : anim === 'crow' ? smooth(f.charge) : 0;
    if (anim === 'crow') onBody(g, f, () => sunrise(g, k, f));
    if (ph === 0 && SITTING.has(anim)) {
      onGround(g, f, () => nestBack(g, k, f, glow));
      onBody(g, f, () => leaks(g, k, f, glow));
    }
    onBody(g, f, () => {
      if (anim === 'crow') crowWing(g, k, f, true);
      else if (anim === 'attack') sweepWing(g, k, f, true);
      else if (anim === 'spawn') drapeWing(g, k, f, true);
      else if (ph === 3) chaseWing(g, k, f, true);
    });
  },
  over(g, look, pose, k, phase) {
    const f = bodyFrame(look, pose);
    const ph = phaseOf(phase, LAST_PHASE);
    const anim = f.p.anim;
    if (anim === 'burrow') return;
    onBody(g, f, () => {
      if (ph >= 2 && anim !== 'spawn') ruffles(g, k, f);
      if (anim === 'crow') crowWing(g, k, f, false);
      else if (anim === 'stun') sleepWing(g, k, f);
      else if (anim === 'attack') sweepWing(g, k, f, false);
      else if (anim === 'spawn') drapeWing(g, k, f, false);
      else if (ph === 3) chaseWing(g, k, f, false);
    });
    if (anim === 'spawn') {
      // 품고 앉은 몸이 땅에 잠기는 동안 날개 밑으로 새는 빛도 함께 옅어진다
      const a = sinkFade(f);
      if (a > 0.01) {
        onGround(g, f, () => {
          if (a < 1) g.globalAlpha *= a;
          drapeLight(g, k, f);
        });
      }
    }
    if (ph === 0 && SITTING.has(anim)) onGround(g, f, () => nestFront(g, k, f));
  },
};

export default rig;

/** 닭 몸 둘레(chickenBounds) 밖으로 더 쓰는 자리: 뿌리 둥지 · 든 날개 · 빛살이 모두 새벽 기운의 둘레 안에 든다(가짜 캔버스로 잰 값) */
export const reach: OverlayReach = [0, 0, 0, 0];
