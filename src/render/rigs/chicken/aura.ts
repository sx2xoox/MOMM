/**
 * 닭을 두른 기운 7가지. 몸 뒤(auraBack)와 몸 앞(auraFront)에 나눠 그린다.
 * 빛은 평평한 면 몇 겹으로 낸다(계단 바림). 피격 번쩍임은 몸에만 걸리고 기운은 제 색을 지킨다.
 * 땅에 묻힌 만큼 옅어지고(burrow · 솟기), 쓰러진 우두머리(down)에게는 두르지 않는다.
 */
import type { AuraKind, ChickenLook } from '../../look';
import { P } from '../../palette';
import { kit } from '../kit';
import type { Part } from '../kit';
import { isDown } from './pose';
import type { Rc } from './rc';
import { TAU } from './rc';

/** 기운 이름 전부(갤러리·검사용) */
export const AURA_KINDS: readonly AuraKind[] = ['glow', 'flame', 'frost', 'shadow', 'spark', 'poison', 'dawn'];

interface Core {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

/** 기운이 감쌀 몸의 대강의 자리(size = 1) */
function coreOf(look: ChickenLook): Core {
  switch (look.body) {
    case 'fat':
      return { x: -0.02, y: -0.5, rx: 0.6, ry: 0.56 };
    case 'chick':
      return { x: 0, y: -0.48, rx: 0.4, ry: 0.5 };
    case 'tall':
      return { x: 0, y: -0.56, rx: 0.36, ry: 0.58 };
    case 'feet':
      return { x: 0, y: -0.5, rx: 0.34, ry: 0.54 };
    case 'serpent':
      return { x: -0.1, y: -0.5, rx: 0.56, ry: 0.56 };
    case 'head':
      return { x: 0, y: -0.6, rx: 0.46, ry: 0.48 };
    default:
      return { x: -0.02, y: -0.54, rx: 0.5, ry: 0.56 };
  }
}

/**
 * 땅에 묻힌 만큼 기운이 옅어진다: 주저앉는 정도(sink 0.08 까지)는 그대로, 파고들수록 옅어져 0.25 에서 다 꺼진다.
 * 몸 뒤의 기운은 땅금에서 잘리지 않으므로(rigs/chicken.ts), 땅속으로 들어간 몸 둘레에 기운만 떠 있지 않게 한다
 */
const AURA_SINK: readonly [number, number] = [0.08, 0.25];

function sinkAlpha(rc: Rc): number {
  const s = rc.pose.sink;
  if (!(s > AURA_SINK[0])) return 1;
  const u = Math.min(1, (s - AURA_SINK[0]) / (AURA_SINK[1] - AURA_SINK[0]));
  return 1 - u * u * (3 - 2 * u);
}

/** 기운 하나를 땅에 묻힌 만큼 옅게 그린다. 쓰러진 뒤(down)는 그리지 않는다 */
function faded(rc: Rc, draw: (rc: Rc) => void): void {
  if (!rc.look.aura || isDown(rc.look)) return;
  const a = sinkAlpha(rc);
  if (a <= 0.01) return;
  if (a >= 1) {
    draw(rc);
    return;
  }
  const g = rc.g;
  g.save();
  g.globalAlpha *= a;
  draw(rc);
  g.restore();
}

export function auraBack(rc: Rc): void {
  faded(rc, backOf);
}

export function auraFront(rc: Rc): void {
  faded(rc, frontOf);
}

function backOf(rc: Rc): void {
  const aura = rc.look.aura;
  if (!aura) return;
  const { g, pose: p, w } = rc;
  const c = coreOf(rc.look);
  const color = aura.color;
  const t = p.t;

  switch (aura.kind) {
    case 'glow': {
      // 세 겹의 평평한 빛
      const pulse = 1 + 0.035 * Math.sin(t * 3.2);
      const steps: [number, number][] = [
        [1.5, 0.09],
        [1.25, 0.11],
        [1.04, 0.13],
      ];
      for (const [k, al] of steps) {
        g.fillStyle = kit.alpha(color, al);
        g.beginPath();
        g.ellipse(c.x, c.y, c.rx * k * pulse, c.ry * k * pulse, 0, 0, TAU);
        g.fill();
      }
      return;
    }

    case 'flame': {
      // 몸 뒤에서 타오르는 불길. 혀마다 따로 논다
      const rim = kit.mix(color, P.cinnabar, 0.55);
      const hot = kit.mix(color, P.dawnHot, 0.6);
      const outer: Part[] = [];
      const inner: Path2D[] = [];
      const n = 7;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const ang = Math.PI * (1.08 - u * 1.16);
        const bx = c.x + Math.cos(ang) * c.rx * 0.86;
        const by = c.y - Math.sin(ang) * c.ry * 0.62 + 0.1;
        const tall = (0.34 + 0.24 * Math.sin(u * Math.PI)) * (1 + 0.16 * Math.sin(t * 9 + i * 2.3));
        const line: number[] = [];
        for (let k = 0; k <= 5; k++) {
          const v = k / 5;
          line.push(bx + Math.cos(ang) * 0.1 * v + Math.sin(t * 10 + i * 1.9 + v * 4) * 0.05 * v, by - tall * v);
        }
        outer.push({ path: kit.ribbon(line, 0.2, 0.012, { profile: 'press', seed: rc.seed + i, wobble: 0.12 }), fill: color });
        if (i % 2 === 1) {
          const short = line.map((v, idx) => (idx % 2 ? by - (by - v) * 0.56 : v));
          inner.push(kit.ribbon(short, 0.1, 0.008, { profile: 'press', seed: rc.seed + 20 + i, wobble: 0.12 }));
        }
      }
      kit.group(g, outer, w * 0.7, rim);
      g.fillStyle = hot;
      for (const path of inner) g.fill(path);
      return;
    }

    case 'frost': {
      // 발밑에 깔린 냉기와 떠도는 결정
      g.fillStyle = kit.alpha(color, 0.16);
      g.beginPath();
      g.ellipse(c.x, -0.05, c.rx * 1.3, 0.11, 0, 0, TAU);
      g.fill();
      g.fillStyle = kit.alpha(color, 0.12);
      g.beginPath();
      g.ellipse(c.x, c.y, c.rx * 1.2, c.ry * 1.16, 0, 0, TAU);
      g.fill();
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * TAU + t * 0.5;
        const px = c.x + Math.cos(ang) * c.rx * 1.16;
        const py = c.y + Math.sin(ang) * c.ry * 0.96;
        if (Math.sin(ang) > 0.2) crystal(rc, px, py, 0.055 + 0.02 * kit.hash2(i, rc.seed), color, t * 0.7 + i);
      }
      return;
    }

