/**
 * 우두머리 도우미 (docs/plan/bosses.md 0장 「도우미」). 우두머리 여럿과 그 곁닭이 함께 쓴다.
 * 이름이 밑줄로 시작해서 자동 등록에서 빠진다. 쓰는 쪽에서 import 한다:
 *   import { daze, first, hold, relay, step } from './_kit';
 *
 * 약속: BossCtx / EnemyCtx 의 메서드와 b.data 만 쓴다(엔티티를 직접 고치지 않는다).
 * 도우미가 b.data 에 적는 칸은 이름이 kit_ 로 시작한다. 스크립트는 방장에서만 돈다.
 * 자취(trail)만은 숫자 칸에 담을 수 없어 이 모듈 안의 표에 둔다(우두머리가 사라지면 함께 사라진다).
 */
import { DT } from '@/sim/types';
import type { BossCtx, BossPattern, Enemy, EnemyCtx, LText, Script, WorldView } from '@/sim/types';

// ── 스크립트 조각 ──────────────────────────────────────────────────────────

/**
 * 틈. 우두머리가 sec 초 동안 비틀거리며 서 있는다(stun 동작). bark 를 주면 한 줄 대사도 띄운다.
 * 엔진의 기절은 우두머리에게 짧게만 먹으므로, 설계서의 "틈"은 전부 이것이다:  yield* daze(ctx, 1.6, { ko: '어이쿠.' });
 */
export function* daze(ctx: BossCtx, sec: number, bark?: LText): Script {
  const b = ctx.boss;
  ctx.stop(b);
  ctx.setAnim(b, 'stun');
  if (bark !== undefined) ctx.bark(bark);
  yield sec;
  ctx.setAnim(b, 'idle');
}

/**
 * 이 단계에 들어와 처음 부르면 true(그리고 적어 둔다). 그 뒤로는 단계가 바뀔 때까지 false.
 * "단계 n 첫 무늬"를 강제할 때 무늬 run 맨 앞에서 부른다. 여러 갈래를 따로 세려면 key 를 달리한다.
 * 손으로 쓰기보다 ahead(…) 로 무늬를 감싸는 쪽이 빠지지 않는다.
 */
export function first(ctx: BossCtx, key = 'first'): boolean {
  const d = ctx.boss.data;
  const slot = `kit_${key}`;
  if (d[slot] === ctx.phase) return false;
  d[slot] = ctx.phase;
  return true;
}

/** reserve 로 만든 자리들. ahead 가 진짜 무늬와 가른다 */
const reserved = new WeakSet<BossPattern>();

/** ahead 가 적는 재사용 칸. 단계마다 따로 센다(엔진도 단계에 들어서면 재사용을 비운다) */
function coolSlot(ctx: BossCtx, id: string): string {
  return `kit_cd:${ctx.phase}:${id}`;
}

function cooling(ctx: BossCtx, p: BossPattern): boolean {
  const at = ctx.boss.data[coolSlot(ctx, p.id)];
  return at !== undefined && ctx.time < at - 1e-6;
}

function inRange(ctx: BossCtx, p: BossPattern): boolean {
  if (p.range === undefined) return true;
  const d = ctx.distToTarget(ctx.boss);
  return d >= p.range[0] && d <= p.range[1];
}

/** 무늬를 돌리고, 끝나면 그 무늬의 cooldown 을 적어 둔다 */
function* runCooled(ctx: BossCtx, p: BossPattern): Script {
  yield* p.run(ctx);
  const cd = p.cooldown ?? 0;
  if (cd > 0 && p.id !== '') ctx.boss.data[coolSlot(ctx, p.id)] = ctx.time + cd;
}

