import { SUIT_COLOR } from '@/render/palette';
import { Cards, defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

const NAME = { ko: '피박' };
const CARDS = ['jipsin', 'somibul', 'tteokgomul'];
/** 피 한 장마다 피해 + */
const PER = 0.015;
/** 쥔 피를 다시 세는 간격 */
const LOOK = 1;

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

/** 쥔 피의 장수(겹친 장수까지). 값이 바뀌었으면(또는 force) 보정을 다시 건다 */
function count(ctx: PlayerCtx, force: boolean): void {
  let c = 0;
  for (const s of ctx.player.cards) if (Cards.find(s.defId)?.rank === 'pi') c += s.stacks;
  const m = ctx.mem as { c?: number };
  if (!force && m.c === c) return;
  m.c = c;
  ctx.setMods('pi', [{ stat: 'damage', pct: PER * c }]);
}

/**
 * 피박 (cards.md §14). 짚신 · 솜이불 · 떡고물(흔한 피 셋). 쥔 피 한 장마다 피해 +1.5%, 겹친 장수까지 센다.
 * 설 때와 1초마다 다시 센다(패는 고르기 창에서 늘어나서 다음 셈에 잡힌다). 판 끝 무렵 피는 스물에서 서른 장이다(+30 ~ +45%).
 * 보정은 setMods 라 길목이 바뀌어도 남고, 족보가 깨지면 함께 걷힌다. mem 은 길목마다 비니 새 길목 첫 셈에서 한 번 다시 건다.
 */
export default defineSet({
  id: 'pibak',
  name: NAME,
  desc: { ko: '쥔 피가 많을수록 피해가 는다.' },
  detail: [{ ko: '피 한 장마다 피해 +1.5%' }, { ko: '겹친 장수까지 센다' }],
  need: { cards: CARDS },
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
      count(ctx, true);
    },
    onTick(ctx) {
      stood(ctx);
      if (ctx.every('p', LOOK)) count(ctx, false);
    },
  },
});