    case 'shadow': {
      // 몸보다 큰 검은 그림자가 뒤에서 일렁인다. 가장자리만 제 색으로 빛난다
      const dark = kit.mix(color, P.black, 0.78);
      const pts: number[] = [];
      const n = 14;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * TAU;
        const lick = 1.16 + 0.16 * Math.sin(ang * 3 + t * 2.4) + 0.1 * Math.sin(ang * 5 - t * 3.1);
        const up = Math.sin(ang) < 0 ? 1.12 : 0.94;
        pts.push(c.x + Math.cos(ang) * c.rx * lick, c.y + 0.03 + Math.sin(ang) * c.ry * lick * up);
      }
      const path = kit.blob(pts, 0.6);
      g.save();
      g.lineJoin = 'round';
      g.strokeStyle = kit.alpha(color, 0.85);
      g.lineWidth = w * 1.5;
      g.stroke(path);
      g.fillStyle = dark;
      g.fill(path);
      g.restore();
      // 위로 풀려 나가는 가닥
      for (let i = 0; i < 3; i++) {
        const cyc = (t * 0.55 + i * 0.33) % 1;
        const bx = c.x + (i - 1) * c.rx * 0.74;
        const by = c.y - c.ry * 0.95;
        const line = [bx, by, bx + Math.sin(t * 3 + i) * 0.05, by - 0.12 - cyc * 0.1, bx + Math.sin(t * 2 + i * 2) * 0.09, by - 0.24 - cyc * 0.18];
        g.save();
        g.globalAlpha *= 1 - cyc * 0.8;
        g.fillStyle = kit.alpha(color, 0.85);
        g.fill(kit.ribbon(line, 0.07 + w, 0.014, { profile: 'swell', seed: rc.seed + i, wobble: 0.2 }));
        g.fillStyle = dark;
        g.fill(kit.ribbon(line, 0.07, 0.008, { profile: 'swell', seed: rc.seed + i, wobble: 0.2 }));
        g.restore();
      }
      return;
    }

    case 'spark': {
      // 번쩍일 때만 몸 뒤가 밝아진다
      const tick = Math.floor(t / 0.08);
      if (kit.hash2(tick, rc.seed + 3) > 0.6) {
        g.fillStyle = kit.alpha(color, 0.16);
        g.beginPath();
        g.ellipse(c.x, c.y, c.rx * 1.2, c.ry * 1.14, 0, 0, TAU);
        g.fill();
      }
      return;
    }

    case 'poison': {
      // 발밑의 독 안개
      g.fillStyle = kit.alpha(color, 0.2);
      g.beginPath();
      g.ellipse(c.x, -0.04, c.rx * 1.35, 0.12, 0, 0, TAU);
      g.fill();
      g.fillStyle = kit.alpha(color, 0.12);
      g.beginPath();
      g.ellipse(c.x - 0.1, -0.09, c.rx * 0.9, 0.15, 0, 0, TAU);
      g.fill();
      bubbles(rc, c, color, 0, 4);
      return;
    }

    case 'dawn': {
      // 거짓 새벽: 몸 뒤에서 도는 햇살
      const rays = 12;
      const spin = t * 0.5;
      // 해무리: 옅은 원반에 또렷한 테 하나
      g.fillStyle = kit.alpha(color, 0.13);
      g.beginPath();
      g.ellipse(c.x, c.y, c.rx * 1.1, c.ry * 1.06, 0, 0, TAU);
      g.fill();
      g.strokeStyle = kit.alpha(color, 0.75);
      g.lineWidth = w * 0.9;
      g.stroke();
      g.fillStyle = kit.alpha(color, 0.8);
      for (let i = 0; i < rays; i++) {
        const ang = (i / rays) * TAU + spin;
        const long = i % 2 === 0;
        const r0 = Math.max(c.rx, c.ry) * 1.2;
        const r1 = Math.max(c.rx, c.ry) * (long ? 1.8 : 1.45) * (1 + 0.05 * Math.sin(t * 6 + i));
        const half = long ? 0.075 : 0.055;
        g.beginPath();
        g.moveTo(c.x + Math.cos(ang - half) * r0, c.y + Math.sin(ang - half) * r0);
        g.lineTo(c.x + Math.cos(ang) * r1, c.y + Math.sin(ang) * r1);
        g.lineTo(c.x + Math.cos(ang + half) * r0, c.y + Math.sin(ang + half) * r0);
        g.closePath();
        g.fill();
      }
      return;
    }
  }
}

