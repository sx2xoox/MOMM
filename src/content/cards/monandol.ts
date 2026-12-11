import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

const UP = -Math.PI / 2;

/**
 * 모난 돌 (cards.md §7). 대장 자리를 물려받아 새로 선 대장닭이 벼락을 맞는다:
 * 그 닭 최대 체력의 15% + 10% × 장수(25 · 35 · 45%) 벼락 피해(raw)와 기절 1초.
 * 물려받은 닭은 체력을 가득 채우고 서므로, 서자마자 그만큼 깎인다. 처음부터 대장인 닭(promotions 0)과 우두머리는 맞지 않는다.
 * 0.2초마다 닭을 훑어 물려받은 횟수(promotions)가 적어 둔 것보다 늘었는지 본다. 적어 둔 것은 mem.seen(길목마다 비워진다).
 */
export default defineCard({
  id: 'monandol',
  name: { ko: '모난 돌' },
  desc: { ko: '새로 선 대장닭이 벼락을 맞는다.' },
  detail: [{ ko: '최대 체력의 25% 피해와 기절 1초' }, { ko: '장마다 피해 +10%' }],
  suit: 'shock',
  rank: 'tti',
  icon: { motif: 'bolt', variant: 2, tint: P.violet },
  unlock: 'ach.jeongmatneun',
  hooks: {
    onAcquire(ctx) {
      // 패를 쥐기 전에 이미 서 있던 대장닭은 "새로 선" 닭이 아니다
      const seen = seenOf(ctx.mem);
      for (const e of ctx.world.enemies) if (!e.dead && e.leader) seen[e.id] = Math.max(seen[e.id] ?? 0, e.promotions);
    },
    onTick(ctx) {
      if (!ctx.every('p', 0.2)) return;
      const seen = seenOf(ctx.mem);
      for (const e of ctx.world.enemies) {
        if (e.dead || !e.leader || e.boss !== null || e.promotions <= (seen[e.id] ?? 0)) continue;
        seen[e.id] = e.promotions;
        ctx.hit(e, {
          damage: e.maxHp * (0.15 + 0.1 * ctx.level),
          element: 'shock',
          raw: true,
          status: [{ id: 'stun', power: 1, duration: 1 }],
        });
        ctx.fx('beam', e.x, e.y, { a: UP, s: 320, c: P.violet });
        ctx.fx('spark', e.x, e.y, { c: P.violet, n: 10 });
        ctx.fx('shake', e.x, e.y, { s: 0.2 });
      }
    },
  },
});

function seenOf(mem: Record<string, unknown>): Record<number, number> {
  const m = mem as { seen?: Record<number, number> };
  return (m.seen ??= {});
}
