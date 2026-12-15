import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { Enemy, PlayerCtx } from '@/sim/types';
import { capped } from '../weapons/_lib';

const COIN = 'p.coin';
const TOSS = 'p.cointoss';
const SPEED = 760;
/** 튈 닭을 찾는 거리 · 튀는 토막의 사거리 */
const SEEK = 180;
const LEG = 220;

/** 엽전 꾸러미의 단계별 기본 피해(스탯 적용 전). 튀는 토막은 이 값에서 다시 셈해 스탯이 토막마다 한 번만 붙는다 */
export const coinBase = (level: number): number => (level >= 3 ? 8 : 7);
/** 튈 때마다 곱하는 배율. 4단계부터는 튈수록 세진다 */
const falloff = (level: number): number => (level >= 4 ? 1.15 : 0.8);

/** 그 닭 머리 위로 엽전을 튕겨 올린다. 0.3초 뒤 떨어진 자리를 친다(p.cointoss) */
export function toss(ctx: PlayerCtx, e: Enemy, damage: number): void {
  ctx.shoot({ proj: TOSS, x: e.x, y: e.y, tx: e.x, ty: e.y, angle: 0, speed: 1, damage: 0, args: [damage] });
}

/** 맞은 닭 둘레 180 에서 다음 닭: 방금 맞은 닭과 그 앞의 두 닭은 빼고 가장 가까운 것. 2단계부터는 대장닭이 먼저다 */
function pick(ctx: PlayerCtx, from: Enemy, skipA: number, skipB: number, leaderFirst: boolean): Enemy | null {
  let best: Enemy | null = null;
  let bd = Infinity;
  let lead: Enemy | null = null;
  let ld = Infinity;
  for (const e of ctx.enemiesIn(from.x, from.y, SEEK)) {
    if (e === from || e.dead || e.id === skipA || e.id === skipB) continue;
    const d = (e.x - from.x) * (e.x - from.x) + (e.y - from.y) * (e.y - from.y);
    if (d < bd) {
      bd = d;
      best = e;
    }
    if (leaderFirst && e.leader && d < ld) {
      ld = d;
      lead = e;
    }
  }
  return lead ?? best;
}

/** 맞은 닭의 가장자리 바깥에서 한 닢을 a 쪽으로 보낸다 */
function leg(ctx: PlayerCtx, from: Enemy, a: number, damage: number, range: number, args: number[]): void {
  const off = from.radius + 8;
  ctx.shoot({
    proj: COIN,
    x: from.x + Math.cos(a) * off,
    y: from.y + Math.sin(a) * off,
    angle: a,
    speed: SPEED,
    damage,
    range,
    knockback: 50,
    args,
  });
}

/**
 * 엽전 꾸러미의 엽전. 닭에 맞으면 둘레의 다음 닭으로 튄다.
 * args = [남은 튐, 바로 앞 닭 id, 그 앞 닭 id, 튄 횟수]. 단계 · 각성은 쏜 연장의 손잡이(ctx)에서 읽는다.
 * 튈 닭이 없고 맞은 닭이 살아 있으면 그 자리로 되튄다(p.cointoss). 튀면 이 닢은 거기서 끝난다(다음 토막이 이어 간다).
 * 각성: 쓰러뜨리면 세 닢이 흩어지고(1초에 여섯 번까지), 대장닭과 우두머리는 두 번 맞을 때마다 되튐 하나를 덤으로 받는다.
 */
export default defineProjectile({
  id: COIN,
  look: { shape: 'coin', color: P.celadon, core: P.white, trail: 'spark', spin: 14 },
  radius: 6,
  motion: { kind: 'linear' },
  onHit(p, target, ctx) {
    const lv = ctx.level;
    const base = coinBase(lv);
    const i = p.args[3] ?? 0;
    const after = base * falloff(lv) ** (i + 1);
    if (ctx.awakened) {
      if (target.dead) {
        if (capped(ctx, 'scatter', 6)) {
          for (let k = 0; k < 3; k++) leg(ctx, target, ctx.rng.angle(), base, 200, [2, target.id, -1, 0]);
          ctx.fx('spark', target.x, target.y, { n: 6, c: P.celadon });
        }
      } else if (target.leader || target.boss !== null) {
        const m = ctx.mem as { lb?: Record<number, number> };
        const lb = (m.lb ??= {});
        lb[target.id] = (lb[target.id] ?? 0) + 1;
        if (lb[target.id]! % 2 === 0) toss(ctx, target, after);
      }
    }
    const left = p.args[0] ?? 0;
    if (left <= 0) return;
    const next = pick(ctx, target, p.args[1] ?? -1, p.args[2] ?? -1, lv >= 2);
    if (next !== null) {
      const a = Math.atan2(next.y - target.y, next.x - target.x);
      leg(ctx, target, a, after * (lv >= 2 && next.leader ? 1.3 : 1), LEG, [left - 1, target.id, p.args[1] ?? -1, i + 1]);
      // 이 닢은 다음 토막이 이어 간다
      p.pierce = 0;
      return;
    }
    if (!target.dead) toss(ctx, target, after);
  },
});
