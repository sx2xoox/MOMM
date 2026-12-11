/**
 * 오경 우두머리 넷의 싸움터. 바닥(sunroot)은 같지만 금의 꼴과 빛, 가운데 위 밑동, 벽에 얹힌 것이 그 닭의 싸움을 따른다.
 *  - 계룡: 몸이 마당 둘레를 감고 돈 자리마다 금이 둘레를 따라 났다(조여 든 두 겹). 금 속은 검붉은 불씨.
 *          뿌리와 밑동에 벗어 둔 허물이 감겨 있고, 밑동에는 발톱 자국이 났다.
 *  - 가짜 봉황: 불은 꺼졌다. 금마다 재가 메웠고 드문드문 불씨만 남았다. 위 벽에는 장대 둘에 건 걸개(서툰 봉황과 해)와 딱총 줄.
 *  - 첫닭: 동쪽이 먼저 밝는다. 금은 동서로 누웠고 동쪽 것일수록 밝다. 동쪽 벽 뿌리 틈으로 볕이 새고, 밑동에서 동쪽으로 첫 가지가 뻗었다.
 *  - 어미: 품고 있는 동안은 밤이다. 바닥의 금은 빛이 없고 알껍데기처럼 잘게 갈라졌다. 벽은 잔가지와 짚으로 엮은 둥지 테이고,
 *          위 벽에는 금줄(새끼줄에 종이와 숯)을 쳤다. 밑동 자리는 둥지 무더기다.
 * 싸움터 안에는 납작한 자국만 깐다(서 있는 것처럼 보이는 것은 모두 벽 밖이다). 금은 가늘고 빛은 기본보다 여리거나 같아서,
 * 장판과 전조가 늘 한 겹 위다.
 */
import { Rng } from '@/core/rng';
import type { Color } from '../look';
import { mix, P } from '../palette';
import { boundsOf, cutBlob, fillCut, inkStroke, scatter, traceCut, wander, type G2 } from './common';
import { trunkBody, TRUNK, type CrackLook, type SunrootKit, type SunrootStyle } from './sunroot';

// ── 공용 ─────────────────────────────────────────────────────────────────────

/** 굵기가 w0 에서 w1 로 주는 붓 줄(가지 · 잔가지) */
function taper(g: G2, pts: readonly number[], w0: number, w1: number, color: Color): void {
  const n = pts.length >> 1;
  if (n < 2) return;
  const L: number[] = [];
  const R: number[] = [];
  for (let i = 0; i < n; i++) {
    const ax = pts[Math.max(0, i - 1) * 2]!;
    const ay = pts[Math.max(0, i - 1) * 2 + 1]!;
    const bx = pts[Math.min(n - 1, i + 1) * 2]!;
    const by = pts[Math.min(n - 1, i + 1) * 2 + 1]!;
    let nx = -(by - ay);
    let ny = bx - ax;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
    L.push(pts[i * 2]! + nx * w, pts[i * 2 + 1]! + ny * w);
    R.push(pts[i * 2]! - nx * w, pts[i * 2 + 1]! - ny * w);
  }
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(L[0]!, L[1]!);
  for (let i = 2; i < L.length; i += 2) g.lineTo(L[i]!, L[i + 1]!);
  for (let i = R.length - 2; i >= 0; i -= 2) g.lineTo(R[i]!, R[i + 1]!);
  g.closePath();
  g.fill();
}

/** 잔가지 하나: 먹 테두리, 껍질, 밝은 등 한 줄 */
function twig(g: G2, pts: readonly number[], w: number, body: Color, k: SunrootKit): void {
  taper(g, pts, w + 3, w * 0.45 + 2.5, k.c.ink);
  taper(g, pts, w, w * 0.45, body);
  taper(g, pts.map((v, i) => v + (i % 2 ? -w * 0.18 : 0)), w * 0.22, w * 0.1, k.c.barkLit);
}

/** 위 · 아래 · 서 · 동 벽 바깥의 띠를 따라 자리를 고른다. along = 벽을 따라, out = 벽에서 바깥으로(0 = 경계) */
function wallSpot(k: SunrootKit, side: number, along: number, out: number): [number, number] {
  const { hw, hh } = k;
  if (side === 0) return [along, -hh - out];
  if (side === 1) return [along, hh + out];
  if (side === 2) return [-hw - out, along];
  return [hw + out, along];
}

/** 벽 방향의 단위 벡터: 벽을 따라(t) · 바깥으로(o) */
function wallAxes(side: number): { tx: number; ty: number; ox: number; oy: number } {
  if (side === 0) return { tx: 1, ty: 0, ox: 0, oy: -1 };
  if (side === 1) return { tx: 1, ty: 0, ox: 0, oy: 1 };
  if (side === 2) return { tx: 0, ty: 1, ox: -1, oy: 0 };
  return { tx: 0, ty: 1, ox: 1, oy: 0 };
}

/** 둥근 네모 둘레의 점들(시곗바늘 방향, 간격 step). 벽에서 inset 들어온 네모, 모서리 반지름 rc */
export function roundRectPts(hw: number, hh: number, inset: number, rc: number, step: number): number[] {
  const x0 = -hw + inset;
  const x1 = hw - inset;
  const y0 = -hh + inset;
  const y1 = hh - inset;
  const r = Math.max(0, Math.min(rc, (x1 - x0) / 2, (y1 - y0) / 2));
  const out: number[] = [];
  const line = (ax: number, ay: number, bx: number, by: number): void => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step));
    for (let i = 0; i < n; i++) out.push(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n);
  };
  const arc = (cx: number, cy: number, a0: number): void => {
    const n = Math.max(1, Math.round((r * Math.PI) / 2 / step));
    for (let i = 0; i < n; i++) {
      const a = a0 + ((Math.PI / 2) * i) / n;
      out.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
  };
  line(x0 + r, y0, x1 - r, y0);
  arc(x1 - r, y0 + r, -Math.PI / 2);
  line(x1, y0 + r, x1, y1 - r);
  arc(x1 - r, y1 - r, 0);
  line(x1 - r, y1, x0 + r, y1);
  arc(x0 + r, y1 - r, Math.PI / 2);
  line(x0, y1 - r, x0, y0 + r);
  arc(x0 + r, y0 + r, Math.PI);
  return out;
}

