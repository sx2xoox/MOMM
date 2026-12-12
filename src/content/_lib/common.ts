/**
 * 밤손님 쪽 콘텐츠(패 · 연장 · 재주 · 밤손님)가 함께 쓰는 작은 셈. 정의를 등록하지 않는 도우미다.
 * 보통은 이 파일을 직접 부르지 않고 종류별 도우미(cards/_lib · weapons/_lib · skills/_lib)에서 가져온다. 같은 것을 다시 내보낸다.
 *
 * 약속: 전부 PlayerCtx 의 메서드와 읽기만 쓴다. 엔티티를 고치지 않는다.
 * 도우미가 ctx.mem 에 적는 칸은 이름이 밑줄로 시작한다(_q, _dash …). 콘텐츠는 밑줄 없는 이름을 쓴다(mark 의 key 도 콘텐츠가 고른다).
 * clamp · hasStatus · crowing · massOf 는 엔티티만 읽으니 닭 쪽(EnemyCtx) 콘텐츠도 여기서 가져다 쓴다.
 */
import { clamp } from '@/core/math';
import type { Enemy, PlayerCtx, StatusId, Zone } from '@/sim/types';

export { clamp };

/** 둥근 범위에 범위(area) 스탯을 곱한다. hitCircle · enemiesIn 은 스스로 곱하지 않는다. zone 은 엔진이 곱하니 쓰지 않는다 */
export function ar(ctx: PlayerCtx, r: number): number {
  return r * ctx.stat('area');
}

/** 그 상태이상이 지금 걸려 있는가 */
export function hasStatus(e: Enemy, id: StatusId): boolean {
  const s = e.statuses[id];
  return s !== undefined && s.t > 0;
}

/** 울음을 모으는 중인가 (모으는 동안만 e.crow 가 0 보다 크다) */
export function crowing(e: Enemy): boolean {
  return e.crow > 0;
}

/** 닭의 무게 (정의의 값. 수식어가 바꾼 무게는 모른다) */
export function massOf(e: Enemy): number {
  return e.def.mass ?? 1;
}

/**
 * 닭 하나마다 따로 도는 재사용. 그 닭에게 seconds 안에 다시 부르면 false.
 * 기억은 ctx.mem[key] 에 닭 id 별로 둔다. mem 은 길목마다 비워지니 쌓이지 않는다.
 * 예: if (gate(ctx, 'stun', ev.target.id, 1.5)) ctx.applyStatus(ev.target, …)
 */
export function gate(ctx: PlayerCtx, key: string, id: number, seconds: number): boolean {
  const mem = ctx.mem as Record<string, Record<number, number> | undefined>;
  const m = (mem[key] ??= {});
  const at = m[id];
  if (at !== undefined && at > ctx.time) return false;
  m[id] = ctx.time + seconds;
  return true;
}

/**
 * id 로 적어 둔 닭을 다시 찾는다. 살아 있으면 그 닭, 쓰러졌거나 없으면 null.
 * 닭을 틱을 넘겨 기억할 때는 객체를 쥐지 말고 id 를 적어 두고 이것으로 찾는다.
 */
export function alive(ctx: PlayerCtx, id: number): Enemy | null {
  const e = ctx.world.getEnemy(id);
  return e !== null && !e.dead ? e : null;
}

interface Pending {
  t: number;
  fn: (ctx: PlayerCtx) => void;
}

/**
 * 조금 뒤에 할 일을 예약한다. 때가 되면 due(ctx) 가 부른다 — 예약을 쓰는 연장 · 재주는 update 의 첫 줄에서 due(ctx) 를 부른다.
 * fn 은 닭을 id 로만 기억한다(alive 로 다시 찾는다). 예약은 ctx.mem._q 에 있어서 길목이 바뀌면 함께 사라진다.
 */
export function later(ctx: PlayerCtx, seconds: number, fn: (ctx: PlayerCtx) => void): void {
  const mem = ctx.mem as { _q?: Pending[] };
  (mem._q ??= []).push({ t: ctx.time + seconds, fn });
}

