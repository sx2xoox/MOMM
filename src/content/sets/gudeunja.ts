import { SUIT_COLOR } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

const NAME = { ko: '굳은자' };
/** 길목마다 두르는 보호막(최대 체력의 몫) */
const SHARE = 0.2;

/** 족보가 선 것을 알린다(흔들기와 같다) */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  ctx.fx('ring', pl.x, pl.y, { s: 140, c: SUIT_COLOR.frost });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/**
 * 굳은자 (cards.md §13). 서리 3장. 길목에 들어설 때 보호막을 최대 체력의 20% 까지 채운다.
 * 남아 있던 보호막이 더 크면 그대로 둔다(더하지 않고 채운다). 반드시 먹게 되어 있는 패라 길목마다 20 은 깔고 시작한다.
 * 족보가 선 길목에서는 다음 길목부터 두른다.
 */
export default defineSet({
  id: 'gudeunja',
  name: NAME,
  desc: { ko: '길목에 들어설 때 보호막을 두른다.' },
  detail: [{ ko: '보호막은 최대 체력의 20%' }, { ko: '남아 있던 보호막이 더 크면 그대로 둔다' }],
  need: { suit: 'frost', count: 3 },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx);
    },
    onNodeEnter(ctx) {
      const pl = ctx.player;
      const want = SHARE * ctx.stat('maxHp');
      if (pl.shield >= want) return;
      ctx.addShield(want - pl.shield);
      ctx.fx('ring', pl.x, pl.y, { s: 56, c: SUIT_COLOR.frost });
    },
  },
});
