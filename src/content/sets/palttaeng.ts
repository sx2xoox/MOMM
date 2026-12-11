import { SUIT_COLOR } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

const NAME = { ko: '팔땡' };

/**
 * 족보가 선 것을 알린다. onAcquire 는 고르기 창이 떠 있을 때 불리므로 알림은 싸움이 다시 도는 첫 틱에 낸다
 * (길목 사이에 서도 ctx.counter 라 다음 싸움까지 남는다). 기운 색 고리가 퍼지고 박이 울고 머리 위에 족보 이름이 뜬다.
 */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  ctx.fx('ring', pl.x, pl.y, { s: 140, c: SUIT_COLOR.moon });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/** 팔땡 (cards.md §13). 달 3장이면 선다. 재주 재사용 가속 +10%, 범위 +10%. 팔월은 공산, 달의 달이다. */
export default defineSet({
  id: 'palttaeng',
  name: NAME,
  desc: { ko: '재주가 빨리 돌고 범위가 넓어진다.' },
  detail: [{ ko: '재주 재사용 가속 +10%, 범위 +10%' }],
  need: { suit: 'moon', count: 3 },
  mods: [
    { stat: 'skillHaste', add: 0.1 },
    { stat: 'area', pct: 0.1 },
  ],
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
    },
    onTick(ctx) {
      stood(ctx);
    },
  },
});
