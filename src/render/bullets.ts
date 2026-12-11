/**
 * 탄 그림. 원점 = 중심, +x = 진행 방향, 단위 = 월드 단위.
 *
 * 읽히는 것이 먼저다:
 *  - 닭의 탄(team 1): 더운 색 몸 + 검붉은 테 + 얇은 먹선 + 허옇게 달아오른 심. 밤 바탕에서 가장 먼저 눈에 들어와야 한다.
 *    "굵은 탄" 설정이 켜지면 먹선 바깥에 흰 테를 한 겹 더 두른다.
 *  - 밤손님의 탄(team 0): 찬 색 몸 + 쪽빛 테 + 흰 심. 닭의 탄보다 테가 가늘어 조용하다.
 * 꼬리(trail)는 렌더러가 그린다. 여기서는 굽지 않는다.
 */
import type { BulletLook, BulletShape } from './look';
import { P } from './palette';
import type { G } from './rigs/api';
import { eggPts, kit } from './rigs/kit';

const TAU = Math.PI * 2;

export const BULLET_SHAPES: readonly BulletShape[] = [
  'orb', 'pellet', 'egg', 'feather', 'arrow', 'needle', 'blade', 'flame', 'coin', 'bolt', 'shard', 'ink', 'ring', 'wisp',
  'stone', 'seed', 'bone', 'ricecake', 'bead', 'smoke', 'star', 'kernel', 'ttakji',
];

/** 진영 기본색 */
const TEAM = [
  { body: P.jade, rim: '#0d2238', core: P.moon },
  { body: P.persimmon, rim: '#4f140d', core: P.dawnHot },
] as const;

/** 꼴이 차지하는 반경(반지름 = 1 기준). 굽는 캔버스 크기를 정한다 */
const REACH: Record<BulletShape, number> = {
  orb: 1.0, pellet: 1.3, egg: 1.35, feather: 1.75, arrow: 2.1, needle: 1.9, blade: 1.5, flame: 2.2, coin: 1.0, bolt: 2.0,
  shard: 2.05, ink: 1.9, ring: 1.0, wisp: 2.3, stone: 1.1, seed: 1.55, bone: 1.65, ricecake: 1.2, bead: 1.4, smoke: 1.7, star: 1.3,
  kernel: 1.2, ttakji: 1.42,
};

interface Shape {
  /** 몸 */
  body: Path2D;
  /** 몸을 채우는 규칙(구멍 난 꼴) */
  rule?: CanvasFillRule;
  /** 심: 면으로 칠한다 */
  core?: Path2D;
  /** 심: 선으로 긋는다(굵기는 반지름의 배율) */
  coreLine?: { pts: number[]; width: number; smooth?: boolean };
  /** 몸 위에 테 색으로 긋는 금 */
  marks?: { pts: number[]; width: number }[];
  /** 떨어져 나온 작은 조각들(몸과 같은 색) */
  bits?: Path2D[];
}

