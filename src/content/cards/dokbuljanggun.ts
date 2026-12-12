import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { lv } from './_lib';

/**
 * 독불장군 (cards.md §8). 무리를 다 잃고 혼자 남은 대장닭에게 1초마다 중독 2겹(장마다 +2겹).
 * 졸개부터 잡는 순서에 값을 준다. 혼자 남은 대장은 아무에게도 자리를 물려주지 못한다.
 * 정예가 대장으로 선 무리라면 호위를 다 잃은 정예도 걸린다. 우두머리는 빠진다.
 */
export default defineCard({
  id: 'dokbuljanggun',
  name: { ko: '독불장군' },
  desc: { ko: '무리를 다 잃은 대장닭은 속이 썩어 간다.' },
  detail: [{ ko: '혼자 남은 대장닭에 1초마다 중독' }, { ko: '한 번에 2겹. 장마다 +2겹' }, { ko: '우두머리에게는 듣지 않는다' }],
  suit: 'poison',
  rank: 'tti',
  icon: { motif: 'rooster', variant: 1, tint: P.venom },
  unlock: 'ach.daejangsanyang',
  hooks: {
    onTick(ctx) {
      if (!ctx.every('a', 1)) return;
      // 무리마다 산 닭을 센다(한 번 훑는다)
      const alive = new Map<number, number>();
      const enemies = ctx.world.enemies;
      for (const e of enemies) {
        if (e.dead || e.flockId < 0) continue;
        alive.set(e.flockId, (alive.get(e.flockId) ?? 0) + 1);
      }
      if (alive.size === 0) return;
      for (const e of enemies) {
        if (e.dead || !e.leader || e.boss !== null || e.spawnT > 0 || alive.get(e.flockId) !== 1) continue;
        ctx.applyStatus(e, { id: 'poison', power: lv(ctx, 1.5), stacks: 2 * ctx.level, duration: 5 });
        ctx.fx('spark', e.x, e.y - e.radius, { n: 3, c: P.venom });
      }
    },
  },
});
