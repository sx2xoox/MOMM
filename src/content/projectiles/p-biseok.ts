import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { Enemy, LText, PlayerCtx } from '@/sim/types';
import { clamp, flockMates } from '../skills/_lib';

/** 비석치기가 ctx.mem 에 적는 것 */
export interface StoneMem {
  /** 3단계의 단: 0 발등 · 1 무릎 · 2 배 · 3 어깨 · 4 머리 */
  stage?: number;
  /** 하나라도 넘긴 돌(탄 id). 돌이 사라질 때 단을 올릴지 내릴지 가린다 */
  ok?: Record<number, 1>;
}

/** 단의 이름. 단이 바뀔 때 말한다 */
const STAGES: readonly LText[] = [{ ko: '발등.' }, { ko: '무릎.' }, { ko: '배.' }, { ko: '어깨.' }, { ko: '머리.' }];
export const TOP_STAGE = STAGES.length - 1;

/** 넘어간 닭이 친 다음 닭을 찾는 거리(넘어간 닭의 몸 + 이만큼) */
const NEXT_REACH = 70;
/** 2단계: 한 돌로 이어 넘기는 수(첫 닭 다음부터 센다) */
const LINKS = 4;
/** 비기: 넘어간 대장닭의 무리를 찾는 거리 */
const FLOCK_REACH = 260;

/** 지금 단(3단계 아래면 늘 0) */
export function stageOf(ctx: PlayerCtx): number {
  return ctx.level >= 3 ? ((ctx.mem as StoneMem).stage ?? 0) : 0;
}

/** 넘어가는 문턱(최대 체력 비율): 0.2 + 단마다 0.04. 정예는 절반 */
export function threshold(ctx: PlayerCtx, e: Enemy): number {
  const th = 0.2 + 0.04 * stageOf(ctx);
  return e.def.tier === 'elite' || e.elite ? th / 2 : th;
}

/** 넘어갈 닭인가: 우두머리가 아니고 체력이 문턱 아래 */
export function topples(ctx: PlayerCtx, e: Enemy): boolean {
  return e.boss === null && !e.dead && e.hp <= threshold(ctx, e) * e.maxHp;
}

/**
 * 남은 체력을 통째로 거둔다. raw 여도 닭의 내성은 곱해지니 몸이 단단한 닭(후라이드 0.7)도 끝나게 넉넉히 준다.
 * 들어가는 양은 남은 체력까지다(저승 명부와 같다)
 */
function finish(ctx: PlayerCtx, e: Enemy): void {
  ctx.hit(e, { damage: e.maxHp * 4, element: 'shadow', raw: true });
}