function shapeOf(shape: BulletShape, seed: number): Shape {
  switch (shape) {
    case 'orb':
      return { body: kit.circle(0, 0, 1), core: kit.circle(0.12, -0.06, 0.5) };

    case 'pellet':
      return { body: kit.ellipse(0, 0, 1.28, 0.82), core: kit.ellipse(0.22, -0.05, 0.62, 0.34) };

    case 'egg':
      // 뾰족한 쪽이 앞
      return { body: kit.blob(eggPts(0.1, 0, 1.72, 2.5, 0.7, Math.PI / 2), 0.5), core: kit.ellipse(-0.1, -0.28, 0.62, 0.3, -0.2) };

    case 'feather': {
      const body = kit.blob([-1.7, 0, -1.1, -0.42, -0.1, -0.6, 0.9, -0.42, 1.75, 0, 0.9, 0.42, -0.1, 0.6, -1.1, 0.42], 0.45);
      return {
        body,
        coreLine: { pts: [-1.6, 0, 1.6, 0], width: 0.2 },
        marks: [
          { pts: [-0.7, -0.52, -0.3, -0.12], width: 0.14 },
          { pts: [-0.2, 0.56, 0.2, 0.14], width: 0.14 },
          { pts: [0.5, -0.5, 0.8, -0.14], width: 0.12 },
        ],
      };
    }

    case 'arrow': {
      const p = new Path2D();
      // 깃
      p.moveTo(-2.05, -0.62);
      p.lineTo(-1.2, -0.16);
      p.lineTo(0.9, -0.16);
      // 촉
      p.lineTo(0.8, -0.66);
      p.lineTo(2.1, 0);
      p.lineTo(0.8, 0.66);
      p.lineTo(0.9, 0.16);
      p.lineTo(-1.2, 0.16);
      p.lineTo(-2.05, 0.62);
      p.lineTo(-1.7, 0);
      p.closePath();
      return { body: p, core: kit.poly([0.95, -0.32, 1.72, 0, 0.95, 0.32]), coreLine: { pts: [-1.3, 0, 0.8, 0], width: 0.12 } };
    }

    case 'needle':
      return { body: kit.blob([-1.9, 0, -0.6, -0.24, 0.8, -0.2, 1.9, 0, 0.8, 0.2, -0.6, 0.24], 0.4), coreLine: { pts: [-1.2, 0, 1.5, 0], width: 0.13 } };

    case 'blade': {
      // 앞으로 부른 초승달
      const p = new Path2D();
      p.arc(-0.55, 0, 1.55, -1.25, 1.25);
      p.arc(-1.35, 0, 1.62, 1.02, -1.02, true);
      p.closePath();
      const c = new Path2D();
      c.arc(-0.5, 0, 1.3, -0.95, 0.95);
      c.arc(-0.78, 0, 1.36, 0.82, -0.82, true);
      c.closePath();
      return { body: p, core: c };
    }

    case 'flame': {
      const body = kit.blob([1.0, 0, 0.55, -0.8, -0.3, -0.82, -1.1, -0.3, -2.2, -0.42, -1.3, 0.12, -1.9, 0.62, -0.7, 0.66, 0.4, 0.86], 0.5);
      return { body, core: kit.blob([0.62, 0.02, 0.2, -0.42, -0.5, -0.3, -1.1, 0.08, -0.4, 0.36, 0.22, 0.46], 0.5) };
    }

    case 'coin': {
      const p = new Path2D();
      p.arc(0, 0, 1, 0, TAU);
      p.rect(-0.36, -0.36, 0.72, 0.72);
      return { body: p, rule: 'evenodd', coreLine: { pts: arcPts(0, 0, 0.72, 3.5, 5.3), width: 0.16, smooth: true } };
    }

    case 'bolt':
      return {
        body: kit.poly([-2.0, -0.3, -0.55, -0.92, -0.25, -0.28, 2.0, -0.62, 0.5, 0.86, 0.2, 0.22, -1.7, 0.7, -0.9, -0.02]),
        coreLine: { pts: [-1.5, -0.1, -0.5, -0.5, 0.0, 0.04, 1.5, -0.4], width: 0.2 },
      };

    case 'shard':
      return { body: kit.poly([2.05, 0, 0.1, -0.74, -1.4, -0.2, -0.3, 0.78]), core: kit.poly([1.75, -0.02, 0.12, -0.52, -1.05, -0.16, -0.1, 0.06]) };

    case 'ink': {
      const pts = kit.jitter(kit.ring(0.2, 0, 0.92, 0.84, 9), 0.12, seed);
      // 뒤로 끌린 꼬리
      pts[10] = -1.35;
      pts[11] = 0.1;
      return {
        body: kit.blob(pts, 0.6),
        core: kit.ellipse(0.42, -0.3, 0.3, 0.17, -0.5),
        bits: [kit.circle(-1.7, -0.25, 0.2), kit.circle(-1.45, 0.52, 0.15)],
      };
    }

    case 'ring': {
      const p = new Path2D();
      p.arc(0, 0, 1, 0, TAU);
      p.arc(0, 0, 0.6, 0, TAU);
      return { body: p, rule: 'evenodd', coreLine: { pts: arcPts(0, 0, 0.8, 0, TAU), width: 0.12, smooth: true } };
    }

    case 'wisp': {
      // 둥근 머리에 갈라진 꼬리
      const body = kit.blob([1.0, 0, 0.6, -0.82, -0.3, -0.9, -1.0, -0.5, -2.3, -0.78, -1.5, -0.08, -2.05, 0.52, -1.0, 0.48, -0.3, 0.9, 0.6, 0.82], 0.5);
      return { body, core: kit.circle(0.18, 0, 0.5), bits: [kit.circle(-2.2, 0.05, 0.16)] };
    }

    case 'stone': {
      const pts = kit.jitter(kit.ring(0, 0, 1.02, 0.94, 7, 0.4), 0.14, seed + 3);
      return { body: kit.poly(pts), core: kit.poly([pts[8]! * 0.8, pts[9]! * 0.8, pts[10]! * 0.86, pts[11]! * 0.86, pts[12]! * 0.8, pts[13]! * 0.8, 0.1, -0.1]) };
    }

    case 'seed':
      return {
        body: kit.blob([1.55, 0, 0.4, -0.66, -0.7, -0.62, -1.15, 0, -0.7, 0.62, 0.4, 0.66], 0.45),
        coreLine: { pts: [-0.7, -0.12, 0.2, -0.2, 1.0, -0.04], width: 0.2, smooth: true },
      };

    case 'bone': {
      const p = new Path2D();
      p.rect(-1.0, -0.26, 2.0, 0.52);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          p.moveTo(sx * 1.16 + 0.42, sy * 0.3);
          p.arc(sx * 1.16, sy * 0.3, 0.42, 0, TAU);
        }
      }
      return { body: p, rule: 'nonzero', coreLine: { pts: [-0.85, -0.02, 0.85, -0.02], width: 0.2 } };
    }

    case 'ricecake': {
      const pts = kit.jitter([1.15, -0.2, 0.7, -0.86, -0.5, -0.9, -1.15, -0.4, -1.1, 0.5, -0.4, 0.92, 0.7, 0.86, 1.18, 0.4], 0.06, seed + 5);
      return { body: kit.blob(pts, 0.6), core: kit.ellipse(-0.1, -0.3, 0.66, 0.3, -0.12) };
    }

    case 'bead': {
      const p = new Path2D();
      p.arc(0, 0, 0.92, 0, TAU);
      // 구슬을 도는 가는 고리
      const ring = new Path2D();
      ring.ellipse(0, 0, 1.4, 0.44, -0.5, 0, TAU);
      ring.ellipse(0, 0, 1.2, 0.26, -0.5, 0, TAU);
      return { body: p, coreLine: { pts: arcPts(0, 0, 0.56, 3.5, 5.0), width: 0.2, smooth: true }, core: kit.circle(0.3, 0.3, 0.13), bits: [ring] };
    }

    case 'smoke': {
      const p = new Path2D();
      const puffs: [number, number, number][] = [
        [0.45, 0.02, 0.82],
        [-0.3, -0.5, 0.68],
        [-0.32, 0.5, 0.64],
        [-1.0, 0, 0.58],
      ];
      for (const [x, y, r] of puffs) {
        p.moveTo(x + r, y);
        p.arc(x, y, r, 0, TAU);
      }
      return { body: p, core: kit.circle(0.42, -0.08, 0.44) };
    }

    case 'star': {
      const outer: number[] = [];
      const inner: number[] = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        const r = i % 2 ? 0.56 : 1.3;
        outer.push(Math.cos(a) * r, Math.sin(a) * r);
        inner.push(Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46);
      }
      return { body: kit.poly(outer), core: kit.poly(inner) };
    }

    case 'kernel':
      // 옥수수 알: 앞이 넓고 뒤가 뾰족하다
      return {
        body: kit.blob([1.0, -0.5, 1.12, 0, 1.0, 0.5, 0.3, 0.82, -0.7, 0.42, -1.2, 0, -0.7, -0.42, 0.3, -0.82], 0.5),
        core: kit.ellipse(0.42, 0, 0.36, 0.42),
      };

    case 'ttakji': {
      // 딱지: 두 장의 종이를 엇갈려 접은 네모. 접혀 들어간 가장자리가 테두리 띠로 남고, 그 안에서
      // 위아래 날개는 밝은 종이, 양옆 날개는 몸 색이다. 테두리가 있어야 종이로 읽힌다
      // (테 없이 네 쪽으로 나눠 칠하면 위에서 본 보석이나 피라미드로 읽힌다). 날개 끝은 바람개비처럼 엇물린다.
      const q = kit.jitter([-0.96, -0.96, 0.96, -0.94, 0.95, 0.96, -0.94, 0.95], 0.035, seed + 9);
      const f = 0.24;
      const n = [q[0]! + f, q[1]! + f, q[2]! - f, q[3]! + f, q[4]! - f, q[5]! - f, q[6]! + f, q[7]! - f];
      const e = 0.09;
      const core = new Path2D();
      core.addPath(kit.poly([n[0]! + e, n[1]! + e * 0.7, n[2]! - e, n[3]! + e * 0.7, 0.12, 0.02]));
      core.addPath(kit.poly([n[4]! - e, n[5]! - e * 0.7, n[6]! + e, n[7]! - e * 0.7, -0.12, -0.02]));
      return {
        body: kit.poly(q),
        core,
        marks: [
          { pts: [n[0]!, n[1]!, n[2]!, n[3]!, n[4]!, n[5]!, n[6]!, n[7]!, n[0]!, n[1]!], width: 0.1 },
          { pts: [n[0]!, n[1]!, 0.16, 0.06], width: 0.1 },
          { pts: [n[2]!, n[3]!, -0.06, 0.16], width: 0.1 },
          { pts: [n[4]!, n[5]!, -0.16, -0.06], width: 0.1 },
          { pts: [n[6]!, n[7]!, 0.06, -0.16], width: 0.1 },
        ],
      };
    }
  }
}

