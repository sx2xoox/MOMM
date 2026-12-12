import { defineWeapon } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { VORTEX } from '../projectiles/p-gourd';
import { aimAt, ar, due, extraShots, gate, marks } from './_lib';

/** 덤 발(다발)은 겨눈 자리 둘레 이 안에 흩어 던진다 */
const SCATTER = 60;
/** 5단계: 한가운데에서 이 안까지 끌려온 닭이 기절한다 */
const CORE = 36;

function toss(ctx: PlayerCtx, x: number, y: number): void {
  const pl = ctx.player;
  ctx.shoot({
    proj: 'p.gourd',
    angle: Math.atan2(y - pl.y, x - pl.x),
    speed: 1,
    damage: 0,
    element: 'wind',
    tx: x,
    ty: y,
    args: [ctx.level, ctx.awakened ? 1 : 0],
  });
}

/**
 * 호리병. 겨눈 자리에 병을 던져(0.5초) 회오리를 연다. 회오리는 2.6초 동안 둘레의 닭을 한가운데로 끈다.
 * 회오리를 까는 일과 끝날 때 내뱉기는 p.gourd 에 있다. 이쪽 update 는 예약(due)과 회오리 안의 셈을 맡는다.
 * 2단계 끝날 때 내뱉는다 · 3단계 안의 닭끼리 부딪친다 · 4단계 작은 회오리가 남는다 · 5단계 한가운데는 기절.
 * 각성(병 주고 약 주고): 끝날 때 다 죽어 가는 닭을 삼켜 약(회복)으로 내놓는다.
 * 혼자 있는 닭에게(안에 머물 때) 1초에 19.5 → 28.5 → 31.8 → 37.8 → 44. 닭을 한데 모으는 값은 따로다.
 */
export default defineWeapon({
  id: 'horibyeong',
  name: { ko: '호리병' },
  desc: { ko: '던진 자리에서 닭을 빨아들인다.' },
  detail: [{ ko: '둘레 130의 닭을 2.6초 끌어당긴다' }, { ko: '0.4초마다 피해 6' }, { ko: '2초에 하나' }],
  element: 'wind',
  icon: { motif: 'horibyeong' },
  held: 'horibyeong',
  rate: 0.5,
  levels: [
    { desc: { ko: '회오리가 끝날 때 닭을 내뱉는다.' } },
    { desc: { ko: '회오리 안의 닭끼리 부딪쳐 다친다.' } },
    { desc: { ko: '끝난 자리에 작은 회오리가 남는다.' } },
    { desc: { ko: '한가운데까지 끌려온 닭은 기절한다.' } },
  ],
  awaken: {
    requires: 'byeongjugo',
    name: { ko: '약 든 호리병' },
    desc: { ko: '다 죽어 가는 닭을 삼켜 약으로 내놓는다.' },
  },
  unlock: 'ach.win.dukkeobi',
  fire(ctx) {
    const pt = aimAt(ctx, 80, 420);
    toss(ctx, pt.x, pt.y);
    for (let i = extraShots(ctx); i > 0; i--) {
      const a = ctx.rng.angle();
      const d = ctx.rng.range(0, SCATTER);
      toss(ctx, pt.x + Math.cos(a) * d, pt.y + Math.sin(a) * d);
    }
  },
  update(ctx) {
    due(ctx);
    const lv = ctx.level;
    if (lv < 3) return;
    const crush = ctx.every('crush', 0.4);
    const core = lv >= 5 && ctx.every('core', 0.2);
    if (!crush && !core) return;
    const coreR = ar(ctx, CORE);
    for (const s of marks(ctx, VORTEX).slice()) {
      // 맞히는 동안 다른 enemiesIn 이 같은 그릇을 쓰지 않게 옮겨 둔다
      const inside = ctx.enemiesIn(s.x, s.y, s.r).slice();
      if (crush && inside.length >= 2) {
        // 3단계: 한데 몰린 닭끼리 부딪친다. 많이 몰릴수록 아프다(여섯까지)
        const bump = Math.min(6, inside.length - 1);
        for (const e of inside) if (!e.dead) ctx.hit(e, { damage: bump, element: 'wind', noProc: true });
      }
      if (!core) continue;
      for (const e of inside) {
        if (e.dead || Math.hypot(e.x - s.x, e.y - s.y) > coreR || !gate(ctx, 'core', e.id, 2.5)) continue;
        ctx.hit(e, { damage: 10, element: 'wind', status: [{ id: 'stun', power: 1, duration: 0.8 }], noProc: true });
      }
    }
  },
});
