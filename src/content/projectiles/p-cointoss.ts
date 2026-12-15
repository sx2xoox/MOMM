import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import { ar } from '../weapons/_lib';

const DROP_R = 24;

/**
 * 엽전 꾸러미의 되튐. 맞은 닭 머리 위로 튀어 올랐다가 0.3초 뒤 그 자리에 떨어진다. 날아가는 동안은 맞지 않는다.
 * args[0] = 떨어진 자리의 기본 피해(스탯 적용 전). 쏠 때의 damage 는 0 이다.
 */
export default defineProjectile({
  id: 'p.cointoss',
  look: { shape: 'coin', color: P.celadon, core: P.white, trail: 'none', spin: 20 },
  radius: 6,
  motion: { kind: 'lob', airtime: 0.3 },
  onExpire(p, ctx) {
    ctx.hitCircle(p.x, p.y, ar(ctx, DROP_R), { damage: p.args[0] ?? 0, element: 'phys' });
    ctx.fx('spark', p.x, p.y, { n: 4, c: P.celadon });
  },
});
