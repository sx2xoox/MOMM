import { SUIT_COLOR } from '@/render/palette';
import { Cards, defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

const NAME = { ko: '멍텅구리' };
const CARDS = ['gutpan', 'hwimori', 'yeotjangsu'];

/**
 * 족보가 선 것을 알린다(고도리와 같다). 세 패의 기운 색 고리가 세 겹 퍼지고 박과 징이 울고 머리 위에 족보 이름이 뜬다.
 */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  CARDS.forEach((id, i) => {
    const suit = Cards.find(id)?.suit;
    if (suit !== undefined) ctx.fx('ring', pl.x, pl.y, { s: 120 + 70 * i, c: SUIT_COLOR[suit] });
  });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('sfx', pl.x, pl.y, { str: 'jing' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/**
 * 멍텅구리 (cards.md §14). 굿판 · 휘모리 · 엿장수 맘대로(셋 다 잠긴 시끄러운 열끗). 재주 칸이 하나 늘어 다섯 개까지 든다.
 * 족보가 깨지면(패를 잃으면) 칸은 줄지만 이미 든 다섯째 재주는 그 판이 끝날 때까지 남는다. 새로 다섯째를 들지는 못한다
 * (엔진: 칸 수는 4 + skillSlots, 칸이 모자라도 든 재주를 떨구지 않고 새로 주지만 않는다).
 */
export default defineSet({
  id: 'meongteongguri',
  name: NAME,
  desc: { ko: '재주 칸이 하나 는다.' },
  detail: [{ ko: '재주를 다섯 개까지 든다' }],
  need: { cards: CARDS },
  mods: [{ stat: 'skillSlots', add: 1 }],
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx);
    },
  },
});