/** e 둘레(몸 + 70)에서 (dx, dy) 쪽 반평면에 선, 넘길 차례에 들지 않은 가장 가까운 닭 */
function nextInLine(ctx: PlayerCtx, x: number, y: number, reach: number, dx: number, dy: number, taken: Set<number>): Enemy | null {
  let best: Enemy | null = null;
  let bd = Infinity;
  for (const o of ctx.enemiesIn(x, y, reach)) {
    if (o.dead || taken.has(o.id)) continue;
    const ox = o.x - x;
    const oy = o.y - y;
    if (ox * dx + oy * dy <= 0) continue;
    const d = ox * ox + oy * oy;
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

interface Fall {
  e: Enemy;
  dx: number;
  dy: number;
}

/**
 * 넘긴다. 아직 서 있으면 남은 체력을 통째로 거두고, 돌이 가던 쪽(dx, dy)의 다음 닭 하나를 친다.
 * 2단계부터 그 닭이 쓰러졌거나 넘어갈 닭이면 그 닭도 넘긴다(넷까지 이어진다).
 * 비기: 넘어간 닭이 대장닭이었으면 무리 둘레 260 을 친다. 그 피해로 넘어갈 닭이 된 닭도 넘긴다(이어지는 수에 든다).
 * 넘길 차례에 든 닭은 다시 치지도 다시 세지도 않는다. 넘긴 닭의 수를 돌려준다.
 */
export function knockOver(ctx: PlayerCtx, first: Enemy, dx: number, dy: number): number {
  const lv = ctx.level;
  const taken = new Set<number>([first.id]);
  const queue: Fall[] = [{ e: first, dx, dy }];
  let links = 0;
  let count = 0;
  const follow = (e: Enemy, fx: number, fy: number): void => {
    if (lv < 2 || links >= LINKS || taken.has(e.id)) return;
    if (!e.dead && !topples(ctx, e)) return;
    links++;
    taken.add(e.id);
    queue.push({ e, dx: fx, dy: fy });
  };
  while (queue.length > 0) {
    const { e, dx: ax, dy: ay } = queue.shift()!;
    count++;
    // 쓰러뜨리기 전에 적어 둔다(쓰러진 뒤에도 남지만, 그 자리에서 읽는 것이 분명하다)
    const leader = e.leader;
    const flockId = e.flockId;
    const big = e.maxHp;
    const x = e.x;
    const y = e.y;
    const reach = e.radius + NEXT_REACH;
    if (!e.dead) finish(ctx, e);
    ctx.fx('dust', x, y, { s: 0.8 });
    ctx.fx('slash', x, y, { a: Math.atan2(ay, ax), s: 26, c: P.shade });
    const n = nextInLine(ctx, x, y, reach, ax, ay, taken);
    if (n !== null) {
      ctx.hit(n, { damage: 10 + Math.min(30, 0.1 * big), element: 'shadow', knockback: 120, dirX: ax, dirY: ay });
      follow(n, ax, ay);
    }
    if (!ctx.awakened || !leader) continue;
    // 떡장수: 대장닭이 넘어가면 무리가 줄줄이 넘어간다 (3차 저울: 12 + min(48, 10%) → 30 + min(60, 30%))
    for (const m of flockMates(ctx, flockId, x, y, FLOCK_REACH)) {
      if (taken.has(m.id)) continue;
      ctx.hit(m, { damage: 30 + Math.min(60, 0.3 * big), element: 'shadow' });
      const mx = m.x - x;
      const my = m.y - y;
      const ml = Math.hypot(mx, my) || 1;
      follow(m, mx / ml, my / ml);
    }
    ctx.fx('ring', x, y, { s: FLOCK_REACH, c: P.shade });
  }
  if (count > 0) ctx.fx('sfx', first.x, first.y, { str: 'bak' });
  return count;
}

/**
 * 비석치기의 돌. 곧게 날아가 닭에 맞는다. 맞은 닭이 쓰러졌거나 넘어갈 닭이면 넘긴다(knockOver).
 * 사라질 때 3단계부터 단을 가린다: 하나라도 넘긴 돌이면 한 단 오르고, 못 넘긴 돌이면 한 단 내린다.
 */
export default defineProjectile({
  id: 'p.biseok',
  look: { shape: 'stone', color: P.shade, core: P.moon, trail: 'ink', spin: 8 },
  radius: 9,
  motion: { kind: 'linear' },
  onHit(p, target, ctx) {
    if (!target.dead && !topples(ctx, target)) return;
    const sp = Math.hypot(p.vx, p.vy);
    const dx = sp > 1e-6 ? p.vx / sp : Math.cos(p.angle);
    const dy = sp > 1e-6 ? p.vy / sp : Math.sin(p.angle);
    if (knockOver(ctx, target, dx, dy) > 0) ((ctx.mem as StoneMem).ok ??= {})[p.id] = 1;
  },
  onExpire(p, ctx) {
    const m = ctx.mem as StoneMem;
    const ok = m.ok?.[p.id] === 1;
    if (m.ok !== undefined) delete m.ok[p.id];
    if (ctx.level < 3) return;
    const was = m.stage ?? 0;
    const now = clamp(was + (ok ? 1 : -1), 0, TOP_STAGE);
    if (now === was) return;
    m.stage = now;
    ctx.say(STAGES[now]!);
  },
});
