import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

const BLAST = 56;

/**
 * 석전의 돌. 던져서 떨어진다(0.7초). 날아가는 동안은 맞지 않고, 떨어진 자리 둘레를 친다.
 * args[0] = 기본 피해, args[1] = 범위 배율. 쏠 때의 damage 는 0 이다: 날아가며 맞히지 않으니 쓸 데가 없다.
 */
export default defineProjectile({
  id: 'guide-p.seokjeon',
  look: { shape: 'stone', scale: 1.4, color: P.celadon, core: P.white },
  radius: 8,
  motion: { kind: 'lob', airtime: 0.7 },
  onExpire(p, ctx) {
    // hitCircle 은 area 스탯을 모른다: 반지름에 직접 곱한다
    const r = BLAST * (p.args[1] ?? 1) * ctx.stat('area');
    ctx.hitCircle(p.x, p.y, r, { damage: p.args[0] ?? 0, knockback: 120 });
    ctx.fx('dust', p.x, p.y, { s: r / 40 });
  },
});