// ── 계룡: 둘레를 감은 금과 허물 ──────────────────────────────────────────────

/** 금 속의 검붉은 불씨 */
export const GYERYONG_CRACK: CrackLook = { ink: '#12070a', seam: '#5e1d17', glow: '#b93a22', light: '#d8492c', strength: 0.18 };
const SKIN = mix(P.bone, P.henGrey, 0.5);
const SKIN_BACK = mix(SKIN, '#463136', 0.5);

/** 계룡의 몸이 처음 도는 둘레 길과, 다 운 울음 한 번에 조여 든 둘레 길 (콘텐츠의 LOOP.start, +crow) */
export const GYERYONG_RINGS = [160, 280] as const;

/**
 * 허물 한 자락: 뒤틀린 띠. 넓은 데는 비늘 무늬가 보이고(앞), 좁아지면 뒷면이 보인다. 끝은 찢겼다.
 * pts = 가운데 줄, w = 가장 넓은 너비, twist = 뒤틀린 위상
 */
function skinRibbon(g: G2, pts: readonly number[], w: number, twist: number, turns: number, ink: Color): void {
  const n = pts.length >> 1;
  if (n < 3) return;
  const L: number[] = [];
  const R: number[] = [];
  const face: number[] = [];
  for (let i = 0; i < n; i++) {
    const ax = pts[Math.max(0, i - 1) * 2]!;
    const ay = pts[Math.max(0, i - 1) * 2 + 1]!;
    const bx = pts[Math.min(n - 1, i + 1) * 2]!;
    const by = pts[Math.min(n - 1, i + 1) * 2 + 1]!;
    let nx = -(by - ay);
    let ny = bx - ax;
    const len = Math.hypot(nx, ny) || 1;
    nx /= len;
    ny /= len;
    const c = Math.cos(twist + (i / (n - 1)) * turns * Math.PI);
    // 찢긴 끝: 처음과 끝 몇 점은 이를 낸다
    const tear = i === 0 || i === n - 1 ? 0.15 : 1;
    const hw = (w / 2) * (0.18 + 0.82 * Math.abs(c)) * tear;
    L.push(pts[i * 2]! + nx * hw, pts[i * 2 + 1]! + ny * hw);
    R.push(pts[i * 2]! - nx * hw, pts[i * 2 + 1]! - ny * hw);
    face.push(c);
  }
  // 칸마다 앞면 · 뒷면
  for (let i = 0; i < n - 1; i++) {
    g.fillStyle = face[i]! * face[i + 1]! >= 0 && face[i]! + face[i + 1]! >= 0 ? SKIN : SKIN_BACK;
    g.beginPath();
    g.moveTo(L[i * 2]!, L[i * 2 + 1]!);
    g.lineTo(L[i * 2 + 2]!, L[i * 2 + 3]!);
    g.lineTo(R[i * 2 + 2]!, R[i * 2 + 3]!);
    g.lineTo(R[i * 2]!, R[i * 2 + 1]!);
    g.closePath();
    g.fill();
  }
  // 앞면의 비늘: 한 칸에 반달 둘
  g.strokeStyle = SKIN_BACK;
  g.lineWidth = 1.4;
  g.beginPath();
  for (let i = 1; i < n - 1; i++) {
    if (face[i]! < 0.45) continue;
    const mx = (L[i * 2]! + R[i * 2]!) / 2;
    const my = (L[i * 2 + 1]! + R[i * 2 + 1]!) / 2;
    const ex = (L[i * 2]! - R[i * 2]!) / 2;
    const ey = (L[i * 2 + 1]! - R[i * 2 + 1]!) / 2;
    const dx = pts[Math.min(n - 1, i + 1) * 2]! - pts[i * 2]!;
    const dy = pts[Math.min(n - 1, i + 1) * 2 + 1]! - pts[i * 2 + 1]!;
    for (const s of [-0.45, 0.45]) {
      const px = mx + ex * s;
      const py = my + ey * s;
      g.moveTo(px - ex * 0.42, py - ey * 0.42);
      g.quadraticCurveTo(px + dx * 0.55, py + dy * 0.55, px + ex * 0.42, py + ey * 0.42);
    }
  }
  g.stroke();
  // 먹 테두리
  g.strokeStyle = ink;
  g.lineWidth = 1.8;
  g.beginPath();
  g.moveTo(L[0]!, L[1]!);
  for (let i = 2; i < L.length; i += 2) g.lineTo(L[i]!, L[i + 1]!);
  g.moveTo(R[0]!, R[1]!);
  for (let i = 2; i < R.length; i += 2) g.lineTo(R[i]!, R[i + 1]!);
  g.stroke();
}

