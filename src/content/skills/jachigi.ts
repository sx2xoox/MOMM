import { P } from '@/render/palette';
import { defineSkill } from '@/sim/registry';
import type { Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { alive, ar, due, later, massOf, soon } from './_lib';

/** 띄울 닭을 찾는 거리 */
const REACH = 130;
/** 치기 · 공중에서 한 번 더(3단계) · 메뚜기의 튀기. 무게 1 인 닭이 각각 200 · 100 · 150 쯤 간다 */
const STRIKE = 1600;
const RESTRIKE = 800;
const HOP = 1200;
/** 넉백은 초당 e⁻⁸ 로 준다: 가는 거리 ≈ 힘 ÷ 8 ÷ 무게 */
const KNOCK_DECAY = 8;
const LIFT_T = 0.3;
const RESTRIKE_T = 0.25;
const FALL_T = 0.55;
const HOP_FALL_T = 0.5;
const HOPS = 2;
/** 메뚜기가 다음 닭을 찾는 거리 */
const HOP_SEEK = 260;
const LIFT: StatusApply = { id: 'stun', power: 1, duration: 0.6 };
const WALL_STUN: StatusApply[] = [{ id: 'stun', power: 1, duration: 1.5 }];

/** 날아간 닭이 지나갈 길의 길이: 어림한 거리에 20, 300 까지 */
const path = (est: number): number => Math.min(300, est + 20);

/** 130 안의 가까운 닭 n 마리(우두머리 빼고). 거리는 중심끼리 잰다 */
function closest(ctx: PlayerCtx, n: number): Enemy[] {
  const pl = ctx.player;
  return ctx
    .enemiesIn(pl.x, pl.y, REACH)
    .filter((e) => !e.dead && e.boss === null && Math.hypot(e.x - pl.x, e.y - pl.y) <= REACH)
    .map((e) => ({ e, d: Math.hypot(e.x - pl.x, e.y - pl.y) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map((o) => o.e);
}

/**
 * 떨어졌다. 간 거리 ÷ 20 이 자 수(3단계는 곱절). 피해 6 + 자 수(20, 3단계 30 까지).
 * 2단계는 둘레를 치고, 4단계는 벽에 박혔으면 기절, 비기는 가까운 다른 닭 쪽으로 두 번 더 튀어 간다.
 * (sx, sy) = 이번에 날기 시작한 자리, (dx, dy) = 날아간 방향, est = 어림한 거리, hop = 이미 튄 수.
 */
function land(ctx: PlayerCtx, id: number, sx: number, sy: number, dx: number, dy: number, est: number, hop: number): void {
  const t = alive(ctx, id);
  if (t === null) return;
  const lv = ctx.level;
  const dist = Math.hypot(t.x - sx, t.y - sy);
  const ja = Math.round(dist / 20) * (lv >= 3 ? 2 : 1);
  const x = t.x;
  const y = t.y;
  ctx.hit(t, { damage: 6 + Math.min(lv >= 3 ? 30 : 20, ja), element: 'wind' });
  ctx.say({ ko: `${ja}자.` });
  ctx.fx('dust', x, y, { s: 0.7 });
  if (lv >= 2) {
    const r = ar(ctx, 60);
    // 비기로 튀어 간 뒤의 떨어짐은 둘레를 덜 친다(한 번 쳐서 세 번 떨어진다)
    ctx.hitCircle(x, y, r, { damage: hop > 0 ? 4 : 10, element: 'wind', knockback: 140 });
    ctx.fx('ring', x, y, { s: r, c: P.jade });
  }
  if (t.dead) return;
  if (lv >= 4 && dist < est * 0.6) {
    const reach = t.radius + 8;
    if (ctx.world.blocked(t.x + dx * reach, t.y + dy * reach, 4)) {
      ctx.hit(t, { damage: 15, element: 'wind', status: WALL_STUN });
      ctx.fx('shake', t.x, t.y, { s: 0.2 });
      ctx.fx('sfx', t.x, t.y, { str: 'wall_hit' });
    }
  }
  if (!ctx.awakened || hop >= HOPS || t.dead) return;
  // 메뚜기: 가까운 다른 닭 쪽으로(없으면 가던 쪽으로) 한 번 더 튀어 간다
  const o = ctx.nearestEnemy(t.x, t.y, HOP_SEEK, (e) => e.id !== t.id);
  let hx = dx;
  let hy = dy;
  if (o !== null) {
    const l = Math.hypot(o.x - t.x, o.y - t.y);
    if (l > 1e-3) {
      hx = (o.x - t.x) / l;
      hy = (o.y - t.y) / l;
    }
  }
  const hopEst = HOP / KNOCK_DECAY / massOf(t);
  const hx0 = t.x;
  const hy0 = t.y;
  ctx.knock(t, hx, hy, HOP);
  ctx.hitLine(hx0, hy0, Math.atan2(hy, hx), path(hopEst), 36, { damage: 3, element: 'wind', knockback: 80 });
  ctx.fx('slash', hx0, hy0, { a: Math.atan2(hy, hx), s: 30, c: P.jade });
  later(ctx, HOP_FALL_T, (c) => land(c, id, hx0, hy0, hx, hy, hopEst, hop + 1));
}

/** 친다: 겨눈 쪽으로 쳐 보낸다. 가는 길의 닭도 맞는다(T 도). 3단계는 0.25초 뒤 공중에서 한 번 더 */
function strike(ctx: PlayerCtx, id: number): void {
  const t = alive(ctx, id);
  if (t === null) return;
  const a = ctx.player.aim;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  const sx = t.x;
  const sy = t.y;
  const mass = massOf(t);
  const twice = ctx.level >= 3;
  ctx.knock(t, dx, dy, STRIKE);
  ctx.hitLine(sx, sy, a, path(STRIKE / KNOCK_DECAY / mass), 36, { damage: 10, element: 'wind', knockback: 80 });
  ctx.fx('slash', sx, sy, { a, s: 34, c: P.jade });
  ctx.fx('sfx', sx, sy, { str: 'buk_tak' });
  if (twice) {
    later(ctx, RESTRIKE_T, (c) => {
      const u = alive(c, id);
      if (u === null) return;
      c.knock(u, dx, dy, RESTRIKE);
      c.fx('slash', u.x, u.y, { a, s: 26, c: P.jade });
      c.fx('sfx', u.x, u.y, { str: 'buk_tak' });
    });
  }
  const est = ((twice ? STRIKE + RESTRIKE : STRIKE) / KNOCK_DECAY) / mass;
  later(ctx, FALL_T, (c) => land(c, id, sx, sy, dx, dy, est, 0));
}

/** 띄운다: 0.6초 기절시키고 0.3초 뒤 친다 */
function lift(ctx: PlayerCtx, t: Enemy): void {
  const id = t.id;
  ctx.applyStatus(t, LIFT);
  ctx.fx('dust', t.x, t.y, { s: 0.5 });
  later(ctx, LIFT_T, (c) => strike(c, id));
}

/**
 * 자치기. 곁(130 안)의 닭을 띄워 겨눈 쪽으로 쳐 보낸다. 날아가는 길의 닭이 맞고, 떨어진 닭은 간 거리(자)만큼 아프다.
 * 붙은 닭 하나를 떼어 내고 그 닭으로 뒤의 줄을 치는 재주다. 어디로 보낼지는 겨누는 손이 정한다.
 */
export default defineSkill({
  id: 'jachigi',
  name: { ko: '자치기' },
  desc: { ko: '곁의 닭을 띄워 겨눈 쪽으로 쳐 보낸다.' },
  detail: [
    { ko: '날아가는 길의 닭에 피해 10' },
    { ko: '날아간 닭은 피해 6에 한 자마다 +1' },
    { ko: '가벼운 닭일수록 멀리 간다 · 재사용 6초' },
  ],
  element: 'wind',
  suit: 'wind',
  icon: { motif: 'jachigi', tint: P.jade },
  cooldown: 6,
  unlock: 'ach.baramjabi',
  levels: [
    { desc: { ko: '날아간 닭이 떨어진 자리에서 둘레를 친다.' } },
    { desc: { ko: '공중에서 한 번 더 친다. 자 수가 곱절.' } },
    { desc: { ko: '벽에 박힌 닭은 기절한다.' } },
    { desc: { ko: '둘을 한꺼번에 띄워 친다.' } },
  ],
  awaken: {
    requires: 'saeudeung',
    name: { ko: '메뚜기' },
    desc: { ko: '떨어진 닭이 두 번 더 튀어 간다.' },
  },
  cast(ctx) {
    const picks = closest(ctx, ctx.level >= 5 ? 2 : 1);
    if (picks.length === 0) {
      // 곁에 우두머리뿐이면 그냥 친다
      const pl = ctx.player;
      const boss = ctx.nearestEnemy(pl.x, pl.y, REACH, (e) => e.boss !== null);
      if (boss !== null) {
        ctx.hit(boss, { damage: 14, element: 'wind' });
        ctx.fx('slash', boss.x, boss.y, { a: pl.aim, s: 40, c: P.jade });
        ctx.fx('sfx', boss.x, boss.y, { str: 'buk_tak' });
        return;
      }
      soon(ctx, 0.4);
      return;
    }
    for (const t of picks) lift(ctx, t);
  },
  update(ctx) {
    due(ctx);
  },
});