/** 엔진이 고른 무늬가 ahead 의 셈으로는 아직 재사용 중일 때 대신 돌릴 것. 자리 · 재사용 중 · 사거리 밖은 빼고 가중치로 뽑는다 */
function swap(ctx: BossCtx, list: readonly BossPattern[], skip: BossPattern): BossPattern | null {
  const items: BossPattern[] = [];
  const weights: number[] = [];
  for (const q of list) {
    if (q === skip || reserved.has(q) || cooling(ctx, q) || !inRange(ctx, q)) continue;
    const w = Math.max(0, q.weight ?? 1);
    if (w <= 0) continue;
    items.push(q);
    weights.push(w);
  }
  return items.length > 0 ? ctx.rng.weighted(items, weights) : null;
}

/**
 * 첫 무늬 · 우선 무늬가 하던 차례를 제치게 무늬들을 감싼다.
 * 엔진이 무늬를 고를 때마다 pick(ctx) 를 먼저 묻고, 무늬를 돌려주면 고른 무늬 대신 그것을 돌린다. null 이면 고른 무늬 그대로.
 *   const crow: BossPattern = { id: 'cheotureum', weight: 1, cooldown: 16, range: [0, 700], run: cheotureum };
 *   patterns: ahead((c) => (first(c) ? crow : null), [crow, …])
 * pick 은 무늬(BossPattern) 대신 run 함수를 돌려줘도 된다. 그 함수가 patterns 의 어느 무늬의 run 이면 그 무늬로 친다.
 * 재사용: 감싼 무늬는 돌고 나면 제 cooldown 을 b.data 에 적는다. 끼어들어 돈 무늬도 적는다. 그래서 "첫 무늬, 그 뒤 cd 16" 이
 * 그대로 지켜진다: 엔진이 아직 재사용 중인 무늬를 고르면 감싼 쪽이 쓸 수 있는 다른 무늬(자리 · 재사용 중 · 사거리 밖은 뺀다)로
 * 바꿔 돌린다. 바꿀 것이 없으면 그 차례는 쉰다.
 * 남는 어긋남: 끼어든 차례의 원래 무늬(엔진이 고른 것)에는 엔진이 cooldown 을 건다. 그 무늬는 돌지 않고 한 번 쉰다.
 * 첫 무늬가 따로 없는 우선 무늬는 patterns 에 reserve(id) 로 자리만 둔다.
 */
export function ahead(pick: (ctx: BossCtx) => BossPattern | ((ctx: BossCtx) => Script) | null, patterns: BossPattern[]): BossPattern[] {
  const list = patterns;
  const known = (f: (ctx: BossCtx) => Script): BossPattern => list.find((q) => q.run === f) ?? { id: '', run: f };
  return patterns.map((p) => {
    const wrapped: BossPattern = {
      ...p,
      *run(ctx: BossCtx): Script {
        const got = pick(ctx);
        if (got !== null) {
          yield* runCooled(ctx, typeof got === 'function' ? known(got) : got);
          return;
        }
        if (reserved.has(p) || !cooling(ctx, p)) {
          yield* runCooled(ctx, p);
          return;
        }
        const alt = swap(ctx, list, p);
        if (alt !== null) yield* runCooled(ctx, alt);
        else yield 0;
      },
    };
    if (reserved.has(p)) reserved.add(wrapped);
    return wrapped;
  });
}

/**
 * 첫 무늬 · 우선 무늬의 자리. 단계의 patterns 에 넣어 두는 빈 무늬다(weight 0.01 · cooldown 99 · range 없음).
 * 진짜 무늬는 ahead 의 pick 이 돌린다. 엔진이 이 자리를 골라도 pick 이 아무것도 내지 않으면 곧바로 끝난다.
 * 엔진은 방금 쓴 무늬를 거푸 고르지 않으니, 무늬가 하나뿐인 단계에서는 이 자리가 한 번 끼어든다.
 */
export function reserve(id: string): BossPattern {
  const p: BossPattern = {
    id,
    weight: 0.01,
    cooldown: 99,
    *run(): Script {
      yield 0;
    },
  };
  reserved.add(p);
  return p;
}

