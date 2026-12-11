import { P } from '@/render/palette';
import { defineSet } from '@/sim/registry';

/** 이 아래로 체력이 남은 닭은 맞으면 끝난다 */
const LOW = 0.12;
/** 정예와 대장닭의 문턱 */
const LOW_BIG = 0.06;

/**
 * 낙장불입 (cards.md §13). 그림자 6장이면 선다. 맞힌 닭의 체력이 12%(정예 · 대장닭 6%) 아래면 그 자리에서 거둔다.
 * 우두머리에게는 듣지 않는다. 훅에서 낸 타격은 onHit 을 다시 부르지 않으니 끝내기가 끝내기를 부르지 않는다.
 * 그림자를 덜 타는 닭(오골계 0.5)도 끝나게 최대 체력의 4배를 준다. 들어가는 양은 남은 체력까지다(저승 명부와 같다).
 */
export default defineSet({
  id: 'nakjangburip',
  name: { ko: '낙장불입' },
  desc: { ko: '숨이 넘어가는 닭은 맞으면 바로 쓰러진다.' },
  detail: [{ ko: '체력 12% 아래의 닭이 그렇다' }, { ko: '정예와 대장닭은 6%. 우두머리는 안 된다' }],
  need: { suit: 'shadow', count: 6 },
  hooks: {
    onAcquire(ctx) {
      const { x, y } = ctx.player;
      ctx.fx('ring', x, y, { s: 110, c: P.shade });
      ctx.fx('ring', x, y, { s: 220, c: P.shade });
      ctx.fx('ink', x, y, { n: 12, s: 1.6, c: P.shade });
      ctx.fx('sfx', x, y, { str: 'ui_stamp' });
    },
    onHit(ctx, ev) {
      const t = ev.target;
      if (ev.killed || t.dead || t.boss !== null) return;
      const cut = t.elite || t.leader ? LOW_BIG : LOW;
      if (t.hp > t.maxHp * cut) return;
      const pl = ctx.player;
      const x = t.x;
      const y = t.y;
      ctx.hit(t, { damage: t.maxHp * 4, element: 'shadow', raw: true });
      ctx.fx('slash', x, y, { a: Math.atan2(y - pl.y, x - pl.x), s: 56, c: P.shade });
    },
  },
});
