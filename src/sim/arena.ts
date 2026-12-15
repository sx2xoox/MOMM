/**
 * 싸움터: 크기 정하기, 소품 뿌리기, 벽·소품 충돌.
 */
import type { Rng } from '@/core/rng';
import { Biomes, Props } from './registry';
import type { Arena, CombatSpec } from './types';
import type { SimProp } from './internal';
import type { World } from './world';

const CELL = 128;
/** 이 반지름까지는 격자 한 칸만 보면 된다(소품을 그만큼 부풀려 등록한다) */
const QUERY_MARGIN = 48;
const NO_PROPS: number[] = [];

/** 움직이지 않는 소품을 칸마다 적어 둔 격자. 싸움이 시작될 때 한 번 만든다 */
export class PropGrid {
  private cols = 1;
  private rows = 1;
  private ox = 0;
  private oy = 0;
  private cells: number[][] = [];

  build(arena: Arena, props: readonly SimProp[]): void {
    this.ox = -arena.w / 2;
    this.oy = -arena.h / 2;
    this.cols = Math.max(1, Math.ceil(arena.w / CELL));
    this.rows = Math.max(1, Math.ceil(arena.h / CELL));
    const n = this.cols * this.rows;
    this.cells.length = n;
    for (let i = 0; i < n; i++) this.cells[i] = NO_PROPS;
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      const hw = (p.rect ? p.w / 2 : p.r) + QUERY_MARGIN;
      const hh = (p.rect ? p.h / 2 : p.r) + QUERY_MARGIN;
      const x0 = Math.max(0, Math.floor((p.x - hw - this.ox) / CELL));
      const x1 = Math.min(this.cols - 1, Math.floor((p.x + hw - this.ox) / CELL));
      const y0 = Math.max(0, Math.floor((p.y - hh - this.oy) / CELL));
      const y1 = Math.min(this.rows - 1, Math.floor((p.y + hh - this.oy) / CELL));
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const c = cy * this.cols + cx;
          if (this.cells[c] === NO_PROPS) this.cells[c] = [];
          this.cells[c].push(i);
        }
      }
    }
  }

  /** (x, y) 가 든 칸의 소품 번호들. 반지름 QUERY_MARGIN 이하의 원 질의에만 쓴다 */
  at(x: number, y: number): readonly number[] {
    const cx = Math.floor((x - this.ox) / CELL);
    const cy = Math.floor((y - this.oy) / CELL);
    if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) return NO_PROPS;
    return this.cells[cy * this.cols + cx];
  }
}

function overlapsProp(p: SimProp, x: number, y: number, r: number): boolean {
  if (p.rect) {
    const dx = Math.abs(x - p.x) - p.w / 2;
    const dy = Math.abs(y - p.y) - p.h / 2;
    if (dx > r || dy > r) return false;
    if (dx <= 0 || dy <= 0) return true;
    return dx * dx + dy * dy <= r * r;
  }
  const dx = x - p.x;
  const dy = y - p.y;
  const rr = r + p.r;
  return dx * dx + dy * dy <= rr * rr;
}

/** 원과 겹치는 소품 하나(단단하거나 부서지는 것). 없으면 null */
export function propAt(w: World, x: number, y: number, r: number): SimProp | null {
  const props = w.props;
  if (r <= QUERY_MARGIN) {
    const cell = w.propGrid.at(x, y);
    for (let i = 0; i < cell.length; i++) {
      const p = props[cell[i]];
      if (!p.dead && overlapsProp(p, x, y, r)) return p;
    }
    return null;
  }
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (!p.dead && overlapsProp(p, x, y, r)) return p;
  }
  return null;
}

function pushOutOne(p: SimProp, b: { x: number; y: number }, r: number): boolean {
  if (p.rect) {
    const hw = p.w / 2;
    const hh = p.h / 2;
    const lx = b.x - p.x;
    const ly = b.y - p.y;
    const cx = lx < -hw ? -hw : lx > hw ? hw : lx;
    const cy = ly < -hh ? -hh : ly > hh ? hh : ly;
    let dx = lx - cx;
    let dy = ly - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 > r * r) return false;
    if (d2 > 1e-6) {
      const d = Math.sqrt(d2);
      b.x = p.x + cx + (dx / d) * r;
      b.y = p.y + cy + (dy / d) * r;
      return true;
    }
    // 중심이 사각형 안: 가장 가까운 변으로 내보낸다
    dx = hw - Math.abs(lx);
    dy = hh - Math.abs(ly);
    if (dx < dy) b.x = p.x + (lx < 0 ? -hw - r : hw + r);
    else b.y = p.y + (ly < 0 ? -hh - r : hh + r);
    return true;
  }
  const dx = b.x - p.x;
  const dy = b.y - p.y;
  const rr = r + p.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return false;
  if (d2 < 1e-6) {
    b.x = p.x + rr;
    return true;
  }
  const d = Math.sqrt(d2);
  b.x = p.x + (dx / d) * rr;
  b.y = p.y + (dy / d) * rr;
  return true;
}

/**
 * 원을 단단한 소품 밖으로 밀어낸다. 닿은 소품(마지막 것)을 돌려준다 — 없으면 null.
 * 위치만 고치므로 벽을 타고 미끄러지는 움직임이 저절로 나온다.
 */