/**
 * 엔진 도우미(crow · charge · moveTo · leap)를 한 틱씩 손으로 돌리며 틱마다 each(t) 를 부른다. gen 의 돌려준 값을 그대로 돌려준다.
 * t 는 step 을 부른 뒤 흐른 초(첫 틱 0). 긴 기다림(yield 0.8)도 틱으로 쪼개므로 each 는 기다리는 동안에도 틱마다 돈다.
 *   const done = yield* step(ctx.crow({ charge: 6, damage: 24 }), () => relay(ctx, 'east', 1, layEast));
 *   yield* step(ctx.charge(a, { windup: 0.9, … }), (t) => { if (t < 0.9 && beat(t, 0.3)) ctx.fx('dust', b.x, b.y) });
 */
export function* step<T>(gen: Generator<number, T, void>, each: (t: number) => void): Generator<number, T, void> {
  let n = 0;
  let r = gen.next();
  while (r.done !== true) {
    let wait = r.value;
    do {
      each(n * DT);
      n++;
      yield 0;
      wait -= DT;
    } while (wait > 1e-6);
    r = gen.next();
  }
  return r.value;
}

/** sec 초를 틱마다 돌며 기다린다. 틱마다 each(t) 를 부른다(t = 흐른 초, 첫 틱 0). 이어 깔기, 무적 살피기, 걸음 */
export function* hold(ctx: BossCtx, sec: number, each?: (t: number) => void): Script {
  let n = 0;
  while (sec - n * ctx.dt > 1e-6) {
    if (each !== undefined) each(n * ctx.dt);
    n++;
    yield 0;
  }
}

/** 쓰러지는 연출 끝의 가라앉기(초): 누운 몸이 땅(재 · 깃 무더기)에 가라앉는 시간 */
export const SINK_T = 0.9;

/**
 * 쓰러지는 연출(death)의 끝: 누운 몸이 SINK_T 초에 걸쳐 땅에 가라앉는다(쓰러진 우두머리의 burrow 는 리그가 눕는 자세에서
 * 천천히 내려앉는 그림으로 그린다). 엔진이 몸을 걷을 때 툭 사라지지 않게 마지막에 부른다
 */
export function* sinkAway(ctx: BossCtx, sec = SINK_T): Script {
  ctx.stop(ctx.boss);
  ctx.setAnim(ctx.boss, 'burrow');
  yield sec;
}

/** step · hold 의 each(t) 안에서: t 가 period 의 배수를 막 넘은 틱(t = 0 포함)에 true. "0.3초마다 한 번 긁는다" */
export function beat(t: number, period: number): boolean {
  return Math.floor(t / period + 1e-6) !== Math.floor((t - DT) / period + 1e-6);
}

/**
 * 이어 깔기. 끊기면 안 되는 장판을 period 마다 다시 깐다. 처음 부르는 틱에 곧바로 깐다. 깔았으면 true.
 * lay 안에서 ctx.zone 에 delay 0.45 · duration period 로 깔면 앞 장이 꺼지는 틱에 뒷 장이 켜진다.
 * 틱마다 부른다(hold · step 의 each 안에서). 한동안 부르지 않았다가 다시 부르면 그 틱에 곧바로 깐다.
 * 기억은 b.data['kit_relay:' + key].
 */
export function relay(ctx: BossCtx, key: string, period: number, lay: () => void): boolean {
  const d = ctx.boss.data;
  const slot = `kit_relay:${key}`;
  const at = d[slot];
  const now = ctx.time;
  if (at !== undefined && now < at - 1e-6) return false;
  lay();
  d[slot] = at !== undefined && now - at < ctx.dt * 1.5 ? at + period : now + period;
  return true;
}

/** relay 를 처음으로 돌린다: 다음에 부르면 곧바로 깐다(폭이 바뀌어 새 장을 당장 깔아야 할 때) */
export function relayReset(ctx: BossCtx, key: string): void {
  delete ctx.boss.data[`kit_relay:${key}`];
}

