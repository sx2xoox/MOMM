import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import { ar } from '@/content/skills/_lib';

const POISON: StatusApply = { id: 'poison', power: 1.5, duration: 4, stacks: 1 };
const CLOUD: StatusApply = { id: 'poison', power: 1, duration: 3, stacks: 1 };

/**
 * 공기놀이의 돌. 던져서 0.5초 뒤에 떨어진다. args = [꺾기 1/0, 다시 집은 돌 1/0].
 * onExpire 의 ctx 는 재주의 것이라 단계(ctx.level)를 그대로 읽는다.
 */
export default defineProjectile({
  id: 'verify-p.gonggi',
  look: { shape: 'stone', scale: 0.8, color: P.venom },
  radius: 6,
  ghost: true,
  motion: { kind: 'lob', airtime: 0.5 },
  onExpire(p, ctx) {
    const L = ctx.level;
    if ((p.args[1] ?? 0) === 1) {
      // 다시 집어 던진 돌: 피해 4 에 독 1겹, 구름은 없다
      ctx.hitCircle(p.x, p.y, ar(ctx, 30), { damage: 4, element: 'poison', status: [POISON] });
      return;
    }
    if ((p.args[0] ?? 0) === 1) {
      const status: StatusApply[] = [{ ...POISON, stacks: 3 }];
      if (L >= 3) status.push({ id: 'stun', power: 1, duration: 0.8 });
      ctx.hitCircle(p.x, p.y, ar(ctx, 70), { damage: L >= 3 ? 30 : 21, element: 'poison', status });
      ctx.zone({ x: p.x, y: p.y, shape: { kind: 'circle', r: L >= 2 ? 84 : 70 }, visual: 'poison', color: P.venom, duration: L >= 2 ? 6 : 4, tick: 0.5, damage: 1.5, element: 'poison', status: [CLOUD] });
      return;
    }
    ctx.hitCircle(p.x, p.y, ar(ctx, 30), { damage: 7, element: 'poison', status: [POISON] });
    ctx.zone({ x: p.x, y: p.y, shape: { kind: 'circle', r: L >= 2 ? 48 : 36 }, visual: 'poison', color: P.venom, duration: L >= 2 ? 4.5 : 2.5, tick: 0.5, damage: 1.5, element: 'poison', status: [CLOUD] });
    if (L < 4) return;
    // 4단계: 떨어진 돌을 다시 집어, 그 자리 34 밖 · 180 안의 가장 가까운 닭에게 던진다
    const t = ctx.nearestEnemy(p.x, p.y, 180, (e) => Math.hypot(e.x - p.x, e.y - p.y) > 34);
    if (t === null) return;
    ctx.shoot({ proj: 'verify-p.gonggi', x: p.x, y: p.y, angle: Math.atan2(t.y - p.y, t.x - p.x), speed: 0, damage: 0, tx: t.x, ty: t.y, args: [0, 1] });
  },
});
