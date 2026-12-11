import { P } from '@/render/palette';
import { defineCard } from '@/sim/registry';
import { ar, gate, hasStatus, lv } from './_lib';

const RIM = 90;

/**
 * 얼음끌 (cards.md §6). 얼어붙은 닭을 맞히면 한 번 깨 낸다: 최대 체력의 몫(정예 · 우두머리는 고정 피해)을 그대로 준다.
 * 깨진 조각이 둘레의 닭에 서리를 얹는다. 빙결은 풀리지 않는다. 같은 닭은 4초에 한 번(얼 때마다 한 번).
 */
export default defineCard({
  id: 'eoreumkkeul',
  name: { ko: '얼음끌' },
  desc: { ko: '얼어붙은 닭을 맞히면 깨져 나간다.' },
  detail: [{ ko: '얼 때마다 한 번, 최대 체력의 20%. 2장: 30%' }, { ko: '정예와 우두머리는 피해 60. 2장: 90' }, { ko: '둘레 90에 서리 +50%' }],
  suit: 'frost',
  rank: 'kkut',
  icon: { motif: 'thinice', variant: 1, tint: P.ice },
  hooks: {
    onHit(ctx, ev) {
      const t = ev.target;
      if (t.dead || !hasStatus(t, 'freeze') || !gate(ctx, 'k', t.id, 4)) return;
      const two = ctx.level >= 2;
      const damage = t.elite || t.boss !== null ? lv(ctx, two ? 90 : 60) : t.maxHp * (two ? 0.3 : 0.2);
      const x = t.x;
      const y = t.y;
      ctx.hit(t, { damage, element: 'frost', raw: true });
      // enemiesIn 의 배열은 다시 쓰이니 서리를 걸기 전에 떠 둔다
      const near = [...ctx.enemiesIn(x, y, ar(ctx, RIM))];
      for (const o of near) {
        if (o !== t && !o.dead) ctx.applyStatus(o, { id: 'chill', power: 0.5, duration: 3 });
      }
      ctx.fx('shell', x, y, { c: P.ice });
      ctx.fx('snow', x, y);
    },
  },
});