/** charge 뒤에 부른다. (x0, y0) 에서 달린 거리가 dist − 40 에 못 미치면 벽이나 소품에 박힌 것이다 */
export function stuck(x0: number, y0: number, b: Enemy, dist: number): boolean {
  return Math.hypot(b.x - x0, b.y - y0) < dist - 40;
}

// ── 읽기 (조율 4차: 잘 피하는 손을 무는 뒷수) ─────────────────────────────

/**
 * 표적이 비켜 가는 자리: 지금 자리에 지금 걸음(속도) × lead 초를 더한다. 걸음으로 가는 거리는 cap 까지만 본다
 * (구르는 중의 빠른 걸음을 그대로 읽으면 싸움터 끝까지 내다본다). 싸움터 안 margin 까지로 자른다. 표적이 없으면 null.
 * 뒷수(앞 공격을 피한 쪽을 노리는 수)가 쓴다. 장판은 깔 때 그 자리로 굳으므로 전조는 그대로 보인다.
 */
export function readDodge(ctx: BossCtx, lead: number, cap = 160, margin = 40): { x: number; y: number } | null {
  const t = ctx.target(ctx.boss);
  if (t === null) return null;
  let dx = t.vx * lead;
  let dy = t.vy * lead;
  const d = Math.hypot(dx, dy);
  if (d > cap) {
    dx *= cap / d;
    dy *= cap / d;
  }
  const hw = Math.max(0, ctx.arena.w / 2 - margin);
  const hh = Math.max(0, ctx.arena.h / 2 - margin);
  return { x: Math.max(-hw, Math.min(hw, t.x + dx)), y: Math.max(-hh, Math.min(hh, t.y + dy)) };
}

/**
 * 표적이 걷는 쪽: (ox, oy) 에서 angle 로 본 표적 걸음의 옆(+1 이면 angle 을 키우는 쪽). 거의 서 있으면 rng 로 고른다.
 * 쓸어 가는 무늬(계룡의 불 뿜기와 같은 셈)가 이쪽으로 한 장씩 옮겨 간다: 늘 하던 쪽으로 비키면 다음 장에 선다.
 */
export function walkSide(ctx: BossCtx, ox: number, oy: number, angle: number): 1 | -1 {
  const t = ctx.target(ctx.boss);
  const fallback: 1 | -1 = ctx.rng.chance(0.5) ? 1 : -1;
  if (t === null) return fallback;
  const cr = Math.cos(angle) * t.vy - Math.sin(angle) * t.vx;
  if (Math.abs(cr) <= 20) return fallback;
  // 표적이 (ox, oy) 의 반대편에 있어도 같은 뜻이 되게, 표적까지의 각으로 본다
  const ta = Math.atan2(t.y - oy, t.x - ox);
  const along = Math.cos(ta - angle) >= 0 ? 1 : -1;
  return (cr > 0 ? 1 : -1) * along > 0 ? 1 : -1;
}

// ── 찾기 ───────────────────────────────────────────────────────────────────

/** 살아 있는 그 id 의 닭 전부(새 배열) */
export function mates(world: WorldView, defId: string): Enemy[] {
  const out: Enemy[] = [];
  for (const e of world.enemies) if (!e.dead && e.defId === defId) out.push(e);
  return out;
}

/** 싸움터의 우두머리. 없으면 null. 쓰러지는 중이면 hp ≤ 0 이다(곁닭의 onDeath 는 그때 아무것도 하지 않는다) */
export function bossOf(world: WorldView): Enemy | null {
  if (world.combat.bossId < 0) return null;
  const b = world.getEnemy(world.combat.bossId);
  return b !== null && !b.dead ? b : null;
}

// ── 걸음 ───────────────────────────────────────────────────────────────────

