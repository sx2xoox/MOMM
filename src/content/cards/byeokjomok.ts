import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { Enemy } from '@/sim/types';
import { capped } from '../weapons/_lib';

const JUMP = 160;
const SHARE = 0.5;

/**
 * 벼락 대추나무 (cards.md §7). 치명타가 벼락이 되어 닭 사이를 건너뛴다.
 * 맞은 닭에서 시작해 직전 닭 둘레 160 안의 아직 안 맞은 가장 가까운 닭으로 3번(2장: 5번) 건너뛰고,
 * 건너뛸 때마다 그 치명타 피해의 50%를 벼락 피해로 준다(raw). 1초에 6번까지(mem.t 에 최근 6번의 시각).
 * 감전(상태이상)과는 따로 돈다. 감전된 닭이 이 벼락을 맞으면 감전도 한 번 더 번진다.
 */
export default defineCard({
  id: 'byeokjomok',
  name: { ko: '벼락 대추나무' },
  desc: { ko: '치명타가 벼락이 되어 닭 사이를 건너뛴다.' },
  detail: [{ ko: '닭 3마리까지, 치명타 피해의 50%씩' }, { ko: '1초에 6번까지' }, { ko: '2장: 5마리' }],
  suit: 'shock',
  rank: 'kkut',
  icon: { motif: 'forkedbranch', variant: 1, tint: P.violet },
  hooks: {
    onCrit(ctx, ev) {
      if (!(ev.damage > 0) || !capped(ctx, 't', 6)) return;
      const hops = ctx.level >= 2 ? 5 : 3;
      const damage = ev.damage * SHARE;
      const struck: number[] = [ev.target.id];
      const fresh = (o: Enemy): boolean => !o.dead && !struck.includes(o.id);
      let x = ev.x;
      let y = ev.y;
      for (let i = 0; i < hops; i++) {
        const e = ctx.nearestEnemy(x, y, JUMP, fresh);
        if (e === null) break;
        struck.push(e.id);
        const ex = e.x;
        const ey = e.y;
        ctx.fx('chain', x, y, { a: Math.atan2(ey - y, ex - x), s: Math.hypot(ex - x, ey - y), c: P.violet, id: e.id });
        ctx.hit(e, { damage, element: 'shock', raw: true });
        x = ex;
        y = ey;
      }
    },
  },
});
