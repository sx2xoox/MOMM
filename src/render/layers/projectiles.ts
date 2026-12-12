/**
 * 탄. 어둠 위에 그대로 찍는다(스스로 빛난다) — 어디서든 또렷해야 하니까.
 * 밤손님의 탄은 LAYER.PROJECTILES 에, 닭의 탄은 그보다 위(LAYER.ENEMY_PROJECTILES: 밤손님 연출의 빛 위)에 그린다.
 * 그림은 각도별로 돌려 둔 것을 정수 자리에 찍고, 꼬리는 지나온 자리 몇 점으로 값싸게 그린다.
 */
import { TAU } from '@/core/math';
import type { Projectile, ProjectileDef, WorldView } from '@/sim/types';
import type { Camera } from '../camera';
import { LAYER, type RenderLayer } from '../fx/api';
import type { BulletShape, Color, TrailKind } from '../look';
import { muzzleShift, nearSimMuzzle, type Offset } from '../muzzle';
import { P } from '../palette';
import type { SpriteFrame } from '../rigs/api';
import type { Shared } from './shared';

type G = CanvasRenderingContext2D;

const TRAIL_POINTS = 6;
/** 연장 끝에서 나온 탄이 제 길(시뮬레이션의 자리)로 붙는 데 걸리는 시간 */
const NUDGE_TIME = 0.11;
/** 처음 본 탄이 이보다 늙었으면 어디서 나왔는지 따지지 않는다 */
const NUDGE_BORN = 0.07;
/** 나란히 나가는 탄(옆으로 벌린 여러 발)까지 총구에서 난 것으로 친다 */
const NUDGE_SLACK = 26;

interface Trail {
  /** 지나온 자리 [x, y] × TRAIL_POINTS, 고리 버퍼 */
  pts: Float32Array;
  head: number;
  n: number;
  stamp: number;
}

/** 돌려도 달라 보이지 않는 꼴: 한 장만 쓴다 */
const ROUND: Partial<Record<BulletShape, true>> = { orb: true, pellet: true, bead: true, ring: true, smoke: true, wisp: true };

/** 연장 끝과 시뮬레이션 총구의 차이. on = false 면 총구에서 난 탄이 아니다 */
interface Nudge extends Offset {
  on: boolean;
  stamp: number;
}

interface FrameSlot {
  radius: number;
  frame: SpriteFrame;
}

export interface ProjectileLayer extends RenderLayer {
  /**
   * 닭의 탄. 밤손님의 탄(이 층)과 밤손님 연출의 빛(LAYER.PROJECTILES + 20: 강강술래 · 쥐불 · 썰매의 고리) 위에 그린다:
   * 내 재주의 찬 빛이 내 둘레에 날아드는 닭의 탄을 덮지 않게
   */
  readonly enemy: RenderLayer;
  /** 그림 창고가 바뀌었거나 싸움터가 바뀌었을 때 */
  reset(): void;
}