/**
 * 흙무덤 걸음. (x, y) 쪽으로 speed(월드 단위/초)로 가며 burrow 동작을 둔다. 틱마다 부른다.
 * 우두머리 스크립트에서는 mound(ctx, x, y, 300), 곁닭의 onTick 에서는 mound(ctx, x, y, 300, e).
 */
export function mound(ctx: BossCtx, x: number, y: number, speed: number): void;
export function mound(ctx: EnemyCtx, x: number, y: number, speed: number, e: Enemy): void;
export function mound(ctx: EnemyCtx, x: number, y: number, speed: number, e?: Enemy): void {
  const who = e ?? (ctx as BossCtx).boss;
  const base = who.def.speed > 0 ? who.def.speed : 1;
  ctx.moveToward(who, x, y, speed / base);
  if (who.anim !== 'burrow') ctx.setAnim(who, 'burrow');
}

// ── 자취 (계룡) ────────────────────────────────────────────────────────────

const TRAIL_SIZE = 400;
const TRAIL_GAP = 8;

interface Ring {
  xs: Float64Array;
  ys: Float64Array;
  /** 가장 최근에 적은 칸 */
  head: number;
  /** 적힌 칸 수 */
  n: number;
}

const trails = new WeakMap<Enemy, Ring>();

/**
 * 머리(b)가 8 을 움직일 때마다 자리를 400 칸 고리에 적는다. 틱마다 부른다(무늬의 hold · step each 안에서).
 * 몸 마디는 trailAt 으로 읽는다.
 */
export function trail(b: Enemy): void {
  let r = trails.get(b);
  if (r === undefined) {
    r = { xs: new Float64Array(TRAIL_SIZE), ys: new Float64Array(TRAIL_SIZE), head: 0, n: 1 };
    r.xs[0] = b.x;
    r.ys[0] = b.y;
    trails.set(b, r);
    return;
  }
  const lx = r.xs[r.head] ?? b.x;
  const ly = r.ys[r.head] ?? b.y;
  if (Math.hypot(b.x - lx, b.y - ly) < TRAIL_GAP) return;
  r.head = (r.head + 1) % TRAIL_SIZE;
  r.xs[r.head] = b.x;
  r.ys[r.head] = b.y;
  if (r.n < TRAIL_SIZE) r.n++;
}

/**
 * 머리에서 지나온 길을 따라 d 뒤의 점. 적힌 칸 사이는 곧게 잇는다.
 * 길이 d 보다 짧으면 가장 오래된 점, 아직 아무것도 적지 않았으면 머리 자리다.
 */
export function trailAt(b: Enemy, d: number): { x: number; y: number } {
  const r = trails.get(b);
  if (r === undefined) return { x: b.x, y: b.y };
  let px = b.x;
  let py = b.y;
  let left = d;
  for (let k = 0; k < r.n; k++) {
    const i = (r.head - k + TRAIL_SIZE) % TRAIL_SIZE;
    const qx = r.xs[i] ?? px;
    const qy = r.ys[i] ?? py;
    const seg = Math.hypot(qx - px, qy - py);
    if (seg >= left && seg > 0) {
      const t = left / seg;
      return { x: px + (qx - px) * t, y: py + (qy - py) * t };
    }
    left -= seg;
    px = qx;
    py = qy;
  }
  return { x: px, y: py };
}

// ── 볕살 (어미) ────────────────────────────────────────────────────────────

/** 볕을 가리는 것. 닭 · 밤손님은 radius, 소품은 r(사각이면 w · h)를 읽는다 */
export interface Blocker {
  x: number;
  y: number;
  radius?: number;
  r?: number;
  w?: number;
  h?: number;
}

/** (sx, sy) 에서 (cx, cy) 쪽으로 벽까지의 거리 */
function toWall(world: WorldView, sx: number, sy: number, cx: number, cy: number): number {
  const hw = world.arena.w / 2;
  const hh = world.arena.h / 2;
  let t = Infinity;
  if (cx > 1e-9) t = Math.min(t, (hw - sx) / cx);
  else if (cx < -1e-9) t = Math.min(t, (-hw - sx) / cx);
  if (cy > 1e-9) t = Math.min(t, (hh - sy) / cy);
  else if (cy < -1e-9) t = Math.min(t, (-hh - sy) / cy);
  return Math.max(0, t);
}

