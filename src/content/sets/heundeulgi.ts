import { SUIT_COLOR } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';
import { hasStatus } from '../_lib/common';

const NAME = { ko: '흔들기' };
/** 화상 걸린 닭이 받는 피해 배율 */
const MUL = 1.12;

/**
 * 족보가 선 것을 알린다. onAcquire 는 고르기 창이 떠 있을 때 불리므로 알림은 싸움이 다시 도는 첫 틱에 낸다.
 * 기운 색 고리가 퍼지고 박이 울고 머리 위에 족보 이름이 뜬다.
 */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  ctx.fx('ring', pl.x, pl.y, { s: 140, c: SUIT_COLOR.fire });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/**
 * 흔들기 (cards.md §13). 불 3장. 화상 걸린 닭에게 들어가는 피해가 12% 는다.
 * 화투에서 같은 달 석 장을 흔들면 판돈이 곱이 된다. 불 석 장도 같다.
 */
export default defineSet({
  id: 'heundeulgi',
  name: NAME,
  desc: { ko: '불타는 닭이 더 아프게 맞는다.' },
  detail: [{ ko: '화상 걸린 닭에게 피해 +12%' }],
  need: { suit: 'fire', count: 3 },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx);
    },
    modifyHit(_ctx, spec, target) {
      if (hasStatus(target, 'burn')) spec.damage *= MUL;
    },
  },
});