function frontOf(rc: Rc): void {
  const aura = rc.look.aura;
  if (!aura) return;
  const { g, pose: p, w } = rc;
  const c = coreOf(rc.look);
  const color = aura.color;
  const t = p.t;

  switch (aura.kind) {
    case 'flame': {
      // 발치에서 앞으로 넘어오는 작은 불씨 둘
      const rim = kit.mix(color, P.cinnabar, 0.55);
      const parts: Part[] = [];
      for (let i = 0; i < 2; i++) {
        const bx = c.x + (i ? 0.26 : -0.3) * (c.rx / 0.5);
        const tall = 0.16 * (1 + 0.2 * Math.sin(t * 11 + i * 3));
        const sway = Math.sin(t * 9 + i * 2) * 0.03;
        parts.push({ path: kit.blob([bx - 0.05, -0.01, bx + sway, -tall, bx + 0.05, -0.01, bx, 0.02], 0.5), fill: color });
      }
      kit.group(g, parts, w * 0.6, rim);
      return;
    }

    case 'frost': {
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * TAU + t * 0.5;
        const px = c.x + Math.cos(ang) * c.rx * 1.16;
        const py = c.y + Math.sin(ang) * c.ry * 0.96;
        if (Math.sin(ang) <= 0.2) crystal(rc, px, py, 0.055 + 0.02 * kit.hash2(i, rc.seed), color, t * 0.7 + i);
      }
      // 발치의 얼음 조각
      const ice: Part[] = [];
      for (let i = 0; i < 3; i++) {
        const bx = c.x + (i - 1) * c.rx * 0.8 + 0.04;
        const tall = 0.09 + 0.05 * kit.hash2(i, rc.seed + 3);
        ice.push({ path: kit.poly([bx - 0.035, 0.012, bx - 0.008, -tall, bx + 0.04, 0.012]), fill: color });
      }
      kit.group(g, ice, w * 0.6, kit.mix(color, P.indigo, 0.6));
      return;
    }

    case 'shadow': {
      // 떠오르는 검댕
      for (let i = 0; i < 5; i++) {
        const cyc = (t * 0.6 + kit.hash2(i, rc.seed + 5)) % 1;
        const px = c.x + (kit.hash2(i, rc.seed + 6) - 0.5) * c.rx * 2.2;
        const py = c.y + c.ry * 0.7 - cyc * c.ry * 1.9;
        const rad = 0.022 * (1 - cyc) + 0.006;
        g.fillStyle = kit.alpha(color, 0.9 * (1 - cyc));
        g.beginPath();
        g.arc(px, py, rad + w * 0.5, 0, TAU);
        g.fill();
        g.fillStyle = kit.mix(color, P.black, 0.78);
        g.beginPath();
        g.arc(px, py, rad, 0, TAU);
        g.fill();
      }
      return;
    }

    case 'spark': {
      // 몸을 타고 튀는 벼락 조각. 0.08초마다 자리를 바꾼다
      const tick = Math.floor(t / 0.08);
      const hot = kit.mix(color, P.white, 0.7);
      for (let i = 0; i < 4; i++) {
        const sd = rc.seed + tick * 7 + i * 131;
        if (kit.hash2(sd, 1) < 0.3) continue;
        const ang = kit.hash2(sd, 2) * TAU;
        let x = c.x + Math.cos(ang) * c.rx * 0.95;
        let y = c.y + Math.sin(ang) * c.ry * 0.9;
        const dir = ang + (kit.hash2(sd, 3) - 0.5) * 1.6 + Math.PI / 2;
        const bolt: number[] = [x, y];
        for (let k = 0; k < 4; k++) {
          const turn = (k % 2 ? 1 : -1) * (0.7 + kit.hash2(sd, 4 + k) * 0.6);
          const step = 0.1 + 0.09 * kit.hash2(sd, 9 + k);
          x += Math.cos(dir + turn) * step;
          y += Math.sin(dir + turn) * step;
          bolt.push(x, y);
        }
        kit.stroke(g, bolt, 0.06, 0.016, { color, smooth: false, seed: sd, wobble: 0.1 });
        kit.stroke(g, bolt, 0.024, 0.006, { color: hot, smooth: false, seed: sd, wobble: 0.1 });
      }
      return;
    }

    case 'poison': {
      bubbles(rc, c, color, 4, 3);
      return;
    }

    default:
      return;
  }
}

