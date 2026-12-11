import { SUIT_COLOR } from '@/render/palette';
import { Cards } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

/**
 * 이름 족보(cards.md §14)가 선 것을 알린다. onAcquire 에서 ctx.counter('stood', 1) 로 적어 두고 onTick 에서 부른다.
 * onAcquire 는 고르기 창이 떠 있을 때 불리므로 알림은 싸움이 다시 도는 첫 틱에 낸다(길목 사이에 서도 counter 라 다음 싸움까지 남는다).
 * 세 패의 기운 색 고리가 세 겹 퍼지고 박과 징이 울고 머리 위에 족보 이름이 뜬다.
 */
export function stood(ctx: PlayerCtx, name: string, cards: readonly string[]): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  cards.forEach((id, i) => {
    const suit = Cards.find(id)?.suit;
    if (suit !== undefined) ctx.fx('ring', pl.x, pl.y, { s: 120 + 70 * i, c: SUIT_COLOR[suit] });
  });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('sfx', pl.x, pl.y, { str: 'jing' });
  ctx.fx('text', pl.x, pl.y - 34, { str: name, id: pl.slot });
}
