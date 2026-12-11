import { SUIT_COLOR } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

const NAME = { ko: '밑장 빼기' };

/**
 * 족보가 선 것을 알린다. onAcquire 는 고르기 창이 떠 있을 때 불리므로 알림은 싸움이 다시 도는 첫 틱에 낸다
 * (길목 사이에 서도 ctx.counter 라 다음 싸움까지 남는다). 기운 색 고리가 퍼지고 박이 울고 머리 위에 족보 이름이 뜬다.
 */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  ctx.fx('ring', pl.x, pl.y, { s: 140, c: SUIT_COLOR.shadow });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/**
 * 밑장 빼기 (cards.md §13). 그림자 3장이면 선다. 회피 횟수 +1.
 * 늘어난 칸은 엔진이 최대치를 다시 셈한 뒤 회피의 재사용 시계로 채운다.
 */
export default defineSet({
  id: 'mitjangppaegi',
  name: NAME,
  desc: { ko: '회피를 한 번 더 쓸 수 있다.' },
  detail: [{ ko: '회피 횟수 +1' }],
  need: { suit: 'shadow', count: 3 },
  mods: [{ stat: 'dashCharges', add: 1 }],
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx);
    },
  },
});
