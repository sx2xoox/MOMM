/**
 * 재주가 함께 쓰는 도우미 (docs/plan/skills.md §1).
 * 이름이 밑줄로 시작해서 자동 등록에서 빠진다. 쓰는 쪽에서 import 한다:
 *   import { densest, lead, soon, due } from './_lib';
 *
 * 약속: PlayerCtx 의 메서드와 읽기만 쓴다. 도우미가 ctx.mem 에 적는 칸은 밑줄로 시작한다(_q 같은 것).
 * 패 도우미 cards/_lib 의 again 과 이 파일의 again 은 다른 함수다(저쪽은 상태이상을 다시 건다).
 */
import type { Ally, Enemy, PlayerCtx } from '@/sim/types';
import { alive, ar, clamp, crowing, dashBack, due, gate, hasStatus, later, mark, markAt, marks, massOf } from '../_lib/common';
import { fullMoon, moonBright, moonPhase } from '../cards/_lib';

export { alive, ar, clamp, crowing, dashBack, due, fullMoon, gate, hasStatus, later, mark, markAt, marks, massOf, moonBright, moonPhase };
export type { Spot } from '../_lib/common';

/** t 초 뒤에 있을 자리. 기절 · 빙결이면 지금 자리. 던져서 떨어뜨리는 탄(lob)은 이것으로 겨눈다 */
export function lead(e: Enemy, t: number): { x: number; y: number } {
  if (hasStatus(e, 'stun') || hasStatus(e, 'freeze')) return { x: e.x, y: e.y };
  return { x: e.x + e.vx * t, y: e.y + e.vy * t };
}

// biggest · densest 가 둘레를 훑는 제 그릇. ctx.enemiesIn 은 ctx 마다 한 그릇을 돌려쓰므로,
// 부른 쪽이 들고 있는 enemiesIn 결과를 이 도우미가 덮어쓰지 않게 따로 둔다
const scanA: Enemy[] = [];
const scanB: Enemy[] = [];

/** 둘레 r 안의 닭(등장 중 · 도망 중 빼고). r 에 범위 스탯을 곱하지 않는다. out 을 비우고 다시 쓴다 */
function around(ctx: PlayerCtx, x: number, y: number, r: number, out: Enemy[]): Enemy[] {
  return ctx.world.enemiesInCircle(x, y, r, out);
}

/**
 * (x, y) 둘레 r 안에서 최대 체력이 가장 큰 닭. 같으면 가까운 쪽. 없으면 null.
 * 부른 쪽이 들고 있는 ctx.enemiesIn 결과를 건드리지 않는다.
 */
export function biggest(ctx: PlayerCtx, x: number, y: number, r: number, filter?: (e: Enemy) => boolean): Enemy | null {
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (const e of around(ctx, x, y, r, scanA)) {
    if (e.dead || (filter !== undefined && !filter(e))) continue;
    const d = Math.hypot(e.x - x, e.y - y);
    if (best === null || e.maxHp > best.maxHp || (e.maxHp === best.maxHp && d < bestD)) {
      best = e;
      bestD = d;
    }
  }
  return best;
}

/**
 * 밤손님 둘레 range 안에서 가까운 순으로 8마리를 보고, 제 둘레 ar(r) 안에 닭이 가장 많은 닭. 같으면 가까운 쪽.
 * skip 이 true 를 돌려주는 닭은 후보에서 뺀다(세는 데는 들어간다). 없으면 null.
 * 부른 쪽이 들고 있는 ctx.enemiesIn 결과를 건드리지 않는다.
 */
export function densest(ctx: PlayerCtx, range: number, r: number, skip?: (e: Enemy) => boolean): Enemy | null {
  const pl = ctx.player;
  const near = around(ctx, pl.x, pl.y, range, scanA)
    .filter((e) => !e.dead && (skip === undefined || !skip(e)))
    .map((e) => ({ e, d: Math.hypot(e.x - pl.x, e.y - pl.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 8);
  const rr = ar(ctx, r);
  let best: Enemy | null = null;
  let bestN = -1;
  for (const c of near) {
    let n = 0;
    for (const o of around(ctx, c.e.x, c.e.y, rr, scanB)) if (!o.dead) n++;
    if (n > bestN) {
      best = c.e;
      bestN = n;
    }
  }
  return best;
}

/** 무리 flockId 의 산 닭 가운데 (x, y) 둘레 r 안에 있는 것들. 24마리까지 새 배열. 0.1초에 한 번을 넘겨 부르지 않는다 */
export function flockMates(ctx: PlayerCtx, flockId: number, x: number, y: number, r: number): Enemy[] {
  const out: Enemy[] = [];
  if (flockId < 0) return out;
  const r2 = r * r;
  for (const e of ctx.world.enemies) {
    if (e.dead || e.spawnT > 0 || e.flockId !== flockId) continue;
    const dx = e.x - x;
    const dy = e.y - y;
    if (dx * dx + dy * dy > r2) continue;
    out.push(e);
    if (out.length >= 24) break;
  }
  return out;
}

/** 내가 부른 그 아군 가운데 살아 있는 것들(새 배열) */
export function mine(ctx: PlayerCtx, allyId: string): Ally[] {
  const out: Ally[] = [];
  const slot = ctx.player.slot;
  for (const a of ctx.world.allies) {
    if (!a.dead && a.ownerId === slot && a.defId === allyId) out.push(a);
  }
  return out;
}

/** 걷고 있는가: 회피 중이 아니고 빠르기가 이동 속도의 절반을 넘는다 */
export function moving(ctx: PlayerCtx): boolean {
  const pl = ctx.player;
  return pl.dashT <= 0 && Math.hypot(pl.vx, pl.vy) > 0.5 * ctx.stat('moveSpeed');
}

/**
 * 겨눌 닭이 없어 헛나간 cast 를 seconds 뒤에 다시 부르게 한다. cast 안에서 부른다.
 * cooldown(그 재주의 기본 재사용)을 주면 설계서의 식 그대로: 재사용을 cooldown / (1 + skillHaste) − seconds 만큼 돌려준다.
 * 생략하면 엔진의 refundSelf 로 남은 만큼을 바로 돌려준 뒤 seconds 만 남긴다.
 */
export function soon(ctx: PlayerCtx, seconds: number, cooldown?: number): void {
  if (cooldown !== undefined) {
    ctx.refundSelf(Math.max(0, cooldown / (1 + ctx.stat('skillHaste')) - seconds));
    return;
  }
  const pl = ctx.player;
  const left = ctx.source.kind === 'char' ? pl.activeCd : (pl.skills.find((s) => s.defId === ctx.source.id)?.cd ?? 0);
  ctx.refundSelf(Math.max(0, left - seconds));
}

/** "한 번 더": 이 재주의 재사용을 끝내 다음 틱에 다시 나가게 한다. cast 안에서 부른다 */
export function again(ctx: PlayerCtx): void {
  ctx.refundSelf(999);
}
