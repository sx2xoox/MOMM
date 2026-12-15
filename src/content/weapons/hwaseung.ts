import { defineWeapon } from '@/sim/registry';
import type { PlayerCtx, StatusApply, VolleySpec } from '@/sim/types';

const SLUG = 'p.slug';
const BURN: StatusApply[] = [{ id: 'burn', power: 3, duration: 3 }];
const BURN5: StatusApply[] = [{ id: 'burn', power: 5, duration: 3 }];

/** 한 발의 주문. 각성하면 탄에 화상을 싣지 않는다(탄이 맞힌 뒤 불을 보고 직접 붙인다) */
function slug(ctx: PlayerCtx, angle: number): VolleySpec {
  const lv = ctx.level;
  const hot = ctx.awakened;
  return {
    proj: SLUG,
    angle,
    speed: 1500,
    damage: lv >= 5 ? 56 : lv >= 3 ? 48 : 40,
    element: 'fire',
    range: 900,
    pierce: lv >= 3 ? 2 : 0,
    knockback: 320,
    status: hot ? undefined : lv >= 5 ? BURN5 : BURN,
    args: [lv, hot ? 1 : 0, 0],
  };
}

/** 총구에 남는 화약 연기와 몸이 받는 반동 */
function bang(ctx: PlayerCtx, x: number, y: number, angle: number): void {
  ctx.fx('shake', x, y, { s: 0.25 });
  ctx.fx('dust', x, y, { a: angle, s: 1.4 });
}

/**
 * 화승총. 느리고 무거운 한 발. 대장닭에게 세고, 한 발에 쓰러뜨리면 곧 한 발이 더 나간다.
 * 덤 발은 탄(p.slug)이 쓰러뜨림을 보고 mem.free 에 적은 때에 update 가 쏜다. 원래의 재사용은 건드리지 않는다.
 */
export default defineWeapon({
  id: 'hwaseung',
  name: { ko: '화승총' },
  desc: { ko: '느리다. 한 발이 아주 세다.' },
  detail: [{ ko: '피해 40 · 화상 3초' }, { ko: '1.8초에 한 발 · 사거리 900' }],
  element: 'fire',
  icon: { motif: 'hwaseung' },
  held: 'hwaseung',
  rate: 0.55,
  levels: [
    { desc: { ko: '대장닭이 맞으면 훨씬 아프다.' } },
    { desc: { ko: '탄이 닭 둘을 더 꿰뚫는다.' } },
    { desc: { ko: '한 발에 쓰러뜨리면 곧 한 발 더 쏜다.' } },
    { desc: { ko: '맞은 자리가 터진다.' } },
  ],
  awaken: {
    requires: 'dalgunindu',
    name: { ko: '달군 화승총' },
    desc: { ko: '불타는 닭을 맞히면 화상이 터져 나온다.' },
  },
  unlock: 'ach.heundeulgi',
  fire(ctx, ev) {
    ctx.volley(slug(ctx, ev.angle));
    bang(ctx, ev.x, ev.y, ev.angle);
  },
  update(ctx) {
    const m = ctx.mem as { free?: number };
    if (m.free === undefined || m.free <= 0 || ctx.time < m.free) return;
    m.free = 0;
    const pl = ctx.player;
    if (!pl.input.fire) return;
    ctx.shoot(slug(ctx, pl.aim));
    const x = pl.x + Math.cos(pl.aim) * 18;
    const y = pl.y + Math.sin(pl.aim) * 18;
    ctx.fx('muzzle', x, y, { a: pl.aim, id: pl.slot });
    ctx.fx('sfx', x, y, { str: 'hwaseung', id: pl.slot });
    bang(ctx, x, y, pl.aim);
  },
});
