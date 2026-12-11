import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import { bonus, hasStatus } from '../weapons/_lib';

/** 날아가며 처음 반지름의 이 배까지 커진다(6 → 18) */
const GROW = 3;
const BURN: StatusApply = { id: 'burn', power: 3, duration: 2 };

/**
 * 부싯돌의 불꽃. 날면서 커지고 닭을 모두 지나간다(onHit 은 늘 false).
 * args = [부싯돌 단계, 각성이면 1, 처음 반지름(update 가 처음 볼 때 적는다)].
 * 화상은 탄에 싣지 않고 onHit 에서 건다: 4단계의 덤은 "이미 불타던 닭"에게만 붙어야 해서,
 * 화상을 걸기 전에 본다(첫 불꽃이 붙이고 다음 불꽃부터 덤이 듣는다).
 */
export default defineProjectile({
  id: 'p.spark',
  look: { shape: 'flame', scale: 0.8, color: P.wisp, core: P.white, trail: 'ember', glow: 0.7 },
  radius: 6,
  motion: { kind: 'linear' },
  update(p) {
    // 처음 반지름에는 범위 스탯이 이미 들어 있다. 그 값을 기준으로 수명 끝에 세 배가 된다
    if (!((p.args[2] ?? 0) > 0)) p.args[2] = p.radius;
    const span = p.age + p.life;
    p.radius = (p.args[2] ?? p.radius) * (1 + (GROW - 1) * Math.min(1, span > 0 ? p.age / span : 1));
  },
  onHit(p, target, ctx) {
    const lit = hasStatus(target, 'burn');
    ctx.applyStatus(target, BURN);
    if ((p.args[0] ?? 1) >= 4 && lit) bonus(ctx, target, p.damage * 0.5, 'fire');
    return false;
  },
});
