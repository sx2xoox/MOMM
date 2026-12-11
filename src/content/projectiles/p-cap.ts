import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import { ar, bonus } from '../weapons/_lib';

/** 2단계: 총구에서 이 거리 안에서 맞히면 덤 +25% 와 더 센 밀어내기 */
const CLOSE = 100;
const CLOSE_BONUS = 0.25;
const CLOSE_PUSH = 165;
/** 각성: 알이 사라지는 자리에서 터진다 */
const BLAST = 38;
const BURN: StatusApply[] = [{ id: 'burn', power: 3, duration: 2.5 }];

/**
 * 딱총의 알. 짧게 퍼져 날아간다. args = [딱총 단계, 각성이면 1].
 * 바짝 붙어 쏘면 더 아프고 멀리 밀린다(2단계). 닭을 쓰러뜨린 알은 뚫고 나간다(4단계).
 * 각성하면 맞아서 사라질 때도, 사거리 끝에서도 터지며 불을 붙인다.
 */
export default defineProjectile({
  id: 'p.cap',
  look: { shape: 'pellet', color: P.celadon, core: P.white, trail: 'spark' },
  radius: 4,
  motion: { kind: 'linear' },
  onHit(p, target, ctx) {
    const lv = p.args[0] ?? 1;
    if (lv >= 2 && p.age * p.speed <= CLOSE) {
      bonus(ctx, target, p.damage * CLOSE_BONUS, p.element);
      if (!target.dead) ctx.knock(target, Math.cos(p.angle), Math.sin(p.angle), CLOSE_PUSH);
    }
    if (lv >= 4 && target.dead) return false;
  },
  onExpire(p, ctx) {
    if (p.args[1] !== 1) return;
    const r = ar(ctx, BLAST);
    ctx.hitCircle(p.x, p.y, r, { damage: 3, element: 'fire', status: BURN, noProc: true });
    ctx.fx('explode', p.x, p.y, { s: r, c: P.wisp });
  },
});
