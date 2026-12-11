import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';

/**
 * 저승 명부 (cards.md §9). 체력이 15 · 20 · 25% 아래로 내려간 대장닭을 맞히면 남은 체력을 통째로 거둔다.
 * 정예는 문턱이 절반이고, 우두머리에게는 듣지 않는다. 이 타격으로 쓰러진 대장도 내 것이라 onUsurp 가 돈다.
 */
export default defineCard({
  id: 'jeoseungmyeongbu',
  name: { ko: '저승 명부' },
  desc: { ko: '숨이 얼마 안 남은 대장닭은 바로 쓰러진다.' },
  detail: [{ ko: '체력 15% 아래의 대장닭을 맞히면 끝난다' }, { ko: '정예는 절반. 우두머리는 안 된다' }, { ko: '장마다 +5%' }],
  suit: 'shadow',
  rank: 'tti',
  icon: { motif: 'scroll', variant: 1, tint: P.shade },
  hooks: {
    onHit(ctx, ev) {
      const t = ev.target;
      if (ev.killed || t.dead || !t.leader || t.boss !== null) return;
      const k = (0.1 + 0.05 * ctx.level) * (t.elite ? 0.5 : 1);
      if (t.hp > t.maxHp * k) return;
      const pl = ctx.player;
      const x = t.x;
      const y = t.y;
      // 남은 체력보다 넉넉히 준다: 그림자를 덜 타는 닭(오골계 0.5)도 끝나야 한다. 들어가는 양은 남은 체력까지다
      ctx.hit(t, { damage: t.maxHp * 4, element: 'shadow', raw: true });
      ctx.fx('slash', x, y, { a: Math.atan2(y - pl.y, x - pl.x), s: 60, c: P.shade });
      ctx.fx('ink', x, y, { n: 6, c: P.shade });
    },
  },
});
