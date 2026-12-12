/**
 * 연장 · 밤손님이 함께 쓰는 도우미 (docs/plan/arsenal.md §1). 패 도우미(cards/_lib)의 것도 다시 내보낸다.
 * 이름이 밑줄로 시작해서 자동 등록에서 빠진다. 쓰는 쪽에서 import 한다:
 *   import { aimAt, bonus, heldFor, lv } from './_lib';
 *
 * 약속: PlayerCtx 의 메서드와 읽기만 쓴다. 도우미가 ctx.mem 에 적는 칸은 밑줄로 시작한다(_held · _still · _q …).
 */
import type { Element, Enemy, PlayerCtx, Projectile } from '@/sim/types';
import { alive, ar, clamp, crowing, dashBack, due, gate, hasStatus, later, mark, markAt, marks, massOf } from '../_lib/common';
import { flock, holds, lv, roll } from '../cards/_lib';

export { alive, ar, clamp, crowing, dashBack, due, flock, gate, hasStatus, holds, later, lv, mark, markAt, marks, massOf, roll };
export type { Spot } from '../_lib/common';

/**
 * 덤 피해. 스탯을 다시 곱하지 않고(raw) 패를 부르지 않는다(noProc). 이미 쓰러진 닭에는 아무 일도 하지 않는다.
 * 연장이 계산을 마친 피해에 조금 더 얹을 때 쓴다(거리 덤, 뒤통수 덤).
 */
export function bonus(ctx: PlayerCtx, e: Enemy, x: number, element: Element): void {
  if (e.dead) return;
  ctx.hit(e, { damage: x, element, raw: true, noProc: true });
}

/**
 * 겨눈 자리. 조준점까지의 거리를 min 과 max × 사거리 스탯 사이로 자른다.
 * 던지는 연장(lob)의 떨어질 자리, 깔아 두는 연장의 자리에 쓴다.
 */
export function aimAt(ctx: PlayerCtx, min: number, max: number): { x: number; y: number; d: number } {
  const pl = ctx.player;
  const d = clamp(pl.aimDist, min, max * ctx.stat('range'));
  return { x: pl.x + Math.cos(pl.aim) * d, y: pl.y + Math.sin(pl.aim) * d, d };
}

interface Clock {
  _held?: number;
  _heldTick?: number;
  _still?: number;
  _stillTick?: number;
}

/**
 * 쉬지 않고 쏜 시간(초). 손을 떼면 0 으로 돌아간다.
 * 연장 update 에서 틱마다 부른다(그래야 센다). 같은 틱에 fire 에서 또 불러도 한 번만 센다.
 */
export function heldFor(ctx: PlayerCtx): number {
  const m = ctx.mem as Clock;
  const tick = ctx.world.tick;
  if (m._heldTick === tick) return m._held ?? 0;
  m._heldTick = tick;
  m._held = ctx.player.input.fire ? (m._held ?? 0) + ctx.dt : 0;
  return m._held;
}

/**
 * 제자리에 서 있던 시간(초). 빠르기가 20 을 넘으면 0 으로 돌아간다.
 * 연장 update 에서 틱마다 부른다. 같은 틱에 두 번 불러도 한 번만 센다.
 */
export function stillFor(ctx: PlayerCtx): number {
  const m = ctx.mem as Clock;
  const tick = ctx.world.tick;
  if (m._stillTick === tick) return m._still ?? 0;
  m._stillTick = tick;
  const pl = ctx.player;
  m._still = Math.hypot(pl.vx, pl.vy) < 20 ? (m._still ?? 0) + ctx.dt : 0;
  return m._still;
}

/** 내가 쏜 그 탄 가운데 아직 날고 있는 것들(새 배열). 0.1초에 한 번을 넘겨 부르지 않는다 */
export function mine(ctx: PlayerCtx, projId: string): Projectile[] {
  const out: Projectile[] = [];
  const slot = ctx.player.slot;
  for (const p of ctx.world.projectiles) {
    if (!p.dead && p.team === 0 && p.ownerId === slot && p.defId === projId) out.push(p);
  }
  return out;
}

/**
 * 1초에 n 번까지만 true. 쓰러뜨림에서 피는 각성이 떼 속에서 끝없이 불어나지 않게 묶는다.
 * 기억은 ctx.mem[key] 에 최근 n 번의 시각. key 는 연장마다 짧은 이름이면 된다('lit', 'cur').
 */
export function capped(ctx: PlayerCtx, key: string, n: number): boolean {
  const mem = ctx.mem as Record<string, number[] | undefined>;
  const times = (mem[key] ??= []);
  const from = ctx.time - 1;
  while (times.length > 0 && (times[0] ?? 0) <= from) times.shift();
  if (times.length >= n) return false;
  times.push(ctx.time);
  return true;
}

/**
 * 다발(multishot) 스탯이 주는 덤 발 수(반올림, 0 이상). volley 를 쓰지 않는 연장이 읽는다(arsenal.md §0):
 * 던지는 연장은 덤 발을 겨눈 자리 둘레 60 에 흩어 던진다.
 *   for (let i = 0; i < extraShots(ctx); i++) { const a = ctx.rng.angle(); const d = ctx.rng.range(0, 60); … }
 */
export function extraShots(ctx: PlayerCtx): number {
  return Math.max(0, Math.round(ctx.stat('multishot')));
}

/** 탄이 없는 연장(방울 · 북 · 거문고 · 꽹과리 · 여우구슬)이 다발을 피해로 바꿔 받는 배율: 1 + 0.15 × 덤 발 수 */
export function shotMul(ctx: PlayerCtx): number {
  return 1 + 0.15 * extraShots(ctx);
}
