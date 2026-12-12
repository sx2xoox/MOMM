import { P } from '@/render/palette';
import { defineWeapon } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { smashR } from '../projectiles/p-tteok';
import { aimAt, extraShots } from './_lib';

/** 덤 발(다발)은 겨눈 자리 둘레 이 안에 흩어 던진다 */
const SCATTER = 60;

/** 떡 하나를 (x, y) 로 던져 올린다. 떨어질 자리에 그림자(고리)를 먼저 보인다 */
function toss(ctx: PlayerCtx, x: number, y: number): void {
  const pl = ctx.player;
  ctx.shoot({
    proj: 'p.tteok',
    angle: Math.atan2(y - pl.y, x - pl.x),
    speed: 1,
    damage: 0,
    element: 'moon',
    tx: x,
    ty: y,
    args: [ctx.level, ctx.awakened ? 1 : 0, 0],
  });
  ctx.fx('ring', x, y, { s: smashR(ctx, false), c: P.moon });
}

/**
 * 떡메. 겨눈 자리에 떡을 던져 올려(0.6초) 내리찍는다. 찧는 셈은 p.tteok 에 있다.
 * 겨눈 곳에 떨어지니 서 있는 닭 위에 정확히 떨구는 것이 솜씨다. 한가운데를 맞히면 기절(2단계),
 * 눌어붙은 떡이 발을 잡아 다음 떡을 돕고(3단계), 튄 떡이 기절한 닭을 또 찧는다(4단계).
 * 각성(옥토끼): 기절한 닭을 찧으면 달빛이 크게 퍼진다.
 * 혼자 있는 닭에게 1초에 22.5 → 22.5(가운데 29.3) → 22.5(29.3) → 31.5(41.0) → 41.0(53.2).
 */
export default defineWeapon({
  id: 'tteokme',
  name: { ko: '떡메' },
  desc: { ko: '떡을 던져 올려 내리찍는다.' },
  detail: [{ ko: '떨어진 둘레 80에 피해 30' }, { ko: '1.3초에 한 번 · 겨눈 곳에 떨어진다' }],
  element: 'moon',
  icon: { motif: 'tteokme' },
  held: 'tteokme',
  rate: 0.75,
  levels: [
    { desc: { ko: '한가운데 맞은 닭은 기절한다.' } },
    { desc: { ko: '떡이 눌어붙어 닭 발을 잡는다.' } },
    { desc: { ko: '떨어진 떡이 한 번 튀어 다시 찧는다.' } },
    { desc: { ko: '잇달아 맞히면 떡이 커진다.' } },
  ],
  awaken: {
    requires: 'oktokki',
    name: { ko: '달 방아' },
    desc: { ko: '기절한 닭을 찧으면 달빛이 크게 퍼진다.' },
  },
  unlock: 'ach.seumugogae',
  fire(ctx) {
    const pt = aimAt(ctx, 100, 420);
    toss(ctx, pt.x, pt.y);
    for (let i = extraShots(ctx); i > 0; i--) {
      const a = ctx.rng.angle();
      const d = ctx.rng.range(0, SCATTER);
      toss(ctx, pt.x + Math.cos(a) * d, pt.y + Math.sin(a) * d);
    }
  },
});