function arcPts(x: number, y: number, r: number, a0: number, a1: number): number[] {
  const out: number[] = [];
  const n = Math.max(4, Math.ceil(Math.abs(a1 - a0) / 0.5));
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    out.push(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  return out;
}

/** 테 굵기(월드 단위). 작은 탄도 테가 사라지지 않게 바닥을 둔다 */
function rimWidth(team: 0 | 1, r: number): number {
  return team === 1 ? Math.max(1.15, r * 0.3) : Math.max(0.8, r * 0.2);
}

const boldWidth = (r: number): number => Math.max(1.0, r * 0.22);

/**
 * 닭의 탄의 바깥 먹선 굵기(월드 단위). 검붉은 테는 붉은 흙 · 그을린 바닥 위에서 바닥에 묻히고, 더운 몸은 흰 땅 위에서
 * 묻힌다. 얇은 먹선 하나를 바깥에 두르면 어느 바닥에서나 탄의 꼴이 갈린다
 */
export const inkWidth = (r: number): number => Math.max(0.9, r * 0.12);

/** 그림이 중심에서 뻗는 최대 거리(월드 단위) */
export function bulletReach(look: BulletLook, team: 0 | 1, radius: number, bold = false): number {
  const r = radius * (look.scale ?? 1);
  const glow = look.glow ?? 0.3;
  const body = r * REACH[look.shape] + rimWidth(team, r) + (team === 1 ? inkWidth(r) + (bold ? boldWidth(r) : 0) : 0);
  return Math.max(body, glow > 0 ? r * (1.55 + 0.7 * glow) : 0) + 1;
}

/**
 * 탄 하나를 그린다. radius = 충돌 반지름(월드 단위). 그림은 radius × (look.scale ?? 1) 을 1 로 보고 짠다.
 * bold = "굵은 탄" 설정(닭의 탄에만 흰 테를 더한다).
 */
export function drawBullet(g: G, look: BulletLook, team: 0 | 1, radius: number, bold = false): void {
  const r = radius * (look.scale ?? 1);
  if (!(r > 0)) return;
  const pal = TEAM[team];
  const body = look.color ?? pal.body;
  const core = look.core ?? pal.core;
  const rim = pal.rim;
  const glow = look.glow ?? 0.3;
  const shape = shapeOf(look.shape, kit.hashStr(look.shape) & 0xfff);
  const rimW = rimWidth(team, r) / r;

  g.save();
  g.scale(r, r);
  g.lineJoin = 'round';
  g.lineCap = 'round';

  // 번짐: 평평한 빛 두 겹
  if (glow > 0) {
    g.fillStyle = kit.alpha(body, 0.08 + 0.1 * glow);
    g.beginPath();
    g.arc(0, 0, 1.55 + 0.7 * glow, 0, TAU);
    g.fill();
    g.fillStyle = kit.alpha(body, 0.1 + 0.12 * glow);
    g.beginPath();
    g.arc(0, 0, 1.2 + 0.4 * glow, 0, TAU);
    g.fill();
  }

  const all = shape.bits ? [shape.body, ...shape.bits] : [shape.body];
  if (team === 1) {
    const inkW = inkWidth(r) / r;
    if (bold) {
      g.strokeStyle = P.white;
      g.lineWidth = (rimW + inkW + boldWidth(r) / r) * 2;
      for (const p of all) g.stroke(p);
    }
    g.strokeStyle = P.ink;
    g.lineWidth = (rimW + inkW) * 2;
    for (const p of all) g.stroke(p);
  }
  g.strokeStyle = rim;
  g.lineWidth = rimW * 2;
  for (const p of all) g.stroke(p);
  g.fillStyle = body;
  for (const p of all) g.fill(p, p === shape.body ? (shape.rule ?? 'nonzero') : 'evenodd');

  if (shape.marks) {
    for (const m of shape.marks) kit.stroke(g, m.pts, m.width, m.width * 0.4, { color: rim, smooth: false, seed: 3, wobble: 0.1 });
  }
  if (shape.core) {
    g.fillStyle = core;
    g.fill(shape.core);
  }
  if (shape.coreLine) {
    const c = shape.coreLine;
    kit.stroke(g, c.pts, c.width, c.width * 0.6, { color: core, smooth: c.smooth === true, seed: 5, wobble: 0.1, profile: 'even' });
  }
  g.restore();
}
