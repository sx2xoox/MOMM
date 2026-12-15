import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import type { Enemy } from '@/sim/types';
import { again, alive } from './_lib';

/** 옮길 만큼 앓는 겹 */
const SICK = 3;
/** 닿을 만큼 가까운 거리(가운데끼리) */
const REACH = 70;
/** 한 번에 옮기는 닭의 수. 나머지는 다음 차례에 이어서 본다 */
const BATCH = 80;

/** 걸려 있는 중독의 겹(꺼졌으면 0) */
function stacksOf(e: Enemy): number {
  const s = e.statuses.poison;
  return s !== undefined && s.t > 0 ? s.stacks : 0;
}

/**
 * 손님마마 (cards.md §8). 내가 건 중독이 3겹 이상 쌓인 닭은 1초마다 둘레 70 안에서
 * 자기보다 겹이 적은 닭 하나에 같은 세기의 중독 1겹(5초)을 옮긴다. 옮은 닭이 3겹이 되면 그 닭도 옮긴다.
 * 받을 닭: 옮기던 닭이 아직 3겹 아래면 그 닭, 아니면 3겹 아래인 가장 가까운 닭, 그도 없으면 겹이 적은 가장 가까운 닭.
 * (늘 가장 가까운 닭이면 몰려다니는 무리에서 이웃이 초마다 바뀌어 3겹에 닿는 닭이 없고, 선 무리에서는 줄로만 번진다.)
 * 옮길 닭을 먼저 다 고른 뒤 옮긴다(한 차례 안에서 방금 옮은 닭이 곧바로 또 옮기지 않게).
 */
export default defineCard({
  id: 'sonnimmama',
  name: { ko: '손님마마' },
  desc: { ko: '중독이 닭에서 닭으로 옮는다.' },
  detail: [{ ko: '3겹 이상 중독된 닭이 1초마다' }, { ko: '닿을 만큼 가까운 닭에 1겹을 옮긴다' }],
  suit: 'poison',
  rank: 'gwang',
  icon: { motif: 'gate', variant: 0, tint: P.venom },
  unlock: 'ach.dokbak',
  hooks: {
    onTick(ctx) {
      if (!ctx.every('s', 1)) return;
      const list = ctx.world.enemies;
      const n = list.length;
      if (n === 0) return;
      const slot = ctx.player.slot;
      const m = ctx.mem as { i?: number; to?: Record<number, number> };
      const start = (m.i ?? 0) < n ? (m.i ?? 0) : 0;
      const sick: Enemy[] = [];
      let j = 0;
      for (; j < n && sick.length < BATCH; j++) {
        const e = list[(start + j) % n];
        if (e.dead || e.spawnT > 0) continue;
        const s = e.statuses.poison;
        if (s !== undefined && s.t > 0 && s.by === slot && s.stacks >= SICK) sick.push(e);
      }
      m.i = (start + j) % n;
      const to = (m.to ??= {});
      for (const src of sick) {
        const s = src.statuses.poison;
        if (src.dead || s === undefined || s.t <= 0) continue;
        const have = s.stacks;
        const near = (o: Enemy): boolean => o !== src && !o.dead && o.spawnT <= 0 && Math.hypot(o.x - src.x, o.y - src.y) <= REACH;
        const fresh = (o: Enemy): boolean => near(o) && stacksOf(o) < Math.min(have, SICK);
        const prev = alive(ctx, to[src.id] ?? -1);
        const o =
          (prev !== null && fresh(prev) ? prev : null) ??
          ctx.nearestEnemy(src.x, src.y, REACH, fresh) ??
          ctx.nearestEnemy(src.x, src.y, REACH, (e) => near(e) && stacksOf(e) < have);
        if (o === null) continue;
        to[src.id] = o.id;
        again(ctx, o, 'poison', s.power, 5, 1);
        ctx.fx('spark', src.x, src.y, { a: Math.atan2(o.y - src.y, o.x - src.x), n: 2, c: P.venom });
      }
    },
  },
});