const gyeryong: SunrootStyle = {
  cracks(k) {
    const { rng, hw, hh } = k;
    // 몸이 끌고 돈 둘레: 끊어진 금이 둥근 네모를 따라 두 겹. 군데군데 바깥 · 안으로 짧게 터졌다
    GYERYONG_RINGS.forEach((inset, ring) => {
      if (Math.min(hw, hh) - inset < 260) return;
      const path = roundRectPts(hw, hh, inset, 200, 34);
      const n = path.length >> 1;
      let i = rng.int(0, 6);
      while (i < n - 3) {
        const len = 5 + rng.int(0, ring === 0 ? 8 : 5);
        const seg: number[] = [];
        let drift = rng.range(-8, 8);
        for (let j = 0; j <= len && i + j < n; j++) {
          const p = (i + j) % n;
          const q = (p + 1) % n;
          const tx = path[q * 2]! - path[p * 2]!;
          const ty = path[q * 2 + 1]! - path[p * 2 + 1]!;
          const tl = Math.hypot(tx, ty) || 1;
          drift = Math.max(-18, Math.min(18, drift + rng.range(-7, 7)));
          const d = drift + rng.range(-4, 4);
          seg.push(path[p * 2]! - (ty / tl) * d, path[p * 2 + 1]! + (tx / tl) * d);
        }
        if (k.crackAlong(seg, ring === 0 ? 2.6 : 2, { ...GYERYONG_CRACK, light: rng.chance(0.5) ? GYERYONG_CRACK.light : null })) {
          // 눌려 터진 금: 둘레에 거의 곧게 선다
          for (let j = 4; j < seg.length - 4; j += 8 + 2 * rng.int(0, 3)) {
            if (!rng.chance(0.3)) continue;
            const tx = seg[j + 2]! - seg[j - 2]!;
            const ty = seg[j + 3]! - seg[j - 1]!;
            // 바깥(벽 쪽)으로 비스듬히: 몸에 눌려 밀려난 쪽
            const a = Math.atan2(ty, tx) - Math.PI / 2 + rng.sign() * rng.range(0.45, 0.9);
            k.fissure(seg[j]!, seg[j + 1]!, a, 1 + rng.int(0, 3), 1.4, 2, { ...GYERYONG_CRACK, light: null }, 0.5);
          }
        }
        i += len + 2 + rng.int(0, 4);
      }
    });
    // 한가운데: 짧은 금 둘
    for (let j = 0; j < 2; j++) k.fissure(rng.range(-hw * 0.3, hw * 0.3), rng.range(-hh * 0.25, hh * 0.25), rng.angle(), 5 + rng.int(0, 4), 1.8, 1, GYERYONG_CRACK);
  },
  leak: { top: '#7a3326', bottom: '#6a2e24', west: '#6a2e24', east: '#6a2e24' },
  topLight: () => ({ color: '#e0603e', strength: 0.24 }),
  crown(k, cx) {
    const { c, hh, wall, lights } = k;
    const top = -hh + TRUNK.top;
    const base = -hh + TRUNK.base;
    lights.push({ x: cx, y: -hh - 24, r: 300, color: '#d8583a', strength: 0.42, flicker: 0.08 });
    wall.add(cx - 200, top, cx + 200, base + 6, (g) => {
      trunkBody(k, g, cx, top, base);
      // 닫힌 틈: 검붉은 불씨가 가늘게
      const split = [cx - 6, top, cx - 12, base - 112, cx + 4, base - 80, cx - 7, base - 46, cx + 2, base - 8];
      inkStroke(g, split, 15, c.ink, 0.3);
      inkStroke(g, split, 9, GYERYONG_CRACK.seam, 0.4);
      inkStroke(g, split, 3.4, GYERYONG_CRACK.glow!, 0.6);
      // 세 줄 발톱 자국: 껍질이 벗겨져 속이 밝다
      for (let j = 0; j < 3; j++) {
        const ox = cx - 70 + j * 15;
        const claw = [ox, base - 120 + j * 4, ox + 18, base - 84 + j * 3, ox + 40, base - 52 + j * 2];
        inkStroke(g, claw, 9, c.ink, 0.8);
        inkStroke(g, claw, 5, c.barkLit, 0.8);
      }
    });
    // 밑동을 비스듬히 감은 허물 두 바퀴
    wall.add(cx - 210, top, cx + 210, base + 6, (g) => {
      for (let j = 0; j < 2; j++) {
        const y0 = top + 30 + j * 58;
        const sp = 92 + j * 34;
        const band = [cx - sp, y0 + 34, cx - sp * 0.4, y0 + 20, cx + sp * 0.2, y0 + 6, cx + sp * 0.8, y0 - 8, cx + sp * 1.1, y0 - 14];
        skinRibbon(g, band, 30, j * 1.3, 1.4, c.ink);
      }
    });
  },
  wall(k) {
    const { rng, hw, hh, wall, c } = k;
    // 안쪽 뿌리에 감긴 허물. 뿌리 줄을 넘나들며 뒤틀린다
    for (let side = 0; side < 4; side++) {
      const span = side < 2 ? hw : hh;
      // 가운데 줄이 경계에서 22 밖, 너비 30: 싸움터 안으로는 들지 않는다
      const out = 32;
      for (let s = -span - 40 + rng.range(0, 260); s < span - 200; s += rng.range(520, 820)) {
        const len = Math.min(rng.range(280, 460), span + 40 - s);
        const pts: number[] = [];
        const amp = rng.range(5, 10);
        const ph = rng.angle();
        for (let u = 0; u <= len; u += 18) {
          const [x, y] = wallSpot(k, side, s + u, out + Math.sin(ph + u / 70) * amp);
          pts.push(x, y);
        }
        const twist = rng.angle();
        const turns = rng.range(2, 3.4);
        const b = boundsOf(pts, 24);
        wall.add(b.x0, b.y0, b.x1, b.y1, (g) => skinRibbon(g, pts, 30, twist, turns, c.ink));
      }
    }
  },
};

// ── 가짜 봉황: 재로 메운 금, 걸개와 딱총 ─────────────────────────────────────

/** 재가 메운 금: 빛이 없다 */
export const BONGHWANG_ASH: CrackLook = { ink: '#100a0f', seam: '#4f4446', glow: '#8d8079', light: null, strength: 0 };
/** 드물게 남은 불씨 */
export const BONGHWANG_EMBER: CrackLook = { ink: '#100a0f', seam: '#6b3a2e', glow: '#a4502e', light: '#c0603a', strength: 0.12 };
const HEMP = mix(P.paperAged, P.ashDark, 0.48);
const HEMP_FOLD = mix(HEMP, '#463136', 0.35);
const DYE = mix(P.persimmon, P.henRust, 0.45);
const DYE_DARK = mix(P.cinnabar, '#463136', 0.3);
const POLE = '#7d6a55';

