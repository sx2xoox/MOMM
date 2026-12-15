import { defineWeapon } from '@/sim/registry';
import type { Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { flung } from '../projectiles/p-gust';
import type { Flung } from '../projectiles/p-gust';
import { alive, due, gate, later, mine } from './_lib';

const GUST = 'p.gust';
const SLOW: StatusApply[] = [{ id: 'slow', power: 0.4, duration: 1.5 }];
const STUN: StatusApply[] = [{ id: 'stun', power: 1, duration: 0.8 }];
/** 이만큼 빨리 밀려나는 닭만 "날아가는 중"으로 본다 */
const FLYING = 120;
/** 각성: 밀려나는 닭 하나가 쓸고 가는 수 · 다리 수 */
const SWEEP_MAX = 6;
const SWEEP_DEPTH = 2;
const near: Enemy[] = [];

function gust(ctx: PlayerCtx, angle: number, back: boolean): void {
  const lv = ctx.level;
  const dmg = lv >= 5 ? 17 : lv >= 2 ? 14 : 12;
  ctx.volley({
    proj: GUST,
    angle,
    speed: 420,
    damage: back ? dmg * 0.6 : dmg,
    element: 'wind',
    range: 300,
    knockback: ctx.awakened ? 520 : 260,
    status: lv >= 5 ? SLOW : undefined,
    args: [lv >= 2 ? 1 : 0, back ? 1 : 0, lv, 0],
  });
}

function drop(list: Flung[], f: Flung): void {
  const at = list.indexOf(f);
  if (at >= 0) list.splice(at, 1);
}

/** 각성: 날아가는 닭이 앞을 가로막은 닭을 쓸고 간다. 쓸린 닭도 한 다리 더 이어진다 */
function sweep(ctx: PlayerCtx, e: Enemy, f: Flung): void {
  near.length = 0;
  for (const o of ctx.enemiesIn(e.x, e.y, e.radius + 16)) near.push(o);
  for (const o of near) {
    if (f.hits >= SWEEP_MAX) return;
    if (o === e || o.dead || !gate(ctx, 'sweep', o.id, 0.4)) continue;
    f.hits++;
    ctx.hit(o, { damage: 8, element: 'wind', knockback: 260, dirX: e.kx, dirY: e.ky, noProc: true });
    flung(ctx, o.id, f.depth + 1);
  }
}

/**
 * 부채. 넓은 칼바람이 지나간 길의 닭을 다 치고 민다. 단계가 오르면 바람이 넓어지고, 벽에 민 닭이 기절하고,
 * 뒤따르는 바람이 닭의 탄을 지운다. 밀려나는 닭은 탄(p.gust)이 mem.fly 에 적고 update 가 0.05초마다 본다.
 */
export default defineWeapon({
  id: 'buchae',
  name: { ko: '부채' },
  desc: { ko: '칼바람이 넓게 나가 밀어낸다.' },
  detail: [{ ko: '피해 12 · 닭을 모두 지나간다' }, { ko: '1초에 1.6번 · 사거리 300' }],
  element: 'wind',
  icon: { motif: 'buchae' },
  held: 'buchae',
  rate: 1.6,
  levels: [
    { desc: { ko: '바람이 갈수록 넓어진다.' } },
    { desc: { ko: '밀려나 벽에 닿은 닭은 기절한다.' } },
    { desc: { ko: '바람이 두 겹이다. 뒤의 것은 닭의 탄을 쓴다.' } },
    { desc: { ko: '바람 맞은 닭이 한동안 굼뜨다.' } },
  ],
  awaken: {
    requires: 'saeudeung',
    name: { ko: '파초선' },
    desc: { ko: '밀려난 닭이 다른 닭까지 쓸고 간다.' },
  },
  unlock: 'ach.igyeong',
  fire(ctx, ev) {
    gust(ctx, ev.angle, false);
    if (ctx.level >= 4) {
      const angle = ev.angle;
      later(ctx, 0.15, (c) => gust(c, angle, true));
    }
  },
  update(ctx) {
    due(ctx);
    const lv = ctx.level;
    if (lv >= 4 && ctx.every('clear', 0.1)) {
      for (const p of mine(ctx, GUST)) if (p.args[1] === 1) ctx.clearBullets(p.x, p.y, p.radius);
    }
    const list = (ctx.mem as { fly?: Flung[] }).fly;
    if (list === undefined || list.length === 0 || !ctx.every('fly', 0.05)) return;
    const wall = lv >= 3;
    // 쓸기가 도는 동안 목록에 닭을 더하니, 지금 적힌 것만 따로 떠서 본다
    for (const f of list.slice()) {
      const e = alive(ctx, f.id);
      if (e === null || ctx.time > f.until) {
        drop(list, f);
        continue;
      }
      const k = Math.hypot(e.kx, e.ky);
      if (k < FLYING) continue;
      if (ctx.awakened && f.depth < SWEEP_DEPTH) sweep(ctx, e, f);
      if (!wall) continue;
      const dx = e.kx / k;
      const dy = e.ky / k;
      if (!ctx.world.blocked(e.x + dx * (e.radius + 8), e.y + dy * (e.radius + 8), 1)) continue;
      ctx.hit(e, { damage: 10, element: 'wind', status: STUN, noProc: true });
      ctx.fx('dust', e.x + dx * e.radius, e.y + dy * e.radius, { s: 1.6 });
      drop(list, f);
    }
  },
});
