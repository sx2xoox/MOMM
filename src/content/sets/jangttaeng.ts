import { P } from '@/render/palette';
import { defineSet } from '@/sim/registry';
import type { PlayerCtx } from '@/sim/types';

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
  name: { ko: '장땡' },
  desc: { ko: '길목을 지날 때마다 다시 뽑기가 하나 는다.' },
  detail: [{ ko: '싸움이 있는 길목만 센다' }, { ko: '운 +0.5' }],
  need: { suit: 'luck', count: 6 },
  mods: [{ stat: 'luck', add: 0.5 }],
  hooks: {
    onAcquire(ctx) {
      const { x, y } = ctx.player;
      ctx.fx('ring', x, y, { s: 110, c: P.gardenia });
      ctx.fx('ring', x, y, { s: 220, c: P.gardenia });
      ctx.fx('spark', x, y, { n: 16, s: 1.5, c: P.gardenia });
      ctx.fx('sfx', x, y, { str: 'ui_stamp' });
      apply(ctx, ctx.counter('n'));
    },
    onNodeClear(ctx) {
      apply(ctx, ctx.counter('n', 1));
      const { x, y } = ctx.player;
      ctx.fx('spark', x, y, { n: 6, c: P.gardenia });
    },
  },
});
