import { SUIT_COLOR } from '@/render/palette';
import type { PlayerCtx, Suit } from '@/sim/types';

/** 족보 이름 글의 크기 배율('text' 의 s): 머리 위의 다른 짧은 글보다 한 치수 크게 */
export const STOOD_TEXT = 1.3;

/**
 * 족보가 선 뒤 알릴 것이 남았으면 지우고 true. onAcquire 에서 ctx.counter('stood', 1) 로 적어 두고 onTick 에서 부른다.
 * onAcquire 는 고르기 창이 떠 있을 때 불리므로 알림은 싸움이 다시 도는 첫 틱에 낸다
 * (길목 사이에 서도 ctx.counter 라 다음 싸움까지 남는다)
 */
export function takeStood(ctx: PlayerCtx): boolean {
  const n = ctx.counter('stood');
  if (n <= 0) return false;
  ctx.counter('stood', -n);
  return true;
}

/** 머리 위에 족보 이름을 띄운다(그 밤손님을 따라다닌다) */
export function stoodName(ctx: PlayerCtx, name: string): void {
  const pl = ctx.player;
  ctx.fx('text', pl.x, pl.y - 34, { str: name, id: pl.slot, s: STOOD_TEXT });
}

/**
 * 기운 족보(한 기운 3장 · 6장)가 선 것을 알린다. onTick 에서 부른다.
 * 3장: 기운 색 고리 하나와 박. 6장: 고리가 두 겹이고 징이 함께 운다. 그리고 머리 위에 족보 이름.
 */
export function stood(ctx: PlayerCtx, name: string, suit: Suit, six: boolean): void {
  if (!takeStood(ctx)) return;
  const pl = ctx.player;
  const c = SUIT_COLOR[suit];
  ctx.fx('ring', pl.x, pl.y, { s: 140, c });
  if (six) ctx.fx('ring', pl.x, pl.y, { s: 240, c });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  if (six) ctx.fx('sfx', pl.x, pl.y, { str: 'jing_soft' });
  stoodName(ctx, name);
}
