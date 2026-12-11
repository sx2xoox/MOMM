import { P } from '@/render/palette';
import { defineEnemy } from '@/sim/registry';
import type { Enemy, EnemyCtx } from '@/sim/types';
import { flockWatch, free } from './_flock';

/** 날뛰는 시간 · 방향을 새로 잡는 간격 · 빠르기 배율(82 → 172) */
const RAMPAGE = 5;
const REPICK = 0.55;
const RUSH = 2.1;
/** 표적 쪽으로 잡을 때 벌어지는 각 */
const SWAY = 0.6;
/** 이만큼 앞이 막혔으면 벽에 닿은 것으로 친다 */
const FEEL = 6;

/** 날뛸 방향 하나: 절반은 표적 쪽 ±0.6, 절반은 아무 쪽 */
function pick(e: Enemy, ctx: EnemyCtx): number {
  return ctx.rng.next() < 0.5 ? ctx.aim(e) + ctx.rng.range(-SWAY, SWAY) : ctx.rng.angle();
}

function walled(e: Enemy, ctx: EnemyCtx, a: number): boolean {
  return ctx.world.blocked(e.x + Math.cos(a) * FEEL, e.y + Math.sin(a) * FEEL, e.radius);
}

/**
 * 통닭. 머리가 없어 기절하지 않는다. 대장이 서 있는 동안은 곧장 쫓아온다.
 * 대장을 잃으면(기절하지 않으니 0.2초 안에 안다) 5초 동안 날뛴다: 0.55초마다 방향을 새로 잡아 ×2.1 로 뛰고,
 * 벽에 닿으면 바로 다시 잡는다. 겨누고 오는 것이 아니라 마구 뛰는 것이다.
 * e.data: tg_until 날뛰기가 끝나는 때 · tg_next 다음에 방향을 잡을 때 · tg_a 지금 방향.
 */
export default defineEnemy({
  id: 'tongdak',
  name: { ko: '통닭' },
  blurb: { ko: '머리가 없다. 그래서 겁도 없다.' },
  lore: [
    { ko: '대장이 서 있는 동안은 줄을 맞춰 걷는다.' },
    { ko: '대장이 쓰러지면 머리 잃은 닭처럼 뛴다.' },
    { ko: '원래 머리가 없었으니 틀린 말은 아니다.' },
  ],
  tier: 'grunt',
  look: {
    body: 'roast',
    size: 30,
    palette: { body: P.batter, shade: P.henBrown },
    comb: 'none',
    tail: 'none',
    eye: 'none',
    beak: 'none',
    pattern: 'solid',
    gait: 0.5,
  },
  hp: 36,
  speed: 82,
  radius: 14,
  mass: 1.2,
  touch: 9,
  xp: 3,
  move: { kind: 'chase' },
  immune: ['stun'],
  noLeader: true,
  onTick(e, ctx) {
    const d = e.data;
    if (flockWatch(e, ctx) === 'lost') {
      d.tg_until = ctx.time + RAMPAGE;
      d.tg_next = ctx.time;
    }
    if (ctx.time >= (d.tg_until ?? 0) || !free(e)) return;
    let a = d.tg_a ?? 0;
    const bump = walled(e, ctx, a);
    if (ctx.time >= (d.tg_next ?? 0) || bump) {
      a = pick(e, ctx);
      // 벽에 붙어 있으면 막히지 않은 쪽이 나올 때까지 몇 번 더 고르고, 그래도 막히면 표적 쪽으로 튄다
      for (let i = 0; i < 4 && walled(e, ctx, a); i++) a = pick(e, ctx);
      if (walled(e, ctx, a)) a = ctx.aim(e);
      d.tg_a = a;
      d.tg_next = ctx.time + REPICK;
      ctx.fx('dust', e.x, e.y, { a: a + Math.PI, s: 0.8 });
    }
    ctx.moveToward(e, e.x + Math.cos(a) * 400, e.y + Math.sin(a) * 400, RUSH);
  },
});
