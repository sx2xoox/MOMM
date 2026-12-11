import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { alive } from './_lib';

/** 이만큼 세게 밀려난 닭만 날아가는 것으로 친다(넉백 속도, 무게로 나눈 뒤) */
const FLY = 150;
const SHARE = 0.4;
const WATCH = 0.4;
const MAX = 24;
/** 부딪친 닭으로 치는 틈(몸 가장자리끼리) */
const GAP = 14;
const STUN: StatusApply[] = [{ id: 'stun', power: 1, duration: 0.3 }];

interface Fly {
  /** 부딪칠 때 줄 피해(raw) */
  d: number;
  until: number;
  /** 날아가는 방향(단위 벡터). 넉백이 잦아들어도 마지막 방향을 쥔다 */
  dx: number;
  dy: number;
}

function flying(ctx: PlayerCtx): Map<number, Fly> {
  const m = ctx.mem as { fly?: Map<number, Fly> };
  return (m.fly ??= new Map());
}

/** 진행 방향 앞이 벽 · 단단한 소품인가. 나는 닭은 소품을 넘으니 싸움터 벽만 본다 */
function wallAhead(ctx: PlayerCtx, t: Enemy, f: Fly): boolean {
  const reach = t.radius + 4;
  const x = t.x + f.dx * reach;
  const y = t.y + f.dy * reach;
  if (!t.flying) return ctx.world.blocked(x, y, 1);
  const a = ctx.world.arena;
  return Math.abs(x) > a.w / 2 || Math.abs(y) > a.h / 2;
}

/** 날아가는 쪽에 닿은 다른 닭 하나(가장 가까운 것) */
function bumpedInto(ctx: PlayerCtx, t: Enemy, f: Fly): Enemy | null {
  let best: Enemy | null = null;
  let bd = Infinity;
  for (const o of ctx.enemiesIn(t.x, t.y, t.radius + GAP)) {
    if (o === t || o.dead) continue;
    const ox = o.x - t.x;
    const oy = o.y - t.y;
    const d = Math.hypot(ox, oy);
    // 등 뒤에 있던 닭은 떠나는 자리일 뿐이다
    if (d > 1e-3 && (ox * f.dx + oy * f.dy) / d < 0.25) continue;
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

/**
 * 새우 등 (cards.md §11). 세게 밀려난 닭(넉백 150 이상)을 0.4초 동안 따라간다.
 * 그 사이 벽 · 소품에 부딪치면 그 닭이, 다른 닭에 부딪치면 둘 다 밀어낸 타격 피해의 40%(장마다 +40%)를 raw 바람 피해로 받는다.
 * 벽에 부딪친 닭은 0.3초 기절한다. 닭이 빽빽할수록, 벽을 등지게 몰수록 세다.
 */
export default defineCard({
  id: 'saeudeung',
  name: { ko: '새우 등' },
  desc: { ko: '밀려난 닭이 부딪치면 둘 다 다친다.' },
  detail: [{ ko: '벽이나 다른 닭에 부딪칠 때' }, { ko: '밀어낸 타격 피해의 40%를 준다' }, { ko: '장마다 +40%' }],
  suit: 'wind',
  rank: 'tti',
  icon: { motif: 'wave', variant: 1, tint: P.jade },
  unlock: 'ach.baramjabi',
  hooks: {
    onHit(ctx, ev) {
      const t = ev.target;
      if (ev.killed || t.dead || t.boss !== null || ev.damage <= 0) return;
      const k = Math.hypot(t.kx, t.ky);
      if (k < FLY) return;
      const fly = flying(ctx);
      if (!fly.has(t.id) && fly.size >= MAX) return;
      fly.set(t.id, { d: ev.damage * SHARE * ctx.level, until: ctx.time + WATCH, dx: t.kx / k, dy: t.ky / k });
    },
    onTick(ctx) {
      const fly = (ctx.mem as { fly?: Map<number, Fly> }).fly;
      if (fly === undefined || fly.size === 0) return;
      for (const [id, f] of fly) {
        const t = alive(ctx, id);
        if (t === null || ctx.time > f.until) {
          fly.delete(id);
          continue;
        }
        const k = Math.hypot(t.kx, t.ky);
        if (k > 1) {
          f.dx = t.kx / k;
          f.dy = t.ky / k;
        }
        if (wallAhead(ctx, t, f)) {
          fly.delete(id);
          const x = t.x + f.dx * t.radius;
          const y = t.y + f.dy * t.radius;
          ctx.hit(t, { damage: f.d, element: 'wind', raw: true, status: STUN });
          ctx.fx('dust', x, y);
          ctx.fx('feathers', x, y, { n: 4 });
          continue;
        }
        const o = bumpedInto(ctx, t, f);
        if (o === null) continue;
        fly.delete(id);
        const x = (t.x + o.x) / 2;
        const y = (t.y + o.y) / 2;
        ctx.hit(t, { damage: f.d, element: 'wind', raw: true });
        ctx.hit(o, { damage: f.d, element: 'wind', raw: true });
        ctx.fx('dust', x, y);
        ctx.fx('feathers', x, y, { n: 4 });
      }
    },
  },
});
