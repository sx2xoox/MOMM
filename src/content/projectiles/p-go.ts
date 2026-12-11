import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { Enemy, PlayerCtx, StatusApply } from '@/sim/types';
import { alive, ar, hasStatus, later } from '../skills/_lib';
import { bulti } from './p-bulkkot';

const BURN: StatusApply[] = [{ id: 'burn', power: 3, duration: 3 }];
const SLAM_STUN: StatusApply[] = [{ id: 'stun', power: 1, duration: 0.5 }];

/** 맞부딪친 자리에서 터진다. 단계에 따라 내리찍기(2) · 불똥(3) · 밀고 나가기(4), 비기면 줄패장이 대장닭을 친다 */
function clash(ctx: PlayerCtx, cx: number, cy: number, chiefId: number): void {
  const lv = ctx.level;
  const r = ar(ctx, lv >= 5 ? 100 : 80);
  // 3단계: 이미 불붙어 있던 닭은 불똥에 더 다친다. 이번 불이 붙기 전에 골라 둔다
  const hot: Enemy[] = [];
  if (lv >= 3) for (const e of ctx.enemiesIn(cx, cy, r)) if (!e.dead && hasStatus(e, 'burn')) hot.push(e);
  ctx.hitCircle(cx, cy, r, { damage: lv >= 5 ? 26 : 15, element: 'fire', knockback: 120, status: BURN });
  ctx.fx('explode', cx, cy, { s: r, c: P.wisp });
  ctx.fx('shake', cx, cy, { s: 3 });
  if (lv >= 3) {
    for (const e of hot) if (!e.dead) ctx.hit(e, { damage: 11, element: 'fire' });
    bulti(ctx, cx, cy);
  }
  if (ctx.awakened && chiefId >= 0) {
    // 줄패장이 고 위에서 뛰어내려 대장닭을 친다(저울: 30 → 60, 고를 대장닭 하나에 쓰는 값)
    const chief = alive(ctx, chiefId);
    if (chief !== null) {
      ctx.hit(chief, { damage: 60, element: 'fire' });
      ctx.fx('slash', chief.x, chief.y - 10, { a: Math.PI / 2, s: 40, c: P.wisp });
    }
  }
  if (lv >= 2) {
    // 맞부딪친 고가 솟았다가 내리찍는다
    later(ctx, 0.5, (c) => {
      const rr = ar(c, 100);
      c.hitCircle(cx, cy, rr, { damage: 14, element: 'fire', status: SLAM_STUN });
      c.fx('ring', cx, cy, { s: rr, c: P.wisp });
      c.fx('dust', cx, cy, { s: rr / 40 });
    });
  }
  if (lv >= 4) {
    // 이긴 고가 밤손님 반대쪽으로 밀고 나간다
    const pl = ctx.player;
    const away = Math.hypot(cx - pl.x, cy - pl.y) > 1 ? Math.atan2(cy - pl.y, cx - pl.x) : pl.aim;
    ctx.shoot({
      proj: 'p.go',
      x: cx,
      y: cy,
      angle: away,
      speed: 300,
      life: 0.7,
      damage: 6,
      element: 'fire',
      pierce: 99,
      knockback: 700,
      args: [0, 0, 0, -1],
    });
  }
}

/**
 * 고싸움의 고. 볏짚으로 엮은 큰 고리가 가운데로 달려가며 닿은 닭을 제 가는 쪽으로 쓸어 간다(넉백은 엔진이 탄이 가는 쪽으로 준다).
 * 닳지 않는다(onHit → false). args = [터뜨릴 쪽인가(1/0), 가운데 x, 가운데 y, 대장닭 id(비기, 없으면 −1)].
 */
export default defineProjectile({
  id: 'p.go',
  look: { shape: 'ring', scale: 1.4, color: P.wisp, core: P.white, trail: 'ember', glow: 0.5 },
  radius: 22,
  motion: { kind: 'linear' },
  ghost: true,
  onHit: () => false,
  onExpire(p, ctx) {
    if (p.args[0] !== 1) return;
    clash(ctx, p.args[1] ?? p.x, p.args[2] ?? p.y, p.args[3] ?? -1);
  },
});
