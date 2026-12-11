import { P } from '@/render/palette';
import { defineWeapon } from '@/sim/registry';
import type { PlayerCtx, StatusApply } from '@/sim/types';
import { aimAt, extraShots } from './_lib';

/** 덤 발(다발)은 겨눈 자리 둘레 이 안에 흩어 던진다 */
const SCATTER = 60;
/** 5단계: 둘째 등잔은 겨눈 자리에서 밤손님 쪽으로 이만큼 못 미쳐 떨어진다(이 아래로는 내리지 않는다) */
const SHORT = 110;
const SHORT_MIN = 60;
/** 각성: 회피한 길의 불길 */
const TRAIL_W = 44;
const TRAIL_BURN: StatusApply[] = [{ id: 'burn', power: 5, duration: 4 }];

interface LampMem {
  dashX?: number;
  dashY?: number;
}

function toss(ctx: PlayerCtx, x: number, y: number): void {
  const pl = ctx.player;
  ctx.shoot({
    proj: 'p.lamp',
    angle: Math.atan2(y - pl.y, x - pl.x),
    speed: 1,
    damage: 0,
    element: 'fire',
    tx: x,
    ty: y,
    args: [ctx.level, 0],
  });
}

/**
 * 등잔. 겨눈 자리에 기름을 던져(0.55초) 번지는 불바다를 깐다. 떨어진 자리와 불바다 셈은 p.lamp 에 있다.
 * 먹물통이 작은 웅덩이 여럿을 칠한다면 등잔은 큰 불 두셋을 놓는다.
 * 2단계 넓고 빨리 번진다 · 3단계 작은 불 셋 · 4단계 오래 탄다 · 5단계 둘째 등잔이 덜 가서 불이 줄지어 선다.
 * 각성(등잔 밑): 회피할 때마다 지나온 길이 3초 동안 불길이 된다.
 * 혼자 있는 닭에게(불 하나 반에 걸쳐) 1초에 20 → 22 → 30 → 32 → 41.
 */
export default defineWeapon({
  id: 'deungjan',
  name: { ko: '등잔' },
  desc: { ko: '기름을 던져 불바다를 만든다.' },
  detail: [{ ko: '불바다는 3.5초 · 1초에 피해 8' }, { ko: '닿은 닭은 화상. 불은 천천히 번진다' }, { ko: '1.25초에 한 번' }],
  element: 'fire',
  icon: { motif: 'deungjan' },
  held: 'deungjan',
  rate: 0.8,
  levels: [
    { desc: { ko: '불이 더 넓게, 더 빨리 번진다.' } },
    { desc: { ko: '기름이 튀어 작은 불 셋이 더 붙는다.' } },
    { desc: { ko: '불바다를 지나온 닭은 오래 탄다.' } },
    { desc: { ko: '등잔 둘을 던진다. 하나는 덜 간다.' } },
  ],
  awaken: {
    requires: 'deungjanmit',
    name: { ko: '밑 빠진 등잔' },
    desc: { ko: '회피한 길에 기름이 흘러 불이 붙는다.' },
  },
  fire(ctx) {
    const pl = ctx.player;
    const pt = aimAt(ctx, 80, 400);
    toss(ctx, pt.x, pt.y);
    if (ctx.level >= 5) {
      const d = Math.max(SHORT_MIN, pt.d - SHORT);
      toss(ctx, pl.x + Math.cos(pl.aim) * d, pl.y + Math.sin(pl.aim) * d);
    }
    for (let i = extraShots(ctx); i > 0; i--) {
      const a = ctx.rng.angle();
      const d = ctx.rng.range(0, SCATTER);
      toss(ctx, pt.x + Math.cos(a) * d, pt.y + Math.sin(a) * d);
    }
  },
  hooks: {
    onDash(ctx) {
      if (!ctx.awakened) return;
      const m = ctx.mem as LampMem;
      m.dashX = ctx.player.x;
      m.dashY = ctx.player.y;
    },
    onDashEnd(ctx) {
      const m = ctx.mem as LampMem;
      const x0 = m.dashX;
      const y0 = m.dashY;
      m.dashX = undefined;
      m.dashY = undefined;
      if (!ctx.awakened || x0 === undefined || y0 === undefined) return;
      const pl = ctx.player;
      const dx = pl.x - x0;
      const dy = pl.y - y0;
      const len = Math.hypot(dx, dy);
      if (len < 8) return;
      // 엔진이 길이에 범위 스탯을 곱하니 미리 나눠, 불길이 지나온 길과 꼭 맞게 한다(폭은 범위를 따라 굵어진다)
      ctx.zone({
        x: x0,
        y: y0,
        angle: Math.atan2(dy, dx),
        shape: { kind: 'line', len: len / ctx.stat('area'), width: TRAIL_W },
        visual: 'fire',
        color: P.wisp,
        duration: 3,
        tick: 0.5,
        damage: 5,
        element: 'fire',
        status: TRAIL_BURN,
      });
      ctx.fx('ember', (x0 + pl.x) / 2, (y0 + pl.y) / 2, { n: 8, s: 1.2 });
    },
  },
});
