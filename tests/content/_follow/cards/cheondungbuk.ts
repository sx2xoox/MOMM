import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

const EVERY = 5;
const FIRST_REACH = 360;
const JUMP = 180;
const LINKS = 4;

/** 천둥북. 연장의 다섯 번째 발마다 벼락이 가까운 닭부터 닭 사이를 건너뛴다. */
export default defineCard({
  id: 'follow-cheondungbuk',
  name: { ko: '천둥북' },
  desc: { ko: '다섯 번째 발마다 벼락이 닭 사이를 건넌다.' },
  detail: [{ ko: '닭 4마리까지 · 한 마리에 피해 14' }, { ko: '건너뛰는 거리 180' }],
  suit: 'shock',
  rank: 'gwang',
  icon: { motif: 'thunderdrum', tint: P.violet },
  hooks: {
    onFire(ctx, ev) {
      if (ev.shot % EVERY !== 0) return;
      const struck = new Set<number>();
      let fx = ctx.player.x;
      let fy = ctx.player.y;
      for (let i = 0; i < LINKS; i++) {
        const t = ctx.nearestEnemy(fx, fy, i === 0 ? FIRST_REACH : JUMP, (e) => !struck.has(e.id));
        if (t === null) break;
        struck.add(t.id);
        ctx.fx('chain', fx, fy, { a: Math.atan2(t.y - fy, t.x - fx), s: Math.hypot(t.x - fx, t.y - fy) });
        ctx.hit(t, { damage: 14, element: 'shock' });
        fx = t.x;
        fy = t.y;
      }
    },
  },
});
