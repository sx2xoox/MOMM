import { defineWeapon } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { puddle } from '../projectiles/p-inkblob';
import { aimAt, capped, due, extraShots } from './_lib';

/** 덤 발(다발)은 겨눈 자리 둘레 이 안에 흩어 던진다 */
const SCATTER = 60;

function toss(ctx: PlayerCtx, x: number, y: number): void {
  const pl = ctx.player;
  ctx.shoot({
    proj: 'p.inkblob',
    angle: Math.atan2(y - pl.y, x - pl.x),
    speed: 1,
    damage: 0,
    element: 'shadow',
    tx: x,
    ty: y,
    args: [ctx.level, ctx.awakened ? 1 : 0, 0],
  });
}

/**
 * 먹물통. 겨눈 자리에 먹물을 던져(0.45초) 웅덩이를 칠한다. 떨어진 자리와 웅덩이 셈은 p.inkblob 에 있다.
 * 2단계 넓고 오래 · 3단계 저주 · 4단계 웅덩이 위에 또 뿌리면 튄다 · 5단계 마를 때 솟구친다(예약을 update 의 due 가 부른다).
 * 각성(살): 저주 걸린 닭이 쓰러지면 그 자리에 웅덩이가 고인다(1초에 여섯까지).
 * 혼자 있는 닭에게(웅덩이 절반에 걸쳐 있을 때) 1초에 20 → 24 → 26 → 30 → 49.
 */
export default defineWeapon({
  id: 'meokmul',
  name: { ko: '먹물통' },
  desc: { ko: '뿌린 자리에 먹물이 고인다.' },
  detail: [{ ko: '떨어질 때 피해 7 · 웅덩이는 3초' }, { ko: '웅덩이는 1초에 피해 5 · 둔화' }, { ko: '1초에 1.4번' }],
  element: 'shadow',
  icon: { motif: 'meokmul' },
  held: 'meokmul',
  rate: 1.4,
  levels: [
    { desc: { ko: '웅덩이가 넓어지고 오래 남는다.' } },
    { desc: { ko: '먹물에 젖은 닭은 저주에 걸린다.' } },
    { desc: { ko: '웅덩이 위에 또 뿌리면 먹물이 튄다.' } },
    { desc: { ko: '웅덩이가 마를 때 한 번 솟구친다.' } },
  ],
  awaken: {
    requires: 'sal',
    name: { ko: '부적 먹물' },
    desc: { ko: '저주 걸린 닭이 쓰러지면 먹물이 고인다.' },
  },
  update(ctx) {
    due(ctx);
  },
  fire(ctx) {
    const pt = aimAt(ctx, 60, 380);
    toss(ctx, pt.x, pt.y);
    for (let i = extraShots(ctx); i > 0; i--) {
      const a = ctx.rng.angle();
      const d = ctx.rng.range(0, SCATTER);
      toss(ctx, pt.x + Math.cos(a) * d, pt.y + Math.sin(a) * d);
    }
  },
  hooks: {
    onKill(ctx, ev) {
      if (!ctx.awakened || !ev.statuses.includes('curse') || !capped(ctx, 'cur', 6)) return;
      puddle(ctx, ev.x, ev.y);
    },
  },
});
