import { P, SUIT_COLOR } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

const NAME = { ko: '장땡' };

/**
 * 족보가 선 것을 알린다. onAcquire 는 고르기 창이 떠 있을 때 불리므로 알림은 싸움이 다시 도는 첫 틱에 낸다
 * (길목 사이에 서도 ctx.counter 라 다음 싸움까지 남는다). 기운 색 고리가 두 겹 퍼지고 박과 징이 울고 머리 위에 족보 이름이 뜬다.
 */
function stood(ctx: PlayerCtx): void {
  const n = ctx.counter('stood');
  if (n <= 0) return;
  ctx.counter('stood', -n);
  const pl = ctx.player;
  ctx.fx('ring', pl.x, pl.y, { s: 140, c: SUIT_COLOR.luck });
  ctx.fx('ring', pl.x, pl.y, { s: 240, c: SUIT_COLOR.luck });
  ctx.fx('sfx', pl.x, pl.y, { str: 'bak' });
  ctx.fx('sfx', pl.x, pl.y, { str: 'jing_soft' });
  ctx.fx('text', pl.x, pl.y - 34, { str: NAME.ko, id: pl.slot });
}

/** 지나온 싸움 길목 수만큼 다시 뽑기를 더한다. 0 이면 걷는다 */
function apply(ctx: PlayerCtx, n: number): void {
  ctx.setMods('jt', n > 0 ? [{ stat: 'rerolls', add: n }] : []);
}

/**
 * 장땡 (cards.md §13). 복 6장이면 선다. 운 +0.5, 그리고 목표를 이룬 싸움 길목마다 다시 뽑기 +1.
 * 판 진행 층은 남은 다시 뽑기를 "rerolls 스탯 − 쓴 횟수"로 센다(Run.rerollsLeft). 그래서 지나온 수를 판 내내 남는 보정으로 쌓는다.
 * onNodeClear 는 싸움의 목표를 이뤘을 때만 온다(장 · 쉼터 · 사건은 세지 않는다). 수는 ctx.counter 라서
 * 족보가 깨졌다 다시 서도 이어 센다. 설 때 그 수로 보정을 다시 건다.
 */
export default defineSet({
  id: 'jangttaeng',
  name: NAME,
  desc: { ko: '길목을 지날 때마다 다시 뽑기가 하나 는다.' },
  detail: [{ ko: '싸움이 있는 길목만 센다' }, { ko: '운 +0.5' }],
  need: { suit: 'luck', count: 6 },
  mods: [{ stat: 'luck', add: 0.5 }],
  hooks: {
    onAcquire(ctx) {
      ctx.counter('stood', 1);
      apply(ctx, ctx.counter('n'));
    },
    onTick(ctx) {
      stood(ctx);
    },
    onNodeClear(ctx) {
      apply(ctx, ctx.counter('n', 1));
      const { x, y } = ctx.player;
      ctx.fx('spark', x, y, { n: 6, c: P.gardenia });
    },
  },
});