/** 걸개 한 장: 서툴게 그린 봉황과 해 */
function banner(k: SunrootKit, g: G2, cx: number, y0: number, y1: number, half: number, seed: number): void {
  const r = new Rng(seed);
  const { ink } = k.c;
  // 천: 위는 줄에 걸려 살짝 처지고, 아래는 올이 풀렸다
  const edge: number[] = [];
  for (let x = -half; x <= half; x += 40) edge.push(cx + x, y0 + 8 * (1 - (x / half) ** 2));
  for (let x = half; x >= -half; x -= 16) edge.push(cx + x, y1 - (Math.round((x + half) / 16) % 2 ? r.range(6, 13) : 0));
  fillCut(g, edge, HEMP);
  // 접힌 그늘 두 줄
  g.fillStyle = HEMP_FOLD;
  for (const fx of [-0.42, 0.18]) {
    const x = cx + fx * half;
    g.beginPath();
    g.moveTo(x, y0 + 10);
    g.lineTo(x + 24, y0 + 10);
    g.lineTo(x + 30, y1 - 14);
    g.lineTo(x + 8, y1 - 12);
    g.closePath();
    g.fill();
  }
  // 해: 오른쪽 위의 붉은 동그라미
  g.fillStyle = DYE_DARK;
  g.beginPath();
  g.arc(cx + half * 0.6, y0 + 42, 22, 0, Math.PI * 2);
  g.fill();
  // 봉황(이라고 그린 것): 통통한 몸, 꺾인 목, 볏 셋, 날개 하나, 꼬리 셋과 눈 무늬
  const bx = cx - half * 0.08;
  const by = y0 + (y1 - y0) * 0.58;
  g.fillStyle = DYE;
  g.beginPath();
  g.ellipse(bx, by, 44, 22, -0.15, 0, Math.PI * 2);
  g.fill();
  inkStroke(g, [bx + 34, by - 8, bx + 50, by - 30, bx + 44, by - 48], 12, DYE, 0.2);
  g.beginPath();
  g.arc(bx + 46, by - 52, 10, 0, Math.PI * 2);
  g.fill();
  for (let j = 0; j < 3; j++) inkStroke(g, [bx + 42 + j * 5, by - 60, bx + 38 + j * 9, by - 76 - j * 3], 4.5, DYE_DARK, 0.6);
  inkStroke(g, [bx - 20, by - 6, bx + 2, by - 34, bx + 26, by - 14], 9, DYE_DARK, 0.5);
  for (let j = 0; j < 3; j++) {
    const tail = [bx - 38, by + 2, bx - 90, by - 10 + j * 16, bx - 150 + j * 14, by - 40 + j * 30, bx - 180 + j * 20, by - 22 + j * 28];
    inkStroke(g, tail, 10 - j * 1.5, DYE, 0.7);
    const ex = tail[6]!;
    const ey = tail[7]!;
    g.fillStyle = DYE_DARK;
    g.beginPath();
    g.arc(ex, ey, 6, 0, Math.PI * 2);
    g.fill();
  }
  // 먹으로 대충 그은 테두리
  g.strokeStyle = ink;
  g.lineWidth = 2;
  g.beginPath();
  g.ellipse(bx, by, 45, 23, -0.15, 0.3, Math.PI * 1.6);
  g.stroke();
  // 천의 테두리
  g.strokeStyle = ink;
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(edge[0]!, edge[1]!);
  for (let i = 2; i < edge.length; i += 2) g.lineTo(edge[i]!, edge[i + 1]!);
  g.closePath();
  g.stroke();
}

const PRINT = mix(P.ash, P.paperShade, 0.35);

/** 닭발 자국 하나: 앞발가락 셋이 벌어지고 뒷발가락 하나 */
function footprint(g: G2, x: number, y: number, a: number): void {
  const s = 13;
  g.strokeStyle = PRINT;
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  g.beginPath();
  for (const d of [-0.5, 0, 0.5]) {
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a + d) * s * (d === 0 ? 1.15 : 0.9), y + Math.sin(a + d) * s * (d === 0 ? 1.15 : 0.9));
  }
  g.moveTo(x, y);
  g.lineTo(x - Math.cos(a) * s * 0.45, y - Math.sin(a) * s * 0.45);
  g.stroke();
}

