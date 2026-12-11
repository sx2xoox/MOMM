import { P, SUIT_COLOR } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

const NAME = { ko: '낙장불입' };
/** 이 아래로 체력이 남은 닭은 맞으면 끝난다 */
const LOW = 0.12;
/** 정예와 대장닭의 문턱 */
const LOW_BIG = 0.06;

/**
 * 족보가 선 것을 알린다. onAcquire 는 고르기 창이 떠 있을 때 불리므로 알림은 싸움이 다시 도는 첫 틱에 낸다
 * (길목 사이에 서도 ctx.counter 라 다음 싸움까지 남는다). 기운 색 고리가 두 겹 퍼지고 박과 징이 울고 머리 위에 족보 이름이 뜬다.
 */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  ctx.fx('ring', pl.x, pl.y, { s: 140, c: SUIT_COLOR.shadow });
  ctx.fx('ring', pl.x, pl.y, { s: 240, c: SUIT_COLOR.shadow });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('sfx', pl.x, pl.y, { str: 'jing_soft' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/**
 * 낙장불입 (cards.md §13). 그림자 6장이면 선다. 맞힌 닭의 체력이 12%(정예 · 대장닭 6%) 아래면 그 자리에서 거둔다.
 * 우두머리에게는 듣지 않는다. 훅에서 낸 타격은 onHit 을 다시 부르지 않으니 끝내기가 끝내기를 부르지 않는다.
 * 그림자를 덜 타는 닭(오골계 0.5)도 끝나게 최대 체력의 4배를 준다. 들어가는 양은 남은 체력까지다(저승 명부와 같다).
 */
export default defineSet({
  id: 'nakjangburip',
  name: NAME,
  desc: { ko: '숨이 넘어가는 닭은 맞으면 바로 쓰러진다.' },
  detail: [{ ko: '체력 12% 아래의 닭이 그렇다' }, { ko: '정예와 대장닭은 6%. 우두머리는 안 된다' }],
  need: { suit: 'shadow', count: 6 },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx);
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
