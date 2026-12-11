import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import type { StatusApply } from '@/sim/types';
import { ar, gate } from '../weapons/_lib';

const POP_R = 90;
const POP: StatusApply[] = [{ id: 'poison', power: 0.5, stacks: 6, duration: 3 }];

/**
 * 솔잎 다발의 바늘. 가늘고 빠르다. args[0] = 단계.
 * 4단계: 중독이 스무 겹 찬 닭을 맞히면 독이 터져 둘레 90 에 번진다(같은 닭은 3초에 한 번).
 */
export default defineProjectile({
  id: 'p.needle',
  look: { shape: 'needle', color: P.venom, trail: 'none' },
  radius: 3,
  motion: { kind: 'linear' },
  onHit(p, target, ctx) {
    if ((p.args[0] ?? 1) < 4) return;
    const s = target.statuses.poison;
    if (s === undefined || s.t <= 0 || s.stacks < 20 || !gate(ctx, 'pop', target.id, 3)) return;
    const r = ar(ctx, POP_R);
    ctx.hitCircle(target.x, target.y, r, { damage: 16, element: 'poison', status: POP, noProc: true });
    ctx.fx('ring', target.x, target.y, { s: r, c: P.venom });
  },
});