export function createProjectileLayer(sh: Shared): ProjectileLayer {
  const trails = new Map<number, Trail>();
  const free: Trail[] = [];
  let frames = new WeakMap<ProjectileDef, FrameSlot[]>();
  const mine = new Map<ProjectileDef, Projectile[]>();
  const theirs = new Map<ProjectileDef, Projectile[]>();
  const nudges = new Map<number, Nudge>();
  const freeNudges: Nudge[] = [];
  /** 이번 탄을 그릴 자리에 더할 값 (nudge 가 채운다) */
  let nx = 0;
  let ny = 0;

  /** 갓 쏜 연장의 탄이면 nx, ny 에 연장 끝 쪽으로 당길 만큼을 채운다 */
  function nudge(p: Projectile, world: WorldView): void {
    nx = 0;
    ny = 0;
    if (p.age >= NUDGE_TIME) return;
    let n = nudges.get(p.id);
    if (!n) {
      n = freeNudges.pop() ?? { x: 0, y: 0, on: false, stamp: 0 };
      n.on = false;
      nudges.set(p.id, n);
      if (p.age < NUDGE_BORN && p.source.kind === 'weapon') {
        const owner = world.getPlayer(p.ownerId);
        // 지나온 만큼 되돌린 자리가 총구 근처일 때만: 자리를 따로 정해 쏜 탄(맴도는 것, 떨어지는 것)은 그대로 둔다
        const back = p.speed * p.age;
        if (owner && nearSimMuzzle(owner, p.x - Math.cos(p.angle) * back, p.y - Math.sin(p.angle) * back, NUDGE_SLACK)) {
          n.on = muzzleShift(owner, n);
        }
      }
    }
    n.stamp = sh.frame;
    if (!n.on) return;
    const k = 1 - p.age / NUDGE_TIME;
    const e = k * k * (3 - 2 * k);
    nx = n.x * e;
    ny = n.y * e;
  }

  function frameOf(p: Projectile): SpriteFrame {
    let slots = frames.get(p.def);
    if (!slots) {
      slots = [];
      frames.set(p.def, slots);
    }
    for (let i = 0; i < slots.length; i++) if (slots[i]!.radius === p.radius) return slots[i]!.frame;
    const frame = sh.bank.bullet(p.def.look, p.team, p.radius);
    if (slots.length < 8) slots.push({ radius: p.radius, frame });
    return frame;
  }

  function trailOf(p: Projectile, x: number, y: number): Trail {
    let t = trails.get(p.id);
    if (!t) {
      t = free.pop() ?? { pts: new Float32Array(TRAIL_POINTS * 2), head: 0, n: 0, stamp: 0 };
      t.head = 0;
      t.n = 1;
      t.pts[0] = x;
      t.pts[1] = y;
      trails.set(p.id, t);
    } else {
      const lx = t.pts[t.head * 2]!;
      const ly = t.pts[t.head * 2 + 1]!;
      const gap = Math.max(6, p.speed * 0.014);
      const dx = x - lx;
      const dy = y - ly;
      if (dx * dx + dy * dy >= gap * gap) {
        t.head = (t.head + 1) % TRAIL_POINTS;
        t.pts[t.head * 2] = x;
        t.pts[t.head * 2 + 1] = y;
        if (t.n < TRAIL_POINTS) t.n++;
      }
    }
    t.stamp = sh.frame;
    return t;
  }

  // 같은 색·같은 꼴의 꼬리를 한 번에 채운다
  let batchKey = '';
  let batchOpen = false;
  function batch(g: G, key: string, color: Color, alpha: number): void {
    if (key === batchKey && batchOpen) return;
    flush(g);
    batchKey = key;
    batchOpen = true;
    g.fillStyle = color;
    g.globalAlpha = alpha;
    g.beginPath();
  }
  function flush(g: G): void {
    if (batchOpen) g.fill();
    batchOpen = false;
    batchKey = '';
  }

  function drawTrail(g: G, p: Projectile, t: Trail, x: number, y: number, kind: TrailKind, color: Color): void {
    const n = t.n;
    if (n < 2 && kind === 'line') return;
    const w0 = Math.max(1.6, p.radius * 0.85);
    switch (kind) {
      case 'line':
      case 'frost':
      case 'ink': {
        // 머리가 굵고 끝이 뾰족한 혜성 꼬리. 한쪽 옆을 따라 내려갔다가 반대쪽으로 돌아온다
        const c = kind === 'ink' ? P.black : color;
        batch(g, kind + c, c, kind === 'ink' ? 0.6 : 0.5);
        let px = x;
        let py = y;
        const ox: number[] = lineX;
        const oy: number[] = lineY;
        let m = 0;
        for (let i = 0; i < n; i++) {
          const j = (t.head - i + TRAIL_POINTS) % TRAIL_POINTS;
          const qx = t.pts[j * 2]!;
          const qy = t.pts[j * 2 + 1]!;
          const dx = qx - px;
          const dy = qy - py;
          const len = Math.hypot(dx, dy);
          if (len < 0.5) continue;
          const w = (w0 * (1 - i / n)) / len;
          ox[m] = -dy * w;
          oy[m] = dx * w;
          cx[m] = px;
          cy[m] = py;
          m++;
          px = qx;
          py = qy;
        }
        if (m === 0) return;
        g.moveTo(cx[0]! + ox[0]!, cy[0]! + oy[0]!);
        for (let i = 1; i < m; i++) g.lineTo(cx[i]! + ox[i]!, cy[i]! + oy[i]!);
        g.lineTo(px, py);
        for (let i = m - 1; i >= 0; i--) g.lineTo(cx[i]! - ox[i]!, cy[i]! - oy[i]!);
        g.closePath();
        break;
      }
      case 'dots':
      case 'ember':
      case 'spark': {
        batch(g, kind + color, color, kind === 'dots' ? 0.6 : 0.8);
        for (let i = 0; i < n; i++) {
          const j = (t.head - i + TRAIL_POINTS) % TRAIL_POINTS;
          const k = 1 - i / TRAIL_POINTS;
          const s = Math.max(1, w0 * 0.62 * k);
          let qx = t.pts[j * 2]!;
          let qy = t.pts[j * 2 + 1]!;
          if (kind !== 'dots') {
            // 불티는 지나온 길에서 조금씩 흩어진다
            const h = ((p.id * 31 + j * 17) % 13) / 13 - 0.5;
            qx += h * 7;
            qy += (((p.id * 7 + j * 29) % 11) / 11 - 0.5) * 7 - i * (kind === 'ember' ? 1.4 : 0);
          }
          g.rect(qx - s, qy - s, s * 2, s * 2);
        }
        break;
      }
      case 'smoke': {
        batch(g, kind + color, color, 0.16);
        for (let i = 0; i < n; i++) {
          const j = (t.head - i + TRAIL_POINTS) % TRAIL_POINTS;
          const r = w0 * (0.9 + i * 0.32);
          const qx = t.pts[j * 2]!;
          const qy = t.pts[j * 2 + 1]! - i * 0.8;
          g.moveTo(qx + r, qy);
          g.arc(qx, qy, r, 0, TAU);
        }
        break;
      }
      case 'none':
        break;
    }
  }

  const lineX: number[] = [];
  const lineY: number[] = [];
  const cx: number[] = [];
  const cy: number[] = [];

  /** 같은 정의의 탄끼리 모은다: 꼬리를 한 번에 채우고, 같은 그림을 이어서 찍는다 */
  function bucketOf(def: ProjectileDef, team: number): Projectile[] {
    const map = team === 0 ? mine : theirs;
    let b = map.get(def);
    if (!b) {
      b = [];
      map.set(def, b);
    }
    return b;
  }

  function drawBucket(g: G, list: Projectile[], world: WorldView, cam: Camera, alpha: number): void {
    if (list.length === 0) return;
    const v = cam.view;
    const s = cam.scale;
    const look = list[0]!.def.look;
    const ours = list[0]!.team === 0;
    const kind = look.trail;
    // 닭의 탄은 nudge 를 부르지 않는다: 앞서 그린 내 탄의 당김이 남아 있으면 닭의 탄이 내가 쏠 때마다 옆으로 튄다
    nx = 0;
    ny = 0;
    if (kind && kind !== 'none') {
      // 꼬리 (월드 단위)
      g.setTransform(s, 0, 0, s, cam.tx, cam.ty);
      const color = look.color ?? (list[0]!.team === 1 ? P.persimmon : P.celadon);
      for (let i = 0; i < list.length; i++) {
        const p = list[i]!;
        if (ours) nudge(p, world);
        const x = p.px + (p.x - p.px) * alpha + nx;
        const y = p.py + (p.y - p.py) * alpha - p.z + ny;
        const t = trailOf(p, x, y);
        if (x < v.x0 - 80 || x > v.x1 + 80 || y < v.y0 - 80 || y > v.y1 + 80) continue;
        drawTrail(g, p, t, x, y, kind, color);
      }
      flush(g);
      g.globalAlpha = 1;
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    // 몸 (기기 픽셀, 정수 자리)
    const round = ROUND[look.shape] === true && !look.spin;
    const spin = look.spin ?? 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i]!;
      if (ours) nudge(p, world);
      const x = p.px + (p.x - p.px) * alpha + nx;
      const y = p.py + (p.y - p.py) * alpha + ny;
      if (x < v.x0 - 40 || x > v.x1 + 40 || y - p.z < v.y0 - 40 || y > v.y1 + 40) continue;
      const X = cam.dx(x);
      if (p.z > 0.5) {
        // 던져 올린 탄: 바닥에 그림자가 남고 몸이 떠오른다
        const shd = sh.shadows.get(Math.max(3, p.radius * s * (1 - Math.min(0.5, p.z / 260))));
        g.globalAlpha = 0.8;
        g.drawImage(shd, X - (shd.width >> 1), cam.dy(y) - (shd.height >> 1));
        g.globalAlpha = 1;
      }
      const r = sh.rots.get(frameOf(p), round ? 0 : p.angle + spin * p.age, s);
      g.drawImage(r.img, X - r.half, cam.dy(y - p.z) - r.half);
    }
    list.length = 0;
  }

  function drawTeam(g: G, world: WorldView, cam: Camera, alpha: number, team: 0 | 1): void {
    const ps = world.projectiles;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]!;
      if (!p.dead && p.team === team) bucketOf(p.def, p.team).push(p);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (const list of (team === 0 ? mine : theirs).values()) drawBucket(g, list, world, cam, alpha);
  }

  function draw(g: G, world: WorldView, cam: Camera, alpha: number): void {
    drawTeam(g, world, cam, alpha, 0);
  }

  function drawEnemy(g: G, world: WorldView, cam: Camera, alpha: number): void {
    drawTeam(g, world, cam, alpha, 1);

    // 사라진 탄의 꼬리를 거둔다
    if (sh.frame % 30 === 0) {
      for (const [id, t] of trails) {
        if (t.stamp < sh.frame - 1) {
          trails.delete(id);
          if (free.length < 512) free.push(t);
        }
      }
      for (const [id, n] of nudges) {
        if (n.stamp < sh.frame - 1) {
          nudges.delete(id);
          if (freeNudges.length < 128) freeNudges.push(n);
        }
      }
    }
  }

  return {
    order: LAYER.PROJECTILES,
    space: 'screen',
    draw,
    enemy: { order: LAYER.ENEMY_PROJECTILES, space: 'screen', draw: drawEnemy },
    reset() {
      trails.clear();
      nudges.clear();
      frames = new WeakMap();
      mine.clear();
      theirs.clear();
    },
  };
}