/** 여섯 갈래 서리 결정 */
function crystal(rc: Rc, x: number, y: number, r: number, color: string, spin: number): void {
  const { g } = rc;
  for (let k = 0; k < 3; k++) {
    const ang = spin * 0.4 + (k * Math.PI) / 3;
    const dx = Math.cos(ang) * r;
    const dy = Math.sin(ang) * r;
    kit.stroke(g, [x - dx, y - dy, x + dx, y + dy], r * 0.34, r * 0.34, { color, smooth: false, profile: 'swell', seed: rc.seed + k });
  }
}

/** 올라오다 터지는 독 방울 */
function bubbles(rc: Rc, c: Core, color: string, from: number, count: number): void {
  const { g, pose: p, w } = rc;
  const rim = kit.mix(color, P.ink, 0.55);
  for (let i = from; i < from + count; i++) {
    const cyc = (p.t * (0.45 + 0.2 * kit.hash2(i, rc.seed + 11)) + kit.hash2(i, rc.seed + 12)) % 1;
    const px = c.x + (kit.hash2(i, rc.seed + 13) - 0.5) * c.rx * 2.3 + Math.sin(p.t * 3 + i) * 0.02;
    const py = -0.04 - cyc * c.ry * 1.7;
    const rad = (0.03 + 0.035 * kit.hash2(i, rc.seed + 14)) * (0.5 + 0.5 * Math.min(1, cyc * 4));
    if (cyc > 0.9) {
      // 터지는 순간: 짧은 획 넷
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * TAU + 0.6;
        kit.stroke(g, [px + Math.cos(ang) * rad, py + Math.sin(ang) * rad, px + Math.cos(ang) * rad * 1.9, py + Math.sin(ang) * rad * 1.9], w * 1.1, w * 0.4, { color, smooth: false, seed: i + k });
      }
      continue;
    }
    g.fillStyle = rim;
    g.beginPath();
    g.arc(px, py, rad + w * 0.55, 0, TAU);
    g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.arc(px, py, rad, 0, TAU);
    g.fill();
    g.fillStyle = kit.mix(color, P.white, 0.6);
    g.beginPath();
    g.arc(px - rad * 0.3, py - rad * 0.3, rad * 0.28, 0, TAU);
    g.fill();
  }
}