/** 때가 된 예약을 넣은 차례대로 부른다. 부르는 도중에 넣은 예약은 다음 틱부터 본다. 부른 수를 돌려준다 */
export function due(ctx: PlayerCtx): number {
  const mem = ctx.mem as { _q?: Pending[] };
  const q = mem._q;
  if (q === undefined || q.length === 0) return 0;
  const now = ctx.time + 1e-9;
  const ready: Pending[] = [];
  const keep: Pending[] = [];
  for (const p of q) (p.t <= now ? ready : keep).push(p);
  if (ready.length === 0) return 0;
  mem._q = keep;
  for (const p of ready) p.fn(ctx);
  return ready.length;
}

/**
 * 회피 칸을 n(기본 1) 곧바로 채운다. 다만 이 출처에서 seconds 에 한 번까지다.
 * 회피에는 무적이 붙어서, 칸을 공짜로 채우는 효과는 끝없는 무적이 되지 않게 묶어 둔다(어둑시니 1.5초 · 삵 · 숨바꼭질, INDEX 2장 1-3).
 * 채웠으면 true. 기억은 ctx.mem._dash 라서 길목이 바뀌면 처음부터 센다.
 */
export function dashBack(ctx: PlayerCtx, seconds: number, n = 1): boolean {
  const mem = ctx.mem as { _dash?: number };
  if (mem._dash !== undefined && ctx.time < mem._dash) return false;
  const pl = ctx.player;
  if (pl.dashCharges >= pl.dashMax) return false;
  mem._dash = ctx.time + seconds;
  ctx.addDash(n);
  return true;
}

/** mark 가 적어 두는 장판 한 장: 자리 · 반지름 · 꺼지는 시각 · 장판 id */
export interface Spot {
  x: number;
  y: number;
  /** 엔진이 범위(area) 스탯을 곱한 반지름. 원 · 고리가 아니면 0 */
  r: number;
  /** 꺼지는 시각(ctx.time 기준). 전조와 지속(duration) 스탯을 다 셈한 값 */
  until: number;
  id: number;
}

/**
 * ctx.zone 이 돌려준 장판을 key 아래 적어 둔다("살아 있는 웅덩이", "구름은 10개까지", "웅덩이 위에 또 뿌리면").
 * 반지름 · 꺼지는 시각은 엔진이 스탯을 곱한 뒤의 값이라 다시 셈하지 않는다. 적은 칸을 돌려준다.
 *   const s = mark(ctx, 'pud', ctx.zone({ … }));  later(ctx, s.until - ctx.time, …)
 * 기억은 ctx.mem[key]. 길목이 바뀌면 비워진다. 32장을 넘으면 오래된 것부터 잊는다.
 */
export function mark(ctx: PlayerCtx, key: string, z: Zone): Spot {
  const list = marks(ctx, key);
  const r = z.shape.kind === 'circle' || z.shape.kind === 'ring' ? z.shape.r : 0;
  const s: Spot = { x: z.x, y: z.y, r, until: ctx.time + Math.max(0, z.delay - z.age) + z.duration, id: z.id };
  list.push(s);
  if (list.length > 32) list.shift();
  return s;
}

/** key 아래 적어 둔 장판 가운데 아직 켜진 것(적은 차례대로). 꺼진 것은 이때 지운다. 돌려준 배열은 기억 그 자체라 고치지 않는다 */
export function marks(ctx: PlayerCtx, key: string): Spot[] {
  const mem = ctx.mem as Record<string, Spot[] | undefined>;
  const now = ctx.time;
  const list = mem[key] ?? [];
  const live = list.every((s) => s.until > now) ? list : list.filter((s) => s.until > now);
  mem[key] = live;
  return live;
}

/**
 * (x, y) 가 들어 있는 켜진 장판 하나(가장 가까운 것). 없으면 null.
 * pad 를 주면 반지름 대신 "가운데에서 pad 안"으로 본다("새 구름 자리에서 40 안에 구름이 있으면").
 */
export function markAt(ctx: PlayerCtx, key: string, x: number, y: number, pad?: number): Spot | null {
  let best: Spot | null = null;
  let bd = Infinity;
  for (const s of marks(ctx, key)) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d > (pad ?? s.r) || d >= bd) continue;
    best = s;
    bd = d;
  }
  return best;
}
