import { P } from '@/render/palette';
import { defineWeapon } from '@/sim/registry';
import type { Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { ar, crowing, shotMul, stillFor } from './_lib';

/** 고리가 다 퍼지는 시간(초). 4단계의 돌아오는 고리도 같은 시간에 줄어든다 */
const SPREAD = 0.3;
const RING_R = 170;
const KNOCK = 90;
const STUN: StatusApply[] = [{ id: 'stun', power: 1, duration: 0.6 }];

/** 울린 고리 하나. 중심은 울린 자리에 남는다 */
interface Ring {
  x: number;
  y: number;
  t0: number;
  R: number;
  dmg: number;
  /** 4단계: 다 퍼진 뒤 0.3초 동안 줄어들며 한 번 더 친다 */
  back: boolean;
  /** 각성의 일곱 번째 울림 */
  stun: boolean;
  out: boolean;
  hit: Set<number>;
  backHit: Set<number>;
}
interface Mem {
  n?: number;
  rings?: Ring[];
}

const near: Enemy[] = [];

function inRing(ctx: PlayerCtx, g: Ring, r: number): Enemy[] {
  near.length = 0;
  if (r <= 0) return near;
  for (const e of ctx.enemiesIn(g.x, g.y, r)) near.push(e);
  return near;
}

/** 우는 닭은 고리에 두 배로 맞는다(2단계) */
const crowMul = (ctx: PlayerCtx, e: Enemy): number => (ctx.level >= 2 && crowing(e) ? 2 : 1);

/**
 * 방울. 탄이 없다. 울리면 제 둘레로 고리가 0.3초에 퍼지며 가까운 닭부터 친다.
 * 세 번째 울림은 멀리, 가만히 서서 울리면 넓고 세게, 각성하면 일곱 번째 울림에 굿이 난다.
 */
export default defineWeapon({
  id: 'bangul',
  name: { ko: '방울' },
  desc: { ko: '울리면 고리가 퍼진다.' },
  detail: [{ ko: '둘레 170에 피해 18' }, { ko: '1초에 1.1번' }],
  element: 'moon',
  icon: { motif: 'bangul' },
  held: 'bangul',
  rate: 1.1,
  levels: [
    { desc: { ko: '우는 닭은 고리에 두 배로 맞는다.' } },
    { desc: { ko: '세 번째 울림은 멀리 퍼진다.' } },
    { desc: { ko: '고리가 돌아오며 한 번 더 친다.' } },
    { desc: { ko: '가만히 서서 울리면 고리가 넓고 세다.' } },
  ],
  awaken: {
    requires: 'gutpan',
    name: { ko: '칠성 방울' },
    desc: { ko: '일곱 번째 울림에 크게 굿이 난다.' },
  },
  unlock: 'ach.gutpan',
  fire(ctx) {
    const m = ctx.mem as Mem;
    const lv = ctx.level;
    const pl = ctx.player;
    const n = (m.n = (m.n ?? 0) + 1);
    let R = ar(ctx, RING_R);
    let dmg = (lv >= 5 ? 24 : lv >= 3 ? 21 : 18) * shotMul(ctx);
    const gut = ctx.awakened && n % 7 === 0;
    if (gut) {
      // 굿이 나는 울림에는 세 번째 울림의 몫을 치지 않는다. 일곱에 한 번이라 일곱 곱으로 친다
      R *= 2.5;
      dmg *= 7;
    } else if (lv >= 3 && n % 3 === 0) {
      R *= 1.65;
      dmg *= 1.5;
    }
    if (lv >= 5 && stillFor(ctx) >= 0.4) {
      R *= 1.4;
      dmg *= 1.25;
    }
    (m.rings ??= []).push({
      x: pl.x,
      y: pl.y,
      t0: ctx.time,
      R,
      dmg,
      back: lv >= 4,
      stun: gut,
      out: true,
      hit: new Set(),
      backHit: new Set(),
    });
    ctx.fx('ring', pl.x, pl.y, { s: R, c: P.moon });
    if (gut) {
      ctx.refund(1.5);
      ctx.fx('flash', pl.x, pl.y, { c: P.moon, s: 0.3 });
      ctx.fx('shake', pl.x, pl.y, { s: 0.3 });
    }
  },
  update(ctx) {
    // 서 있던 시간은 틱마다 세야 쌓인다
    stillFor(ctx);
    const rings = (ctx.mem as Mem).rings;
    if (rings === undefined || rings.length === 0) return;
    for (const g of rings.slice()) {
      const t = ctx.time - g.t0;
      if (g.out) {
        const r = g.R * Math.min(1, t / SPREAD);
        for (const e of inRing(ctx, g, r)) {
          if (e.dead || g.hit.has(e.id)) continue;
          g.hit.add(e.id);
          ctx.hit(e, {
            damage: g.dmg * crowMul(ctx, e),
            element: 'moon',
            knockback: KNOCK,
            dirX: e.x - g.x,
            dirY: e.y - g.y,
            status: g.stun ? STUN : undefined,
          });
        }
        if (t < SPREAD) continue;
        g.out = false;
        if (g.back) ctx.fx('ring', g.x, g.y, { s: g.R * 0.6, c: P.moon });
        else rings.splice(rings.indexOf(g), 1);
        continue;
      }
      // 돌아오는 고리: R 에서 0 으로 줄며 지나친 닭을 40% 로 한 번 더 친다(밀지 않는다)
      const u = Math.min(1, (t - SPREAD) / SPREAD);
      const r = g.R * (1 - u);
      for (const e of inRing(ctx, g, g.R)) {
        if (e.dead || g.backHit.has(e.id)) continue;
        if (Math.hypot(e.x - g.x, e.y - g.y) + e.radius < r) continue;
        g.backHit.add(e.id);
        ctx.hit(e, { damage: g.dmg * 0.4 * crowMul(ctx, e), element: 'moon' });
      }
      if (u >= 1) rings.splice(rings.indexOf(g), 1);
    }
  },
});