const gajjabonghwang: SunrootStyle = {
  cracks(k) {
    const { rng, arena, hw, hh } = k;
    const n = Math.max(3, Math.round((arena.w * arena.h) / 620000));
    for (let i = 0; i < n; i++) {
      const look = i % 3 === 1 ? BONGHWANG_EMBER : BONGHWANG_ASH;
      k.fissure(rng.range(-hw * 0.8, hw * 0.8), rng.range(-hh * 0.8, hh * 0.8), rng.angle(), 7 + rng.int(0, 7), 3.4, 0, look);
    }
  },
  embers: false,
  floor(k) {
    const { rng, inner, floor, hw, hh } = k;
    // 재 위에 찍힌 닭발: 봉황이라더니 발은 닭발이다. 마당을 빙빙 돈 걸음
    const walks = Math.max(4, Math.round((k.arena.w * k.arena.h) / 700000));
    for (let wi = 0; wi < walks; wi++) {
      const path = wander(rng, rng.range(-hw * 0.7, hw * 0.7), rng.range(-hh * 0.65, hh * 0.65), rng.angle(), 40, 10 + rng.int(0, 10), 0.32);
      const prints: number[] = [];
      for (let j = 0; j + 3 < path.length; j += 2) {
        const x = path[j]!;
        const y = path[j + 1]!;
        if (Math.abs(x) > hw - 90 || Math.abs(y) > hh - 90) continue;
        const a = Math.atan2(path[j + 3]! - y, path[j + 2]! - x);
        const side = (j / 2) % 2 ? 1 : -1;
        prints.push(x - Math.sin(a) * 8 * side, y + Math.cos(a) * 8 * side, a + rng.range(-0.15, 0.15));
      }
      if (prints.length === 0) continue;
      const b = boundsOf(prints.filter((_, i) => i % 3 !== 2), 20);
      floor.add(b.x0, b.y0, b.x1, b.y1, (g) => {
        g.globalAlpha = 0.5;
        for (let j = 0; j < prints.length; j += 3) footprint(g, prints[j]!, prints[j + 1]!, prints[j + 2]!);
        g.globalAlpha = 1;
      });
    }
    // 터진 딱총의 종이 껍데기: 바랜 붉은 종이와 누런 종이 조각
    const red = mix(P.cinnabar, P.ashDark, 0.55);
    const pale = mix(P.paperShade, P.ashDark, 0.4);
    scatter(rng, inner, 170, 0.5, (x, y) => {
      const bits: number[] = [];
      const m = 3 + rng.int(0, 5);
      for (let j = 0; j < m; j++) bits.push(x + rng.range(-22, 22), y + rng.range(-16, 16), rng.range(3, 6.5), rng.angle(), rng.chance(0.6) ? 1 : 0);
      floor.at(x, y, 30, (g) => {
        g.globalAlpha = 0.55;
        for (let j = 0; j < bits.length; j += 5) {
          const bx = bits[j]!;
          const by = bits[j + 1]!;
          const s = bits[j + 2]!;
          const a = bits[j + 3]!;
          g.fillStyle = bits[j + 4] ? red : pale;
          g.beginPath();
          g.moveTo(bx + Math.cos(a) * s, by + Math.sin(a) * s);
          g.lineTo(bx + Math.cos(a + 1.9) * s * 0.6, by + Math.sin(a + 1.9) * s * 0.6);
          g.lineTo(bx + Math.cos(a + 3.1) * s, by + Math.sin(a + 3.1) * s);
          g.lineTo(bx + Math.cos(a + 4.6) * s * 0.7, by + Math.sin(a + 4.6) * s * 0.7);
          g.closePath();
          g.fill();
        }
        g.globalAlpha = 1;
      });
    });
  },
  leak: { top: '#6a3a2c', bottom: '#5a3328', west: '#5a3328', east: '#5a3328' },
  topLight: () => ({ color: '#c8703e', strength: 0.2 }),
  crown(k, cx) {
    const { c, hh, wall, lights } = k;
    const top = -hh + TRUNK.top;
    const base = -hh + TRUNK.base;
    // 걸개를 비추는 불: 무대다
    lights.push({ x: cx, y: -hh - 40, r: 300, color: '#ffb866', strength: 0.36, flicker: 0.06 });
    const half = 250;
    const y0 = -hh - 172;
    const y1 = -hh - 14;
    const seed = k.rng.u32();
    wall.add(cx - half - 40, y0 - 30, cx + half + 40, base + 6, (g) => {
      trunkBody(k, g, cx, top, base);
      // 장대 둘: 밑은 벽 경계 밖에 박혔다
      for (const sx of [-1, 1]) {
        const px = cx + sx * (half + 14);
        inkStroke(g, [px, y0 - 24, px + sx * 2, -hh - 6], 15, c.ink, 0.1);
        inkStroke(g, [px, y0 - 24, px + sx * 2, -hh - 6], 10, POLE, 0.1);
        for (let j = 0; j < 4; j++) inkStroke(g, [px - 5, y0 + j * 40, px + 5, y0 + j * 40 + 2], 2, c.ink, 0);
      }
      // 걸개를 매단 줄
      inkStroke(g, [cx - half - 14, y0 - 18, cx, y0 - 6, cx + half + 14, y0 - 18], 3, c.ink, 0.1);
      banner(k, g, cx, y0, y1, half, seed);
    });
  },
  wall(k) {
    const { rng, hw, hh, wall, c } = k;
    // 딱총 줄: 위 벽 뿌리에 늘어진 줄, 붉은 종이 통이 매달렸다
    for (let x = -hw + rng.range(80, 260); x < hw - 120; x += rng.range(520, 760)) {
      const len = rng.range(200, 300);
      // 걸개 앞은 비운다
      if (x + len > k.cx - 300 && x < k.cx + 300) continue;
      const sag = rng.range(18, 34);
      const y = -hh - rng.range(60, 96);
      const pts: number[] = [];
      for (let u = 0; u <= len; u += 20) pts.push(x + u, y + sag * Math.sin((u / len) * Math.PI));
      const tubes: number[] = [];
      for (let i = 2; i < pts.length - 2; i += 2) tubes.push(pts[i]!, pts[i + 1]!, rng.range(-0.3, 0.3));
      const b = boundsOf(pts, 26);
      wall.add(b.x0, b.y0, b.x1, b.y1, (g) => {
        inkStroke(g, pts, 2.4, c.ink, 0);
        for (let i = 0; i < tubes.length; i += 3) {
          const tx = tubes[i]!;
          const ty = tubes[i + 1]!;
          g.save();
          g.translate(tx, ty + 9);
          g.rotate(tubes[i + 2]!);
          g.fillStyle = c.ink;
          g.fillRect(-4.6, -9, 9.2, 19);
          g.fillStyle = DYE_DARK;
          g.fillRect(-3, -7.5, 6, 16);
          g.fillStyle = mix(P.paperShade, P.ashDark, 0.3);
          g.fillRect(-3, -7.5, 6, 3);
          g.restore();
        }
      });
    }
  },
};

// ── 첫닭: 동쪽이 먼저 밝는다 ────────────────────────────────────────────────

/** 서쪽: 빛 없는 금 */
export const DAWN_WEST: CrackLook = { ink: '#100a0f', seam: '#4a2a2d', glow: null, light: null, strength: 0 };
/** 가운데: 붉은 벽면에 여린 감빛 */
export const DAWN_MID: CrackLook = { ink: '#100a0f', seam: '#93492b', glow: mix(P.persimmon, '#93492b', 0.45), light: '#f08a48', strength: 0.14 };
/** 동쪽: 누런 빛이 샌다 */
export const DAWN_EAST: CrackLook = { ink: '#100a0f', seam: '#c0602f', glow: P.dawn, light: '#ffb060', strength: 0.3 };

/** 첫 가지: 뿌리보다 밝은 산 나무 */
const BRANCH = '#93705f';
const BRANCH_DARK = '#6a4c47';

/** x 자리의 금 (서쪽 · 가운데 · 동쪽 세 칸. 고르게 번지지 않고 칸마다 한 번에 바뀐다) */
export function dawnBand(x: number, hw: number): CrackLook {
  if (x < -hw / 3) return DAWN_WEST;
  if (x < hw / 3) return DAWN_MID;
  return DAWN_EAST;
}