function reach(o: Blocker): number {
  if (o.radius !== undefined) return o.radius;
  if (o.r !== undefined && o.r > 0) return o.r;
  return Math.max(o.w ?? 0, o.h ?? 0) / 2;
}

/**
 * (sx, sy) 에서 angle 로 곧게 나가는 줄의 길이. r0 를 지나 처음 닿는 가림(중심이 줄에서 제 반지름 안이고 r0 보다 앞)에서 끊긴다.
 * 돌려주는 값은 그 가림까지의 거리에서 가림의 반지름을 뺀 것(0 아래로는 안 간다). 가림이 없으면 maxLen.
 * 싸움터 벽에서도 끊긴다(벽 밖으로 장판을 늘이지 않는다).
 */
export function ray(world: WorldView, sx: number, sy: number, angle: number, r0: number, maxLen: number, blockers: readonly Blocker[]): number {
  const cx = Math.cos(angle);
  const cy = Math.sin(angle);
  let best = Math.min(maxLen, toWall(world, sx, sy, cx, cy));
  for (const o of blockers) {
    const rad = reach(o);
    const ox = o.x - sx;
    const oy = o.y - sy;
    const t = ox * cx + oy * cy;
    if (t <= r0 || t - rad >= best) continue;
    const side = Math.abs(ox * cy - oy * cx);
    if (side > rad) continue;
    best = Math.max(0, t - rad);
  }
  return best;
}

// ── 홰 (첫닭) ──────────────────────────────────────────────────────────────

const PERCH_GAP = 80;

/** 소품 가장자리까지의 거리 (사각 소품은 축에 맞춘 상자로 본다) */
function gapTo(p: { x: number; y: number; r: number; w: number; h: number }, x: number, y: number): number {
  if (p.w > 0 && p.h > 0 && !(p.r > 0)) {
    const dx = Math.max(0, Math.abs(x - p.x) - p.w / 2);
    const dy = Math.max(0, Math.abs(y - p.y) - p.h / 2);
    return Math.hypot(dx, dy);
  }
  return Math.hypot(x - p.x, y - p.y) - p.r;
}

function open(world: WorldView, x: number, y: number): boolean {
  const { w, h } = world.arena;
  if (Math.abs(x) > w / 2 - PERCH_GAP || Math.abs(y) > h / 2 - PERCH_GAP) return false;
  for (const p of world.props) if (!p.dead && gapTo(p, x, y) < PERCH_GAP) return false;
  return true;
}

/**
 * 첫닭의 홰 다섯 자리. 싸움터 W × H 에서 셈한다:
 * P0 (0, −0.2H) · P1 (−0.33W, −0.24H) · P2 (+0.33W, −0.24H) · P3 (−0.2W, +0.16H) · P4 (+0.2W, +0.16H).
 * 소품과 80 안이면 둘레로 조금씩 넓혀 가며 가장 가까운 빈자리로 옮긴다.
 */
export function perches(world: WorldView): Array<{ x: number; y: number }> {
  const { w, h } = world.arena;
  const base: Array<[number, number]> = [
    [0, -0.2 * h],
    [-0.33 * w, -0.24 * h],
    [0.33 * w, -0.24 * h],
    [-0.2 * w, 0.16 * h],
    [0.2 * w, 0.16 * h],
  ];
  return base.map(([x, y]) => {
    if (open(world, x, y)) return { x, y };
    for (let ring = 20; ring <= 400; ring += 20) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const qx = x + Math.cos(a) * ring;
        const qy = y + Math.sin(a) * ring;
        if (open(world, qx, qy)) return { x: qx, y: qy };
      }
    }
    return { x, y };
  });
}