export function pushOutOfProps(w: World, b: { x: number; y: number }, r: number): SimProp | null {
  const props = w.props;
  let hit: SimProp | null = null;
  if (r <= QUERY_MARGIN) {
    const cell = w.propGrid.at(b.x, b.y);
    for (let i = 0; i < cell.length; i++) {
      const p = props[cell[i]];
      if (p.solid && !p.dead && pushOutOne(p, b, r)) hit = p;
    }
    return hit;
  }
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (p.solid && !p.dead && pushOutOne(p, b, r)) hit = p;
  }
  return hit;
}

/** 원을 싸움터 안으로 넣는다. 벽에 닿았으면 true */
export function clampToArena(arena: Arena, b: { x: number; y: number }, r: number): boolean {
  const hw = arena.w / 2 - r;
  const hh = arena.h / 2 - r;
  let hit = false;
  if (b.x < -hw) {
    b.x = -hw;
    hit = true;
  } else if (b.x > hw) {
    b.x = hw;
    hit = true;
  }
  if (b.y < -hh) {
    b.y = -hh;
    hit = true;
  } else if (b.y > hh) {
    b.y = hh;
    hit = true;
  }
  return hit;
}

/** 벽 밖이거나 단단한 소품과 겹치는가 */
export function blockedAt(w: World, x: number, y: number, r: number): boolean {
  const a = w.arena;
  if (x - r < -a.w / 2 || x + r > a.w / 2 || y - r < -a.h / 2 || y + r > a.h / 2) return true;
  const props = w.props;
  if (r <= QUERY_MARGIN) {
    const cell = w.propGrid.at(x, y);
    for (let i = 0; i < cell.length; i++) {
      const p = props[cell[i]];
      if (p.solid && !p.dead && overlapsProp(p, x, y, r)) return true;
    }
    return false;
  }
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (p.solid && !p.dead && overlapsProp(p, x, y, r)) return true;
  }
  return false;
}

/** 밤손님이 서는 자리. 우두머리 길목은 아래쪽, 그 밖에는 한가운데 */
export function playerStart(arena: Arena, kind: CombatSpec['kind'], slot: number, count: number): { x: number; y: number } {
  const cy = kind === 'boss' ? arena.h * 0.24 : 0;
  if (count <= 1) return { x: 0, y: cy };
  const a = (slot / count) * Math.PI * 2 - Math.PI / 2;
  return { x: Math.cos(a) * 44, y: cy + Math.sin(a) * 44 };
}

/** 우두머리가 서는 자리 */
export function bossStart(arena: Arena): { x: number; y: number } {
  return { x: 0, y: -arena.h * 0.2 };
}

/**
 * 싸움터를 짓는다. 크기는 경(biome)의 범위 안에서 씨앗으로 정하고,
 * 소품은 density(백만 제곱 단위당 개수)만큼 뿌리되 밤손님이 서는 자리 둘레는 비워 둔다.
 */
export function buildArena(w: World, spec: CombatSpec, rng: Rng): void {
  const biome = Biomes.get(spec.biomeId);
  const aw = Math.round(rng.range(biome.arena.w[0], biome.arena.w[1]));
  const ah = Math.round(rng.range(biome.arena.h[0], biome.arena.h[1]));
  const arena = w.arena;
  arena.biomeId = biome.id;
  arena.w = aw;
  arena.h = ah;
  arena.seed = rng.u32();
  arena.ground = biome.ground;

  const props = w.props;
  props.length = 0;
  const million = (aw * ah) / 1e6;
  const thin = spec.kind === 'boss' ? 0.4 : 1;
  const start = playerStart(arena, spec.kind, 0, 1);
  const boss = bossStart(arena);
  for (const entry of biome.props) {
    const def = Props.get(entry.prop);
    const want = entry.density * million * thin;
    let count = Math.floor(want);
    if (rng.chance(want - count)) count++;
    const pr = def.rect ? Math.max(def.rect.w, def.rect.h) / 2 : (def.r ?? 16);
    for (let n = 0; n < count; n++) {
      for (let attempt = 0; attempt < 16; attempt++) {
        const x = rng.range(-aw / 2 + pr + 70, aw / 2 - pr - 70);
        const y = rng.range(-ah / 2 + pr + 70, ah / 2 - pr - 70);
        const ds = Math.hypot(x - start.x, y - start.y);
        if (ds < 280 + pr) continue;
        if (spec.kind === 'boss' && Math.hypot(x - boss.x, y - boss.y) < 300 + pr) continue;
        let crowded = false;
        for (let i = 0; i < props.length; i++) {
          const q = props[i];
          const gap = pr + q.r + 72;
          if ((q.x - x) * (q.x - x) + (q.y - y) * (q.y - y) < gap * gap) {
            crowded = true;
            break;
          }
        }
        if (crowded) continue;
        props.push({
          id: w.newId(),
          defId: def.id,
          def,
          x,
          y,
          r: pr,
          w: def.rect ? def.rect.w : pr * 2,
          h: def.rect ? def.rect.h : pr * 2,
          rect: !!def.rect,
          solid: def.solid,
          hp: def.hp ?? Infinity,
          destructible: def.hp !== undefined,
          shake: 0,
          dead: false,
        });
        break;
      }
    }
  }
  w.propGrid.build(arena, props);
}