const cheotdak: SunrootStyle = {
  cracks(k) {
    const { rng, arena, hw, hh } = k;
    // 동서로 누운 금. 동쪽에 더 많다
    const n = Math.max(4, Math.round((arena.w * arena.h) / 480000));
    for (let i = 0; i < n; i++) {
      const u = Math.sqrt(rng.next());
      const x = -hw * 0.85 + u * hw * 1.7;
      const y = rng.range(-hh * 0.8, hh * 0.8);
      const a = (rng.chance(0.5) ? 0 : Math.PI) + rng.range(-0.35, 0.35);
      const pts = wander(rng, x, y, a, 34, 8 + rng.int(0, 6), 0.3);
      // 칸마다 끊어 그 칸의 빛으로 찍는다(이음매는 한 점 겹친다)
      let run: number[] = [pts[0]!, pts[1]!];
      let look = dawnBand(pts[0]!, hw);
      for (let j = 2; j < pts.length; j += 2) {
        const nl = dawnBand(pts[j]!, hw);
        run.push(pts[j]!, pts[j + 1]!);
        if (nl !== look) {
          k.crackAlong(run, 2.3, look);
          run = [pts[j]!, pts[j + 1]!];
          look = nl;
        }
      }
      k.crackAlong(run, 2.3, look);
      // 짧은 곁가지
      for (let j = 4; j < pts.length - 4; j += 6) {
        if (rng.chance(0.4)) k.fissure(pts[j]!, pts[j + 1]!, a + rng.sign() * rng.range(0.6, 1.1), 2 + rng.int(0, 3), 1.4, 2, dawnBand(pts[j]!, hw));
      }
    }
  },
  leak: { top: '#8a472d', bottom: '#5e3127', west: '#3a2026', east: '#d9925a' },
  topLight: (x, k) => {
    if (x < -k.hw / 3) return { color: '#e08048', strength: 0.12 };
    if (x < k.hw / 3) return { color: '#ff9a4a', strength: 0.26 };
    return { color: '#ffc070', strength: 0.42 };
  },
  crown(k, cx) {
    const { c, hh, hw, wall, lights } = k;
    const top = -hh + TRUNK.top;
    const base = -hh + TRUNK.base;
    lights.push({ x: cx, y: -hh - 24, r: 300, color: '#ffc070', strength: 0.4, flicker: 0.08 });
    // 첫 가지: 밑동에서 동쪽으로 벽 위를 따라 뻗는다
    const end = Math.min(hw + 60, cx + 640);
    const branch: number[] = [];
    for (let x = cx + 60; x <= end; x += 40) {
      const t = (x - cx - 60) / Math.max(1, end - cx - 60);
      branch.push(x, -hh - 112 - 34 * t + 10 * Math.sin(t * 5.5));
    }
    const twigs: number[][] = [];
    for (let i = 4; i < branch.length - 2; i += 4) {
      const bx = branch[i]!;
      const by = branch[i + 1]!;
      const up = (i / 4) % 2 === 0;
      twigs.push([bx, by, bx + 26, by + (up ? -30 : 24), bx + 44, by + (up ? -46 : 40)]);
    }
    const b = boundsOf(branch, 70);
    wall.add(Math.min(cx - 200, b.x0), top - 20, Math.max(cx + 200, b.x1), base + 6, (g) => {
      for (const tw of twigs) twig(g, tw, 7, BRANCH_DARK, k);
      twig(g, branch, 30, BRANCH, k);
      // 가지의 동쪽 끝은 벌써 볕을 받는다
      const lit = branch.slice(Math.floor(branch.length * 0.55) & ~1);
      taper(g, lit.map((v, i) => v + (i % 2 ? -7 : 0)), 7, 3, mix(BRANCH, P.dawn, 0.45));
      trunkBody(k, g, cx, top, base);
      // 틈은 닫혔다: 빛은 동쪽 벽에서 온다
      inkStroke(g, [cx - 6, top, cx - 15, base - 112, cx + 5, base - 78, cx - 9, base - 44, cx + 3, base - 10], 6, c.ink, 0.4);
      // 홰: 밑동에 새끼로 동여맨 가로대. 발톱에 긁혔다
      const py = base - 44;
      const pole: number[] = [];
      for (let x = cx - 250; x <= cx + 262; x += 32) pole.push(x, py + 5 * Math.sin(((x - cx + 250) / 512) * Math.PI));
      taper(g, pole, 26, 22, c.ink);
      taper(g, pole, 21, 17, BRANCH);
      taper(g, pole.map((v, i) => v + (i % 2 ? 6 : 0)), 6, 5, BRANCH_DARK);
      taper(g, pole.map((v, i) => v + (i % 2 ? -5 : 0)), 3, 2.4, mix(BRANCH, P.dawn, 0.35));
      // 자른 끝의 나이테
      for (const [ex, ey] of [[pole[0]!, pole[1]!], [pole[pole.length - 2]!, pole[pole.length - 1]!]] as const) {
        g.fillStyle = c.ink;
        g.beginPath();
        g.ellipse(ex, ey, 6.5, 12.5, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = mix(BRANCH, P.paperShade, 0.35);
        g.beginPath();
        g.ellipse(ex, ey, 4.5, 10, 0, 0, Math.PI * 2);
        g.fill();
      }
      // 새끼 감은 자리 둘
      g.strokeStyle = c.ink;
      g.lineWidth = 4.5;
      g.beginPath();
      for (const lx of [cx - 88, cx + 92]) for (let j = 0; j < 3; j++) {
        g.moveTo(lx - 10 + j * 7, py - 14);
        g.lineTo(lx - 2 + j * 7, py + 14);
      }
      g.stroke();
      g.strokeStyle = mix(P.paperShade, '#715151', 0.35);
      g.lineWidth = 2.6;
      g.stroke();
      // 발톱 자국
      g.strokeStyle = BRANCH_DARK;
      g.lineWidth = 1.6;
      g.beginPath();
      for (let x = cx - 200; x < cx + 230; x += 37) {
        if (Math.abs(x - cx + 88) < 20 || Math.abs(x - cx - 92) < 20) continue;
        for (let j = 0; j < 3; j++) {
          g.moveTo(x + j * 4, py - 6);
          g.lineTo(x + j * 4 + 3, py + 2);
        }
      }
      g.stroke();
    });
  },
  wall(k) {
    const { rng, hw, hh, wall, lights, c } = k;
    // 동쪽 벽: 뿌리 틈으로 볕이 샌다. 서쪽으로 누운 볕살 조각
    // 밑동의 틈과 같은 말씨: 뿌리가 갈라진 자리마다 볕이 샌다
    for (let y = -hh - 60 + rng.range(0, 80); y < hh + 60; y += rng.range(90, 230)) {
      lights.push({ x: hw + 24, y, r: 190, color: '#ffc070', strength: 0.38, flicker: 0.06 });
      const x0 = hw + rng.range(22, 104);
      const a = Math.PI + rng.range(-0.7, 0.7);
      const len = rng.range(34, 70);
      const w = rng.range(7, 12);
      const pts: number[] = [];
      for (let j = 0; j <= 3; j++) {
        const t = j / 3;
        const z = (j % 2 ? 1 : -1) * rng.range(3, 8) * (j > 0 && j < 3 ? 1 : 0);
        pts.push(x0 + Math.cos(a) * len * t - Math.sin(a) * z, y + Math.sin(a) * len * t + Math.cos(a) * z);
      }
      // 싸움터 경계 안으로는 들지 않는다
      for (let j = 0; j < pts.length; j += 2) pts[j] = Math.max(pts[j]!, hw + 10);
      wall.add(x0 - len - 12, y - len - 12, x0 + 12, y + len + 12, (g) => {
        inkStroke(g, pts, w + 6, c.ink, 0.3);
        inkStroke(g, pts, w + 2, DAWN_EAST.seam, 0.4);
        inkStroke(g, pts, w * 0.55, P.dawn, 0.55);
      });
    }
  },
};

// ── 어미: 빛 없는 알껍데기 금, 둥지 테, 금줄 ────────────────────────────────

/** 빛 없는 금 */
export const EOMI_CRACK: CrackLook = { ink: '#0e080b', seam: '#2e2226', glow: null, light: null, strength: 0 };
const STRAW_DIM = mix(P.paperShade, '#463136', 0.4);
const DOWN = mix(P.bone, P.henGrey, 0.4);
const ROPE = mix(P.paperShade, '#715151', 0.45);
const PAPER_STRIP = mix(P.paper, P.ashDark, 0.3);

const eomi: SunrootStyle = {
  cracks(k) {
    const { rng, arena, hw, hh, floor, c } = k;
    // 알껍데기처럼 잘게 갈라진 자리: 둥근 무리 안에서 이웃한 점끼리 잇는다
    const lip = mix(c.ash, P.bone, 0.25);
    const groups = Math.max(4, Math.round((arena.w * arena.h) / 560000));
    for (let gi = 0; gi < groups; gi++) {
      const gx = rng.range(-hw * 0.78, hw * 0.78);
      const gy = rng.range(-hh * 0.72, hh * 0.72);
      const R = rng.range(170, 290);
      const cell = 58;
      const cols = Math.ceil((R * 2) / cell) + 1;
      // 칸을 비틀어 돌리고 크게 흔든다: 바둑판이 아니라 알껍데기 금
      const rot = rng.angle();
      const cr = Math.cos(rot);
      const sr = Math.sin(rot);
      const pt: Array<[number, number] | null> = [];
      for (let iy = 0; iy < cols; iy++) {
        for (let ix = 0; ix < cols; ix++) {
          const u = -R + ix * cell + rng.range(-24, 24) + (iy % 2) * cell * 0.5;
          const v = -R + iy * cell * 0.86 + rng.range(-22, 22);
          const x = gx + u * cr - v * sr;
          const y = gy + u * sr + v * cr;
          pt.push(Math.hypot(x - gx, y - gy) < R && Math.abs(x) < hw - 40 && Math.abs(y) < hh - 40 ? [x, y] : null);
        }
      }
      const lines: number[][] = [];
      for (let iy = 0; iy < cols; iy++) {
        for (let ix = 0; ix < cols; ix++) {
          const a = pt[iy * cols + ix];
          if (!a) continue;
          const near = 1 - Math.hypot(a[0] - gx, a[1] - gy) / R;
          // 엇갈린 줄이라 이웃은 옆 하나와 아래 둘이다(세모 칸이 섞인다)
          const down = iy % 2 ? [[0, 1], [1, 1]] : [[-1, 1], [0, 1]];
          for (const [dx, dy] of [[1, 0], ...down] as const) {
            if (ix + dx < 0 || ix + dx >= cols || iy + dy >= cols) continue;
            const b = pt[(iy + dy) * cols + ix + dx];
            if (!b || !rng.chance(0.14 + 0.46 * near)) continue;
            lines.push([a[0], a[1], (a[0] + b[0]) / 2 + rng.range(-8, 8), (a[1] + b[1]) / 2 + rng.range(-8, 8), b[0], b[1]]);
          }
        }
      }
      floor.add(gx - R - 10, gy - R - 10, gx + R + 10, gy + R + 10, (g) => {
        g.globalAlpha = 0.5;
        for (const l of lines) inkStroke(g, l.map((v) => v + 1.6), 1.2, lip, 0.5);
        g.globalAlpha = 0.75;
        for (const l of lines) inkStroke(g, l, 2.4, EOMI_CRACK.ink, 0.5);
        g.globalAlpha = 1;
      });
      // 무리에서 뻗어 나간 굵은 금 하나
      k.fissure(gx, gy, rng.angle(), 5 + rng.int(0, 4), 2.2, 1, EOMI_CRACK, 0.5);
    }
  },
  embers: false,
  leak: { top: '#4a2a26', bottom: '#3e2422', west: '#3e2422', east: '#3e2422' },
  topLight: () => ({ color: '#c07048', strength: 0.1 }),
  crown(k, cx) {
    const { c, hh, wall, rng } = k;
    // 둥지 무더기: 밑동 자리를 잔가지와 짚이 덮었다. 빛은 없다
    const top = -hh - 182;
    const mound = cutBlob(rng, cx, -hh - 78, 236, 76, 0.12, 14).map((v, i) => (i % 2 ? Math.min(v, -hh - 6) : v));
    const sticks: number[][] = [];
    for (let i = 0; i < 46; i++) {
      const a = rng.range(-0.5, 0.5) + (rng.chance(0.5) ? 0 : Math.PI);
      const x = cx + rng.range(-200, 200);
      const y = -hh - rng.range(26, 160);
      const l = rng.range(60, 130);
      const pts = [x, y, x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 + rng.range(-5, 5), x + Math.cos(a) * l, y + Math.sin(a) * l];
      for (let j = 1; j < pts.length; j += 2) pts[j] = Math.min(pts[j]!, -hh - 8);
      sticks.push(pts);
    }
    const straws: number[][] = [];
    for (let i = 0; i < 40; i++) {
      const x = cx + rng.range(-210, 210);
      const y = -hh - rng.range(20, 150);
      const a = rng.angle();
      const l = rng.range(24, 46);
      straws.push([x, y, x + Math.cos(a) * l, Math.min(-hh - 6, y + Math.sin(a) * l)]);
    }
    const downs: number[] = [];
    for (let i = 0; i < 6; i++) downs.push(cx + rng.range(-170, 170), -hh - rng.range(40, 140), rng.range(7, 12), rng.angle());
    wall.add(cx - 260, top, cx + 260, -hh, (g) => {
      fillCut(g, mound, '#4a3234');
      traceCut(g, mound);
      g.strokeStyle = c.ink;
      g.lineWidth = 4;
      g.stroke();
      sticks.forEach((s, i) => twig(g, s, 5 + (i % 3), i % 2 ? c.bark : c.barkDark, k));
      for (const s of straws) inkStroke(g, s, 2.2, STRAW_DIM, 0.5);
      for (let i = 0; i < downs.length; i += 4) {
        const d = cutBlob(new Rng(i + 7), downs[i]!, downs[i + 1]!, downs[i + 2]!, downs[i + 2]! * 0.6, 0.4, 7);
        fillCut(g, d, DOWN);
      }
    });
  },
  wall(k) {
    const { rng, hw, hh, wall, c } = k;
    // 둥지 테: 벽 경계 바깥을 따라 잔가지와 짚을 엮었다(경계 안으로는 넘어오지 않는다)
    for (let side = 0; side < 4; side++) {
      const span = (side < 2 ? hw : hh) + 40;
      const ax = wallAxes(side);
      for (let s = -span; s < span; s += rng.range(26, 40)) {
        const out = rng.range(8, 60);
        const [x, y] = wallSpot(k, side, s, out);
        const a = Math.atan2(ax.ty, ax.tx) + (rng.chance(0.5) ? 0 : Math.PI) + rng.range(-0.4, 0.4);
        const l = rng.range(70, 140);
        const pts = [x, y, x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l];
        // 바깥으로만: 벽 경계에서 6 안쪽까지만 다가온다
        for (let j = 0; j < pts.length; j += 2) {
          const d = (pts[j]! - wallSpot(k, side, 0, 0)[0]) * ax.ox + (pts[j + 1]! - wallSpot(k, side, 0, 0)[1]) * ax.oy;
          if (d < 6) {
            pts[j] = pts[j]! + ax.ox * (6 - d);
            pts[j + 1] = pts[j + 1]! + ax.oy * (6 - d);
          }
        }
        const w = rng.range(5, 8);
        const body = rng.chance(0.5) ? c.barkDark : c.bark;
        const straw = rng.chance(0.6);
        const sx = x + ax.ox * rng.range(4, 20);
        const sy = y + ax.oy * rng.range(4, 20);
        const sa = a + rng.range(-0.8, 0.8);
        // 짚 끝도 경계 밖에 머문다(바깥으로 4 넘게)
        const reach = (Math.cos(sa) * ax.ox + Math.sin(sa) * ax.oy) * 44;
        const room = (sx - wallSpot(k, side, 0, 0)[0]) * ax.ox + (sy - wallSpot(k, side, 0, 0)[1]) * ax.oy - 4;
        const sl = reach < 0 ? Math.min(rng.range(26, 44), (room / -reach) * 44) : rng.range(26, 44);
        const b = boundsOf(pts, 14);
        wall.add(b.x0 - 50, b.y0 - 50, b.x1 + 50, b.y1 + 50, (g) => {
          twig(g, pts, w, body, k);
          if (straw) inkStroke(g, [sx, sy, sx + Math.cos(sa) * sl, sy + Math.sin(sa) * sl], 2.2, STRAW_DIM, 0.5);
        });
      }
    }
    // 금줄: 위 벽에 친 새끼줄. 종이와 숯을 끼웠다. 가운데 둥지 무더기에서 양쪽으로
    const ropeY = -hh - 112;
    const ties: Array<[number, number]> = [];
    for (const [from, to] of [[-hw - 40, k.cx - 230], [k.cx + 230, hw + 40]] as const) {
      const n = Math.max(1, Math.round((to - from) / rng.range(380, 520)));
      for (let i = 0; i < n; i++) ties.push([from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n]);
    }
    for (const [xa, xb] of ties) {
      const sag = rng.range(16, 28);
      const pts: number[] = [];
      for (let x = xa; x <= xb; x += 24) pts.push(x, ropeY + sag * Math.sin(((x - xa) / (xb - xa)) * Math.PI));
      const hang: number[] = [];
      for (let j = 4; j < pts.length - 2; j += 4) hang.push(pts[j]!, pts[j + 1]!, j % 12 === 0 ? 1 : 0, rng.range(-0.2, 0.2));
      const b = boundsOf(pts, 40);
      wall.add(b.x0, b.y0, b.x1, b.y1 + 30, (g) => {
        inkStroke(g, pts, 9, c.ink, 0.1);
        inkStroke(g, pts, 6, ROPE, 0.1);
        // 왼새끼의 꼬임
        g.strokeStyle = c.ink;
        g.lineWidth = 1.2;
        g.beginPath();
        for (let j = 0; j < pts.length - 2; j += 2) {
          g.moveTo(pts[j]! - 2, pts[j + 1]! - 3);
          g.lineTo(pts[j]! + 3, pts[j + 1]! + 3);
        }
        g.stroke();
        for (let j = 0; j < hang.length; j += 4) {
          const hx = hang[j]!;
          const hy = hang[j + 1]!;
          g.save();
          g.translate(hx, hy + 2);
          g.rotate(hang[j + 3]!);
          if (hang[j + 2]) {
            // 숯 덩이
            g.fillStyle = c.ink;
            g.fillRect(-7, 0, 14, 11);
            g.fillStyle = '#2a2224';
            g.fillRect(-5, 1.5, 10, 8);
          } else {
            // 접은 종이
            g.fillStyle = c.ink;
            g.fillRect(-5.5, -1, 11, 25);
            g.fillStyle = PAPER_STRIP;
            g.fillRect(-4, 0, 8, 22);
            g.fillStyle = mix(PAPER_STRIP, P.ashDark, 0.4);
            g.fillRect(-4, 11, 8, 2);
          }
          g.restore();
        }
      });
    }
  },
};

/** 우두머리 id → 싸움터 바닥 */
export const ARENA5: Readonly<Record<string, SunrootStyle>> = Object.freeze({ gyeryong, gajjabonghwang, cheotdak, eomi });
